import * as profile from '../services/profile.service.js';
import { startSession } from './auth.controller.js';

export async function update(req, res) {
  res.json({ data: await profile.updateProfile(req.user.id, req.validated.body) });
}

export async function setPicture(req, res) {
  res.json({ data: await profile.setPicture(req.user.id, req.validated.body.picture) });
}

export async function removePicture(req, res) {
  res.json({ data: await profile.setPicture(req.user.id, undefined) });
}

export async function changePassword(req, res) {
  startSession(res, await profile.changePassword(req.user.id, req.validated.body));
  res.status(204).end();
}
