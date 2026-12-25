import * as bills from '../services/bill.service.js';
import { emailBill } from '../services/mail.service.js';

export async function create(req, res) {
  res.status(201).json({ data: await bills.createBill(req.user.id, req.validated.body) });
}

export async function list(req, res) {
  res.json(await bills.listBills(req.user.id, req.validated.query));
}

export async function get(req, res) {
  res.json({ data: await bills.getBill(req.user.id, req.params.id) });
}

export async function email(req, res) {
  await emailBill(req.user.id, req.params.id, req.validated.body);
  res.status(204).end();
}
