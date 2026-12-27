// What browsers may do in a live session of Constellation. The rules are in stages.js; here are the connections and the database.
const expertModel = require('../models/expertModel');
const safetyModel = require('../models/safetyModel');
const { onExpertStopped } = require('../services/expertEvents');
const { RoomError } = require('./rooms');
const { iceServers } = require('./iceServers');

const EARLY_MS = 15 * 60 * 1000; // an expert may start this long before the planned time
const over = () => new RoomError('gone', 'This session is over or was cancelled.');

module.exports = function stageActions(io, stages) {
  const waiting = (id) => `waiting:${id}`;
  const socketOf = (stage, userId) => io.sockets.sockets.get(stages.member(stage, userId)?.socket);
  /** Everybody gets the whole picture after every change. It is small, and nobody can miss a part of it. */
  function tell(stage) {
    for (const id of [stage.host.id, ...stage.people.keys()]) socketOf(stage, id)?.emit('stage', stages.view(stage, id));
    return {};
  }
  function takeOut(stage, userId, reason, forGood) {
    socketOf(stage, userId)?.emit('stage:closed', { reason });
    stages.leave(stage, userId, forGood);
    tell(stage);
  }
  async function end(stage, reason) {
    const sockets = [stage.host.id, ...stage.people.keys()].map((id) => socketOf(stage, id));
    stages.close(stage);
    sockets.forEach((socket) => socket?.emit('stage:closed', { reason }));
    await expertModel.setStatus(stage.id, 'ended');
  }

  /** One person is in one session, in one tab. */
  function settle(socket, stage) {
    const { id } = socket.data.user;
    const older = socketOf(stage, id);
    if (older && older !== socket) older.emit('stage:closed', { reason: 'other-tab' });
    socket.leave(waiting(stage.id));
    stages.connected(stage, id, socket.id);
    tell(stage);
    return { role: stage.host.id === id ? 'expert' : 'learner', view: stages.view(stage, id) };
  }
  async function leaveOther(userId, keep) {
    const old = stages.stages.get(stages.stageOf.get(userId));
    if (!old || old.id === keep) return;
    if (old.host.id !== userId) takeOut(old, userId, 'other-tab');
    else if (socketOf(old, userId)) throw new RoomError('busy', 'You are live in another tab. End that session first.');
    else await end(old, 'ended'); // the expert walked away from it and starts something new
  }

  const actions = {
    'stage:enter': ['room', async (socket, { session: id }) => {
      const { user } = socket.data;
      const session = await expertModel.findSession(id);
      if (!session?.open) throw over();
      if (session.expert.id === user.id) {
        if (session.starts_at.getTime() - Date.now() > EARLY_MS) throw new RoomError('early', 'You can start 15 minutes before the planned time.');
        await leaveOther(user.id, id);
        await expertModel.setStatus(id, 'live');
        const stage = stages.open(session, { id: user.id, name: session.expert.full_name });
        io.to(waiting(id)).emit('stage:open', {});
        return settle(socket, stage);
      }
      if (await safetyModel.isBlocked(session.expert.id, user.id)) throw over();
      if (stages.stages.get(id)?.removed.has(user.id)) throw new RoomError('removed', 'The expert took you out of this session.');
      const seat = await expertModel.takeSeat(id, user.id);
      if (seat === 'full') throw new RoomError('full', 'All seats in this session are taken.');
      if (seat !== 'ok') throw over();
      const xp = await expertModel.listedXp(user.id);
      await leaveOther(user.id, id);
      const stage = stages.stages.get(id);
      if (!stage) { socket.join(waiting(id)); return { role: 'waiting' }; } // told as soon as the expert starts
      const before = socketOf(stage, user.id);
      if (before && before !== socket) before.emit('stage:closed', { reason: 'other-tab' });
      stages.join(stage, user, xp);
      return settle(socket, stage);
    }],
    'stage:leave': ['room', (socket) => {
      const { id } = socket.data.user;
      const stage = stages.of(id);
      if (stages.member(stage, id)?.socket !== socket.id) return {}; // an older tab
      if (stage.host.id === id) stages.connected(stage, id, null); else stages.leave(stage, id);
      return tell(stage);
    }],
    'stage:end': ['room', async (socket) => { await end(stages.asHost(socket.data.user.id), 'ended'); return {}; }],

    // Only between the expert and one learner, never from learner to learner
    'stage:signal': ['stagesignal', (socket, { to, data }) => {
      const me = socket.data.user.id;
      const stage = stages.of(me);
      if (stages.member(stage, me)?.socket !== socket.id) throw new RoomError('gone', 'This session is open in another tab.');
      if (stage.host.id !== me && stage.host.id !== to) throw new RoomError('host', 'Only the expert can be called.');
      const other = to === me ? null : socketOf(stage, to);
      if (!other) throw new RoomError('left', 'That person is not here any more.');
      other.emit('stage:signal', { from: me, data });
      return {};
    }],
    'stage:ice': ['ice', (socket) => { stages.of(socket.data.user.id); return iceServers(socket.data.user.id); }],

    'stage:media': ['at', (socket, media) => tell(stages.media(socket.data.user.id, media))],
    'stage:hand': ['at', (socket, { up }) => tell(stages.hand(socket.data.user.id, up))],
    'stage:speak': ['at', (socket, { user, on }) => tell(stages.speak(socket.data.user.id, user, on))],
    'stage:ask': ['question', (socket, { text }) => tell(stages.ask(socket.data.user.id, text))],
    'stage:vote': ['at', (socket, { question, on }) => tell(stages.vote(socket.data.user.id, question, on))],
    'stage:answered': ['at', (socket, { question, on }) => tell(stages.answered(socket.data.user.id, question, on))],
    'stage:remove': ['room', async (socket, { user }) => {
      const stage = stages.asHost(socket.data.user.id);
      stages.learner(stage, user);
      takeOut(stage, user, 'removed', true);
      await expertModel.giveSeat(stage.id, user);
      return {};
    }],
    'stage:report': ['report', async (socket, { user, reason, block }) => {
      const me = socket.data.user.id;
      const stage = stages.of(me);
      const known = stage.host.id === user || stage.people.has(user) || stage.questions.some((item) => item.by === user);
      if (user === me || !known) throw new RoomError('left', 'That person is not here any more.');
      await safetyModel.report({ reporter: me, reported: user, lab: `live: ${stage.title}`.slice(0, 60), reason, chat: stage.questions.slice(-30).map(({ name, text, at }) => ({ name, text, at })) });
      if (block) {
        await safetyModel.block(me, user);
        if (stage.host.id === me) { takeOut(stage, user, 'removed', true); await expertModel.giveSeat(stage.id, user); } else if (stage.host.id === user) takeOut(stage, me, 'left');
      }
      return {};
    }],
  };

  const stop = onExpertStopped((userId) => {
    const stage = stages.stages.get(stages.stageOf.get(userId));
    if (stage?.host.id === userId) end(stage, 'ended').catch((err) => console.error('[live] closing a session failed:', err.message));
  });

  return {
    actions,
    disconnected(socket) {
      const { id } = socket.data.user;
      const stage = stages.stages.get(stages.stageOf.get(id));
      if (!stage || stages.member(stage, id)?.socket !== socket.id) return;
      if (stage.host.id === id) stages.connected(stage, id, null); else stages.leave(stage, id);
      tell(stage);
    },
    async sweep() {
      for (const stage of stages.overdue()) await end(stage, 'time');
      // The badge may have been taken away on another copy of the server
      for (const stage of stages.stages.values()) if (!(await expertModel.isVerified(stage.host.id))) await end(stage, 'ended');
      if (stages.stages.size) await expertModel.stillLive([...stages.stages.keys()]);
    },
    close: stop,
  };
};
