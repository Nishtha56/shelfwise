import { ApiError } from '../utils/ApiError.js';

export const notFound = (req, res, next) =>
  next(new ApiError(404, 'NOT_FOUND', `No route for ${req.method} ${req.originalUrl}`));

// Express identifies an error handler by its four arguments, so keep `next`.
export const errorHandler = (err, req, res, next) => {
  let e = err;
  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern ?? {}).filter((k) => k !== 'owner').join(', ');
    e = new ApiError(409, 'DUPLICATE', `That ${field} is already in use`);
  } else if (err.type === 'entity.parse.failed') {
    e = new ApiError(400, 'INVALID_JSON', 'Request body is not valid JSON');
  } else if (err.type === 'entity.too.large') {
    e = new ApiError(413, 'TOO_LARGE', 'Request body is too large');
  } else if (!(err instanceof ApiError) && err.status >= 400 && err.status < 500) {
    e = new ApiError(err.status, 'BAD_REQUEST', 'The request could not be read');
  }
  if (!(e instanceof ApiError)) {
    console.error(err);
    e = new ApiError(500, 'INTERNAL_ERROR', 'Something went wrong');
  }
  res.status(e.status).json({ error: { code: e.code, message: e.message, details: e.details } });
};
