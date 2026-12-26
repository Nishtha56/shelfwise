import * as drafts from '../services/draft.service.js';

export async function list(req, res) {
  res.json({ data: await drafts.listDrafts(req.user.id) });
}

export async function save(req, res) {
  res.status(201).json({ data: await drafts.saveDraft(req.user.id, req.validated.body) });
}

export async function remove(req, res) {
  await drafts.deleteDraft(req.user.id, req.params.id);
  res.status(204).end();
}
