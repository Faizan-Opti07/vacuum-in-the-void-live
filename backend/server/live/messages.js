// The shape of every message a browser may send. Anything else is refused.
const { z } = require('zod');
const { xp } = require('../services/labProgress');
const { BATTLE_LAB } = require('./battles');

const invite = z.string().regex(/^[\w-]{32}$/);
const callId = z.string().min(1).max(40);
const sdp = z.string().min(1).max(40000);

const candidate = z.object({ candidate: z.string().max(1000), sdpMid: z.string().max(40).nullish(), sdpMLineIndex: z.number().int().min(0).max(20).nullish(), usernameFragment: z.string().max(300).nullish() });

const signal = z.discriminatedUnion('type', [
  z.object({ type: z.enum(['ring']), call: callId }).strict(),
  z.object({ type: z.enum(['accept']), call: callId }).strict(),
  z.object({ type: z.enum(['decline']), call: callId }).strict(),
  z.object({ type: z.enum(['hangup']), call: callId }).strict(),
  z.object({ type: z.enum(['offer']), call: callId, sdp }).strict(),
  z.object({ type: z.enum(['answer']), call: callId, sdp }).strict(),
  z.object({ type: z.enum(['media']), call: callId, mic: z.boolean(), camera: z.boolean() }).strict(),
  z.object({
    type: z.enum(['candidate']), call: callId,
    candidate,
  }).strict(),
]);

// The parts of a live session. `link` is one connection between the expert and one learner.
const link = z.string().min(1).max(40);
const stageSignal = z.discriminatedUnion('type', [
  z.object({ type: z.enum(['offer']), link, sdp }).strict(),
  z.object({ type: z.enum(['answer']), link, sdp }).strict(),
  z.object({ type: z.enum(['candidate']), link, candidate }).strict(),
]);
const reason = z.enum(['rude', 'spam', 'unsafe', 'other']);
const user = z.string().uuid();
const question = z.string().min(1).max(20);

module.exports = {
  'room:create': z.object({ lab: z.string().refine((id) => id === BATTLE_LAB || Object.hasOwn(xp.labs, id), 'Unknown lab') }).strict(),
  'room:peek': z.object({ invite }).strict(),
  'room:join': z.object({ invite }).strict(),
  'room:resume': z.object({ room: z.string().max(40), run: z.number().int().optional(), since: z.number().int().nonnegative().optional() }).strict(),
  'room:invite': z.object({}).strict(),
  'room:remove': z.object({ user: z.string().uuid() }).strict(),
  'room:leave': z.object({}).strict(),
  'room:restart': z.object({}).strict(),
  step: z.object({
    id: z.string().min(1).max(40), run: z.number().int(),
    ch: z.enum(['shell', 'dmz', 'enum', 'subnet', 'lan', 'room', 'battle']),
    key: z.string().max(80).optional(), body: z.record(z.string(), z.unknown()),
  }).strict(),
  chat: z.object({ text: z.string().trim().min(1).max(1000) }).strict(),
  at: z.object({ task: z.number().int().min(0).max(20), view: z.string().max(20) }).strict(),
  signal: z.object({ data: signal }).strict(),
  ice: z.object({}).strict(),
  report: z.object({ user, reason, block: z.boolean() }).strict(),

  'stage:enter': z.object({ session: z.string().uuid() }).strict(),
  'stage:leave': z.object({}).strict(),
  'stage:end': z.object({}).strict(),
  'stage:signal': z.object({ to: user, data: stageSignal }).strict(),
  'stage:ice': z.object({}).strict(),
  'stage:media': z.object({ mic: z.boolean(), camera: z.boolean(), screen: z.boolean() }).strict(),
  'stage:hand': z.object({ up: z.boolean() }).strict(),
  'stage:speak': z.object({ user, on: z.boolean() }).strict(),
  'stage:ask': z.object({ text: z.string().trim().min(5, 'Write a whole question').max(300) }).strict(),
  'stage:vote': z.object({ question, on: z.boolean() }).strict(),
  'stage:answered': z.object({ question, on: z.boolean() }).strict(),
  'stage:remove': z.object({ user }).strict(),
  'stage:report': z.object({ user, reason, block: z.boolean() }).strict(),
};
