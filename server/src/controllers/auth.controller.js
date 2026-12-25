import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import * as auth from '../services/auth.service.js';

const WEEK = 7 * 24 * 60 * 60 * 1000;
const cookie = { httpOnly: true, sameSite: 'strict', secure: env.NODE_ENV === 'production' };

export function startSession(res, user) {
  const token = jwt.sign({ sub: user.id, v: user.tokenVersion }, env.JWT_SECRET, { expiresIn: '7d' });
  res.cookie('token', token, { ...cookie, maxAge: WEEK });
}

export async function register(req, res) {
  const user = await auth.register(req.validated.body);
  startSession(res, user);
  res.status(201).json({ data: auth.publicUser(user) });
}

export async function login(req, res) {
  const user = await auth.login(req.validated.body);
  startSession(res, user);
  res.json({ data: auth.publicUser(user) });
}

export function logout(req, res) {
  res.clearCookie('token', cookie).status(204).end();
}

export async function me(req, res) {
  res.json({ data: await auth.getUser(req.user.id) });
}
