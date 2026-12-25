import bcrypt from 'bcryptjs';
import { User } from '../models/user.model.js';
import { ApiError } from '../utils/ApiError.js';

const COST = 12;
// Compared against when no user exists, so both login failures take about as long.
const DUMMY_HASH = bcrypt.hashSync('no-such-user', COST);

const publicUser = (u) => ({ id: u.id, name: u.name, shopName: u.shopName, email: u.email });

export async function register({ password, ...data }) {
  const passwordHash = await bcrypt.hash(password, COST);
  return publicUser(await User.create({ ...data, passwordHash }));
}

export async function login({ email, password }) {
  const user = await User.findOne({ email }).select('+passwordHash');
  const matches = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !matches) throw new ApiError(401, 'INVALID_CREDENTIALS', 'Incorrect email or password');
  return publicUser(user);
}

export async function getUser(id) {
  const user = await User.findById(id);
  if (!user) throw new ApiError(401, 'UNAUTHENTICATED', 'Please log in');
  return publicUser(user);
}
