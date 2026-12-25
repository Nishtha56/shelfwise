import { getSummary } from '../services/dashboard.service.js';
import { recordMovement } from '../services/movement.service.js';
import { getSales } from '../services/sales.service.js';

export async function createMovement(req, res) {
  res.status(201).json({ data: await recordMovement(req.user.id, req.validated.body) });
}

export async function summary(req, res) {
  res.json({ data: await getSummary(req.user.id, req.validated.query) });
}

export async function sales(req, res) {
  res.json({ data: await getSales(req.user.id, req.validated.query) });
}
