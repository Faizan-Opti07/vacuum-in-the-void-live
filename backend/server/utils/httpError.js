// Small helper to throw errors with an HTTP status:  throw httpError(404, 'Not found')
function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}
module.exports = httpError;
