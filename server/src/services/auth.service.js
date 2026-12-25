import bcrypt from 'bcryptjs';
import { User } from '../models/user.model.js';
import { ApiError } from '../utils/ApiError.js';

const COST = 12;
// Compared against when no user exists, so both login failures take about as long.
const DUMMY_HASH = bcrypt.hashSync('no-such-user', COST);

export const hashPassword = (password) => bcrypt.hash(password, COST);

export const publicUser = (u) => ({
  id: u.id,
  name: u.name,
  shopName: u.shopName,
  email: u.email,
  username: u.username ?? null,
  phone: u.phone ?? null,
  gstNumber: u.gstNumber ?? null,
  picture: u.picture ?? null,
  categories: u.categories,
});

export async function register({ password, ...data }) {
  const passwordHash = await hashPassword(password);
  return User.create({ ...data, passwordHash });
}

export async function login({ identifier, password }) {
  const user = await User.findOne(identifier.includes('@') ? { email: identifier } : { username: identifier }).select(
    '+passwordHash +picture'
  );
  const matches = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !matches) throw new ApiError(401, 'INVALID_CREDENTIALS', 'Incorrect email, username or password');
  return user;
}

export async function getUser(id) {
  const user = await User.findById(id).select('+picture');
  if (!user) throw new ApiError(401, 'UNAUTHENTICATED', 'Please log in');
  return publicUser(user);
}
