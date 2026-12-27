// Tells the live connections (team rooms) that every session of an account has just ended.
// Without Redis, other copies of the server notice within a minute, when they check their connections again.
const bus = require('./bus');

module.exports = {
  sessionsEnded: (userId) => bus.emit('sessions-ended', userId),
  onSessionsEnded: (listener) => bus.on('sessions-ended', listener),
};
