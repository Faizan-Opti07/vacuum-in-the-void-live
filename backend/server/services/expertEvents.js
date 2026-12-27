// Tells the live sessions that somebody is no longer a verified expert, so a running session closes at once.
const bus = require('./bus');

module.exports = {
  expertStopped: (userId) => bus.emit('expert-stopped', userId),
  onExpertStopped: (listener) => bus.on('expert-stopped', listener),
};
