import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { User } from '../models/user.model.js';
import { ApiError } from '../utils/ApiError.js';
import { getBill } from './bill.service.js';

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const money = (paise) => inr.format(paise / 100);
const escapeHtml = (text) =>
  text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function billEmail(bill, { shopName, gstNumber }, timezone) {
  const date = bill.createdAt.toLocaleString('en-IN', { timeZone: timezone, dateStyle: 'medium', timeStyle: 'short' });
  const savedPaise = bill.items.reduce((sum, i) => sum + ((i.listPaise ?? i.pricePaise) - i.pricePaise) * i.quantity, 0);
  const off = (i) => (i.discountPercent ? ` (${i.discountPercent}% off)` : '');
  const isUpi = bill.paymentMethod === 'upi';
  const thanks = `Paid ${isUpi ? 'by UPI' : 'in cash'}. Thank you!`;
  const totals = [
    ['Total', bill.totalPaise],
    ...(savedPaise > 0 ? [['You saved', savedPaise]] : []),
    ...(isUpi
      ? [['Paid by UPI', bill.totalPaise]]
      : [
          ['Cash received', bill.cashPaise],
          ['Change returned', bill.changePaise],
        ]),
  ];
  const cell = 'padding:6px 0;border-bottom:1px solid #e2e8f0';
  return {
    subject: `Bill #${bill.number} from ${shopName}`,
    text: [
      shopName,
      ...(gstNumber ? [`GSTIN: ${gstNumber}`] : []),
      `Bill #${bill.number}, ${date}`,
      '',
      ...bill.items.map((i) => `${i.name}: ${i.quantity} x ${money(i.pricePaise)}${off(i)} = ${money(i.totalPaise)}`),
      '',
      ...totals.map(([label, paise]) => `${label}: ${money(paise)}`),
      '',
      thanks,
    ].join('\n'),
    html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;color:#0f172a">
<div style="background:#065f46;color:#ffffff;padding:20px;border-radius:12px 12px 0 0">
<strong style="font-size:20px">${escapeHtml(shopName)}</strong>${gstNumber ? `<br>GSTIN: ${escapeHtml(gstNumber)}` : ''}<br>Bill #${bill.number}, ${date}</div>
<div style="border:1px solid #e2e8f0;border-top:0;padding:20px;border-radius:0 0 12px 12px">
${bill.customerName ? `<p>Dear ${escapeHtml(bill.customerName)},</p>` : ''}
<table style="width:100%;border-collapse:collapse">
${bill.items
  .map(
    (i) =>
      `<tr><td style="${cell}">${escapeHtml(i.name)}<br><small>${i.quantity} x ${money(i.pricePaise)}${off(i)}</small></td><td style="${cell};text-align:right">${money(i.totalPaise)}</td></tr>`
  )
  .join('\n')}
${totals
  .map(([label, paise], n) => `<tr><td style="padding:6px 0">${n ? label : `<strong>${label}</strong>`}</td><td style="text-align:right">${n ? money(paise) : `<strong>${money(paise)}</strong>`}</td></tr>`)
  .join('\n')}
</table><p style="text-align:center">${thanks}</p></div></div>`,
  };
}

export async function emailBill(ownerId, billId, { email, timezone }) {
  const bill = await getBill(ownerId, billId);
  if (!env.SMTP_USER || !env.SMTP_PASS) {
    throw new ApiError(503, 'EMAIL_NOT_CONFIGURED', 'Sending email is not set up on the server yet');
  }
  const user = await User.findById(ownerId);
  if (!user) throw new ApiError(401, 'UNAUTHENTICATED', 'Please log in');

  const transport = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    requireTLS: true,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  try {
    await transport.sendMail({
      from: { name: user.shopName, address: env.SMTP_USER },
      replyTo: user.email,
      to: { name: '', address: email },
      ...billEmail(bill, user, timezone),
    });
  } catch (error) {
    console.error('Email failed:', error.code, error.responseCode ?? '');
    throw error.code === 'EAUTH'
      ? new ApiError(502, 'EMAIL_LOGIN_FAILED', 'The mail account refused the login. Check SMTP_USER and SMTP_PASS')
      : new ApiError(502, 'EMAIL_FAILED', 'The email could not be sent. Check the address and try again');
  }
}
