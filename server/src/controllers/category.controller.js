import * as categories from '../services/category.service.js';

export async function list(req, res) {
  res.json({ data: await categories.listCategories(req.user.id) });
}

export async function add(req, res) {
  res.status(201).json({ data: await categories.addCategory(req.user.id, req.validated.body.name) });
}

export async function remove(req, res) {
  res.json({ data: await categories.deleteCategory(req.user.id, req.params.name) });
}
