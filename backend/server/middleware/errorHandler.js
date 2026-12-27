// 404 + central error handler
function notFound(req, res, next) {
  res.status(404).json({ success: false, message: `Route not found: ${req.method} ${req.originalUrl}` });
}

function errorHandler(err, req, res, next) { // eslint-disable-line no-unused-vars
  let status = err.status || 500;
  let message = err.message || 'Internal server error';

  // PostgreSQL error codes
  if (err.code === '23505') { status = 409; message = 'Already exists (duplicate value)'; }
  else if (err.code === '23503') { status = 400; message = 'Invalid reference (related record not found)'; }
  else if (err.code === '23514' || err.code === '22P02' || err.code === '22023') {
    status = 400; message = 'Invalid data format';
  }

  if (status === 500) {
    console.error(err);
    if (process.env.NODE_ENV === 'production') message = 'Internal server error';
  }
  res.status(status).json({ success: false, message });
}

module.exports = { notFound, errorHandler };
