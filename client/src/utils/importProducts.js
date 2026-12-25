import { categoryLabel, FALLBACK_CATEGORY, toCategory, toPaise, UNITS } from './format.js';

export const MAX_ROWS = 500;

// Heading in the file, field in the API, and whether a value is needed.
const COLUMNS = [
  ['Name', 'name', true],
  ['SKU', 'sku', true],
  ['Category', 'category'],
  ['Unit', 'unit'],
  ['Cost price', 'costPaise', true],
  ['Selling price', 'sellPaise', true],
  ['Discount %', 'discountPercent'],
  ['Reorder level', 'reorderLevel'],
  ['Opening stock', 'openingStock'],
  ['Expiry date', 'expiryDate'],
];

// The examples must still work after their category is deleted.
const example = (categories, name) => (categories.includes(name) ? name : FALLBACK_CATEGORY);

export const template = (categories) =>
  [
    COLUMNS.map(([heading]) => heading).join(','),
    `Basmati rice 1kg,RICE-1,${example(categories, 'grocery')},pack,90,110,0,5,20,2027-06-30`,
    `Hand wash 250ml,WASH-250,${example(categories, 'personal-care')},pcs,65,85.50,10,5,12,`,
  ].join('\r\n');

// Handles quoted values, line breaks inside quotes, and files that use semicolons.
export function parseCsv(input) {
  const text = input.replace(/^\uFEFF/, '');
  const firstLine = text.split('\n', 1)[0];
  const separator = firstLine.split(';').length > firstLine.split(',').length ? ';' : ',';
  const rows = [[]];
  let value = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') value += c;
      else if (text[i + 1] === '"') value += text[(i += 1)];
      else quoted = false;
    } else if (c === '"' && value === '') quoted = true;
    else if (c === separator || c === '\n') {
      rows.at(-1).push(value.replace(/\r$/, ''));
      value = '';
      if (c === '\n') rows.push([]);
    } else value += c;
  }
  rows.at(-1).push(value);
  return rows;
}

const simplify = (heading) =>
  String(heading ?? '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');

// Accepts 2027-06-30, 30/06/2027 and 30-06-2027 (day first), and Excel dates.
function toDay(value) {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const text = String(value).trim();
  const iso = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const local = text.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  const parts = iso ? iso.slice(1) : local ? [local[3], local[2], local[1]] : null;
  if (!parts) return null;
  const day = `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
  const date = new Date(`${day}T00:00:00Z`);
  // Rejects days that do not exist, such as 31 February.
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(day) ? day : null;
}

function readRow(cells, categories) {
  const product = {};
  const errors = [];
  const text = (key) => String(cells[key] ?? '').trim();
  const has = (key) => text(key) !== '';

  for (const [heading, key, required] of COLUMNS) if (required && !has(key)) errors.push(`${heading} is missing`);
  product.name = text('name');
  product.sku = text('sku').toUpperCase();
  if (product.name.length > 100) errors.push('Name is longer than 100 characters');
  if (product.sku.length > 30) errors.push('SKU is longer than 30 characters');

  if (has('category')) {
    product.category = toCategory(text('category'));
    if (!categories.includes(product.category)) {
      const names = categories.map(categoryLabel).join(', ');
      errors.push(`Category "${text('category')}" is not one of: ${names}. You can add it in Settings`);
    }
  }
  if (has('unit')) {
    product.unit = text('unit').toLowerCase();
    if (!UNITS.includes(product.unit)) errors.push(`Unit "${text('unit')}" is not one of: ${UNITS.join(', ')}`);
  }
  for (const [key, label] of [
    ['costPaise', 'Cost price'],
    ['sellPaise', 'Selling price'],
  ]) {
    if (!has(key)) continue;
    const amount = text(key).replace(/[₹,\s]/g, '');
    if (/^\d{1,7}(\.\d+)?$/.test(amount)) product[key] = toPaise(amount);
    else errors.push(`${label} "${text(key)}" is not an amount`);
  }
  for (const [key, label, max] of [
    ['discountPercent', 'Discount', 100],
    ['reorderLevel', 'Reorder level', 1_000_000],
    ['openingStock', 'Opening stock', 100_000],
  ]) {
    if (!has(key)) continue;
    const number = text(key).replace(/[,%\s]/g, '');
    if (/^\d+$/.test(number) && Number(number) <= max) product[key] = Number(number);
    else errors.push(`${label} must be a whole number from 0 to ${max.toLocaleString('en-IN')}`);
  }
  if (has('expiryDate')) {
    product.expiryDate = toDay(cells.expiryDate);
    if (!product.expiryDate) errors.push(`Expiry date "${text('expiryDate')}" should look like 30/06/2027`);
  }
  return { product, errors };
}

// Turns a sheet into rows of { line, product, errors }. Throws when the file as a whole cannot be used.
export function readProducts(sheet, categories) {
  const headings = (sheet[0] ?? []).map(simplify);
  const position = new Map(COLUMNS.map(([heading, key]) => [key, headings.indexOf(simplify(heading))]));
  const missing = COLUMNS.filter(([, key, required]) => required && position.get(key) < 0).map(([heading]) => heading);
  if (missing.length) throw new Error(`The first row must have these headings: ${missing.join(', ')}. Use the template.`);

  const rows = sheet
    .map((cells, i) => ({ cells, line: i + 1 }))
    .slice(1)
    .filter(({ cells }) => cells.some((c) => String(c ?? '').trim() !== ''))
    .map(({ cells, line }) => ({
      line,
      ...readRow(Object.fromEntries([...position].map(([key, i]) => [key, i < 0 ? null : cells[i]])), categories),
    }));
  if (!rows.length) throw new Error('The file has no products below the headings.');
  if (rows.length > MAX_ROWS) throw new Error(`The file has ${rows.length} products. Upload up to ${MAX_ROWS} at a time.`);

  const firstLine = new Map();
  for (const { product, errors, line } of rows) {
    if (!product.sku) continue;
    if (firstLine.has(product.sku)) errors.push(`SKU is already used on row ${firstLine.get(product.sku)}`);
    else firstLine.set(product.sku, line);
  }
  return rows;
}
