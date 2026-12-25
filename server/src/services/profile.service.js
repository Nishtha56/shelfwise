import bcrypt from 'bcryptjs';
import { User } from '../models/user.model.js';
import { ApiError } from '../utils/ApiError.js';
import { hashPassword, publicUser } from './auth.service.js';

async function load(id) {
  const user = await User.findById(id).select('+passwordHash +picture');
  if (!user) throw new ApiError(401, 'UNAUTHENTICATED', 'Please log in');
  return user;
}

async function checkPassword(user, password) {
  if (await bcrypt.compare(password ?? '', user.passwordHash)) return;
  const message = password ? 'That is not your current password' : 'Enter your current password to change your email';
  // Not 401: the person is still logged in.
  throw new ApiError(400, 'WRONG_PASSWORD', message, [{ field: 'currentPassword', message }]);
}

export async function updateProfile(id, { currentPassword, ...changes }) {
  const user = await load(id);
  if (changes.email !== user.email) await checkPassword(user, currentPassword);
  // Undefined removes a cleared field, so the unique username index ignores it.
  for (const [key, value] of Object.entries(changes)) user.set(key, value ?? undefined);
  return publicUser(await user.save());
}

export async function setPicture(id, picture) {
  const user = await load(id);
  user.picture = picture;
  return publicUser(await user.save());
}

export async function changePassword(id, { currentPassword, newPassword }) {
  const user = await load(id);
  await checkPassword(user, currentPassword);
  user.passwordHash = await hashPassword(newPassword);
  // Logs out every other device: their tokens carry the old number.
  user.tokenVersion += 1;
  return user.save();
}
