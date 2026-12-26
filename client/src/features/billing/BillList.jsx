import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Banknote, ChevronRight, IndianRupee, Plus, ReceiptText, Smartphone } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { listBills } from '../../api/bills.js';
import {
  EmptyState,
  ErrorState,
  Field,
  FilterButton,
  KpiCards,
  Loading,
  PageHeader,
  Pagination,
  SearchInput,
} from '../../components/ui.jsx';
import { formatDateTime, formatMoney, toPaise } from '../../utils/format.js';
import { isUpi } from './cart.js';
import Drafts from './Drafts.jsx';

const isAmount = (text) => /^\d{1,8}(\.\d{1,2})?$/.test(text);
// A date being typed passes through years such as 0002, which are not used yet.
const isDay = (text) => /^2\d{3}-\d{2}-\d{2}$/.test(text);

// Midnight at the start of a day in this browser's time zone, `plus` days later.
function midnight(day, plus = 0) {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year, month - 1, date + plus).toISOString();
}

function toQuery({ search, from, to, min, max, method, page }) {
  const query = { page: Number(page) || 1 };
  if (search.trim()) query.search = search.trim();
  if (isDay(from)) query.from = midnight(from);
  if (isDay(to)) query.before = midnight(to, 1);
  if (isAmount(min)) query.minPaise = toPaise(min);
  if (isAmount(max)) query.maxPaise = toPaise(max);
  if (['cash', 'upi'].includes(method)) query.paymentMethod = method;
  return query;
}

// The text in a box. Waits for a pause in typing before it calls onChange.
function useTyped(value, onChange) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  useEffect(() => {
    if (text === value) return undefined;
    const timer = setTimeout(() => onChange(text), 300);
    return () => clearTimeout(timer);
    // Only typing starts the timer.
  }, [text]);
  return [text, setText];
}

function AmountFilter({ label, value, onChange, error }) {
  const [text, setText] = useTyped(value, onChange);
  const problem = text && !isAmount(text) ? 'Enter an amount such as 250' : error;
  return (
    <Field label={label} error={problem && { message: problem }}>
      <input
        className="input"
        inputMode="decimal"
        maxLength={11}
        placeholder="Any"
        value={text}
        onChange={(e) => setText(e.target.value.trim())}
      />
    </Field>
  );
}

function Filters({ values, onChange, onClear, active }) {
  const { from, to, min, max, method } = values;
  const wrongDates = isDay(from) && isDay(to) && from > to;
  const wrongPrices = isAmount(min) && isAmount(max) && Number(min) > Number(max);
  const day = (key, label, error) => (
    <Field label={label} error={error && { message: error }}>
      <input
        className="input"
        type="date"
        min="2000-01-01"
        max="2999-12-31"
        value={values[key]}
        onChange={(e) => onChange(key, e.target.value)}
      />
    </Field>
  );
  return (
    <section
      id="filters"
      aria-label="Filters"
      className="card grid grid-cols-2 items-start gap-3 md:grid-cols-3 xl:grid-cols-[repeat(5,1fr)_auto]"
    >
      {day('from', 'From date')}
      {day('to', 'To date', wrongDates && 'This is before the from date')}
      <AmountFilter label="Lowest price (₹)" value={min} onChange={(v) => onChange('min', v)} />
      <AmountFilter
        label="Highest price (₹)"
        value={max}
        onChange={(v) => onChange('max', v)}
        error={wrongPrices && 'This is below the lowest price'}
      />
      <Field label="Payment">
        <select className="input" value={method} onChange={(e) => onChange('method', e.target.value)}>
          <option value="">All</option>
          <option value="cash">Cash</option>
          <option value="upi">UPI</option>
        </select>
      </Field>
      <button type="button" className="btn-plain mt-6" disabled={!active} onClick={onClear}>
        Clear
      </button>
    </section>
  );
}

function BillSearch({ value, onChange }) {
  const [text, setText] = useTyped(value, onChange);
  return <SearchInput label="Search name, phone, email or bill number" value={text} onChange={setText} />;
}

export default function BillList() {
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState(false);
  const [clears, setClears] = useState(0);
  // Filters live in the URL, so refresh and Back work.
  const values = Object.fromEntries(
    ['search', 'from', 'to', 'min', 'max', 'method', 'page'].map((key) => [key, params.get(key) ?? '']),
  );
  const query = toQuery(values);
  const bills = useQuery({ queryKey: ['bills', query], queryFn: () => listBills(query), placeholderData: keepPreviousData });

  const withParam = (key, value) => {
    const next = new URLSearchParams(window.location.search);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    return next;
  };
  const setParam = (key, value) => setParams(withParam(key, value), { replace: key !== 'page' });
  // Keeps the search and other filters, and changes only the payment method.
  const show = (method) => `/bills?${withParam('method', method)}`;
  const filtered = Object.keys(query).length > 1;
  const active = Object.entries(values).filter(([key, value]) => !['search', 'page'].includes(key) && value).length;
  const summary = bills.data?.summary;
  const total = bills.data?.meta.total;

  return (
    <div className="space-y-4">
      <PageHeader
        icon={ReceiptText}
        title="Bills"
        note={bills.data ? `${total} ${filtered ? 'found' : 'saved'}` : 'Your saved sales'}
      >
        <Link className="btn" to="/billing">
          <Plus aria-hidden="true" className="size-5" />
          New bill
        </Link>
      </PageHeader>
      {summary && (
        <KpiCards
          cards={[
            ['Total sales', formatMoney(summary.totalPaise), 'from-emerald-700 to-teal-800', IndianRupee, show('')],
            ['Bills', summary.bills, 'from-sky-700 to-indigo-800', ReceiptText, show('')],
            [
              'Cash',
              formatMoney(summary.cashPaise),
              'from-teal-700 to-cyan-800',
              Banknote,
              show('cash'),
              values.method === 'cash',
            ],
            [
              'UPI',
              formatMoney(summary.upiPaise),
              'from-indigo-700 to-violet-800',
              Smartphone,
              show('upi'),
              values.method === 'upi',
            ],
          ]}
        />
      )}
      <div className="flex gap-3">
        <BillSearch value={values.search} onChange={(v) => setParam('search', v)} />
        <FilterButton open={open} count={active} onClick={() => setOpen(!open)} />
      </div>
      {open && (
        <Filters
          key={clears}
          values={values}
          active={active}
          onChange={setParam}
          onClear={() => {
            setParams(values.search ? { search: values.search } : {}, { replace: true });
            // Also empties a box that was still being typed in.
            setClears((n) => n + 1);
          }}
        />
      )}
      {/* Drafts have no payment or date of sale, so the filters leave them out. */}
      {active === 0 && query.page === 1 && <Drafts search={values.search} />}
      {bills.isPending && <Loading />}
      {bills.isError && !bills.data && <ErrorState error={bills.error} onRetry={bills.refetch} />}
      {total === 0 && (
        <EmptyState>
          {filtered
            ? active
              ? 'No bills match these filters.'
              : 'No bills match this search.'
            : 'No bills yet. Your sales will be listed here.'}
        </EmptyState>
      )}
      {total > 0 && (
        <>
          <ul className="card divide-y divide-slate-100 overflow-hidden p-0">
            {bills.data.data.map((b) => (
              <li key={b._id}>
                <Link className="flex items-center group gap-3 p-4 transition hover:bg-emerald-50/70" to={`/bills/${b._id}`}>
                  <span className="grid h-11 min-w-11 place-items-center rounded-xl bg-linear-to-br from-emerald-100 to-teal-200 px-2 font-bold text-emerald-900">
                    #{b.number}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate">
                      {b.customerName ||
                        b.customerPhone ||
                        (b.customerEmail ? <span className="normal-case">{b.customerEmail}</span> : 'Walk-in customer')}
                    </span>
                    <span className="block text-sm text-slate-500">
                      {formatDateTime(b.createdAt)} · {b.items.length} {b.items.length === 1 ? 'product' : 'products'}
                    </span>
                  </span>
                  <span className="ml-auto text-right">
                    <span className="block text-lg font-bold">{formatMoney(b.totalPaise)}</span>
                    <span className={`badge ${isUpi(b) ? 'bg-violet-100 text-violet-900' : 'bg-emerald-100 text-emerald-900'}`}>
                      {isUpi(b) ? 'UPI' : 'Cash'}
                    </span>
                  </span>
                  <ChevronRight aria-hidden="true" className="size-5 text-slate-400 transition group-hover:translate-x-0.5" />
                </Link>
              </li>
            ))}
          </ul>
          <Pagination meta={bills.data.meta} onPage={(n) => setParam('page', String(n))} />
        </>
      )}
    </div>
  );
}
