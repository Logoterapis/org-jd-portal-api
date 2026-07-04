const { HttpError } = require('../utils/http-error');

function errorHandler(err, _req, res, _next) {
  if (err && err.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({
      success: false,
      message: 'Duplicate value violates a unique constraint',
      details: err.sqlMessage
    });
  }

  if (
    err &&
    ['ER_NO_REFERENCED_ROW_2', 'ER_ROW_IS_REFERENCED_2', 'ER_CHECK_CONSTRAINT_VIOLATED', 'WARN_DATA_TRUNCATED'].includes(
      err.code
    )
  ) {
    return res.status(400).json({
      success: false,
      message: 'Database constraint violation',
      details: err.sqlMessage
    });
  }

  const isHttpError = err instanceof HttpError;
  const statusCode = isHttpError ? err.statusCode : 500;

  if (!isHttpError) {
    console.error(err);
  }

  res.status(statusCode).json({
    success: false,
    message: isHttpError ? err.message : 'Internal server error',
    details: isHttpError ? err.details : undefined
  });
}

module.exports = { errorHandler };
