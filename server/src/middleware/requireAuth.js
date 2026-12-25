import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

export const requireAuth = (req, res, next) => {
  try {
    const { sub } = jwt.verify(req.cookies.token ?? '', env.JWT_SECRET, { algorithms: ['HS256'] });
    req.user = { id: sub };
    next();
  } catch {
    next(new ApiError(401, 'UNAUTHENTICATED', 'Please log in'));
  }
};
