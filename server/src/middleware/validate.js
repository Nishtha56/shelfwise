import { ApiError } from '../utils/ApiError.js';

// Express 5 makes req.query read-only, so parsed values go on req.validated.
export const validate = (schemas) => (req, res, next) => {
  req.validated = {};
  for (const part of Object.keys(schemas)) {
    const result = schemas[part].safeParse(req[part]);
    if (!result.success) {
      const details = result.error.issues.map((i) => ({
        field: i.path.join('.'),
        message: i.message,
      }));
      return next(new ApiError(400, 'VALIDATION_ERROR', 'Check the highlighted fields', details));
    }
    req.validated[part] = result.data;
  }
  next();
};
