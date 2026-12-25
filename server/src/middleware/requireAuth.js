import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/user.model.js';
import { ApiError } from '../utils/ApiError.js';

function readToken(token) {
  try {
    return jwt.verify(token ?? '', env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch {
    return null;
  }
}

export const requireAuth = async (req, res, next) => {
  const token = readToken(req.cookies.token);
  const user = token && (await User.findById(token.sub).select('tokenVersion'));
  // The version goes up when the password changes. Tokens made before versions existed count as 0.
  if (!user || user.tokenVersion !== (token.v ?? 0)) throw new ApiError(401, 'UNAUTHENTICATED', 'Please log in');
  req.user = { id: user.id };
  next();
};
