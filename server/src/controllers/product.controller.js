import * as products from '../services/product.service.js';

export async function list(req, res) {
  res.json(await products.listProducts(req.user.id, req.validated.query));
}

export async function get(req, res) {
  res.json({ data: await products.getProduct(req.user.id, req.params.id) });
}

export async function create(req, res) {
  res.status(201).json({ data: await products.createProduct(req.user.id, req.validated.body) });
}

export async function createMany(req, res) {
  res.status(201).json({ data: await products.createProducts(req.user.id, req.validated.body.products) });
}

export async function update(req, res) {
  res.json({ data: await products.updateProduct(req.user.id, req.params.id, req.validated.body) });
}

export async function archive(req, res) {
  await products.archiveProduct(req.user.id, req.params.id);
  res.status(204).end();
}

export async function movements(req, res) {
  res.json(await products.listMovements(req.user.id, req.params.id, req.validated.query));
}
