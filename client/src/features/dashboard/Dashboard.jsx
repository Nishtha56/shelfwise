import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Boxes, CalendarClock, CalendarX2, IndianRupee, Package, Plus, ReceiptText, TrendingDown } from 'lucide-react';
import { useState } from 'react';
import { Link, useOutletContext } from 'react-router';
import { getSales, getSummary } from '../../api/products.js';
import { EmptyState, ErrorState, KpiCards, Loading } from '../../components/ui.jsx';
import { CategoryIcon } from '../../utils/categories.jsx';
import { categoryLabel, formatDay, formatMoney } from '../../utils/format.js';
import { ChartCard, DailyColumns, RankedBars } from './charts.jsx';

const greeting = () => {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  return hour < 17 ? 'Good afternoon' : 'Good evening';
};
const RANGES = [7, 30, 90];
const share = (part, whole) => `${whole ? Math.round((part / whole) * 100) : 0}% of total`;

function Change({ now, before, days }) {
  if (!before) return <span className="text-slate-600">No sales in the {days} days before</span>;
  const percent = Math.round(((now - before) / before) * 100);
  const style = percent > 0 ? 'text-emerald-800' : percent < 0 ? 'text-red-700' : 'text-slate-600';
  return (
    <span className={style}>
      {percent > 0 ? '▲ +' : percent < 0 ? '▼ ' : ''}
      {percent}% vs previous {days} days
    </span>
  );
}

function Sales({ sales, days, setDays, updating }) {
  const { period, byDay, byCategory, topProducts } = sales;
  const stats = [
    [
      'Sales',
      formatMoney(period.earnedPaise),
      <Change key="c" now={period.earnedPaise} before={period.previousEarnedPaise} days={days} />,
    ],
    ['Profit', formatMoney(period.profitPaise), 'Sales minus cost price'],
    ['Bills', period.bills, 'Saved from Billing'],
    ['Average bill', formatMoney(period.bills ? period.earnedPaise / period.bills : 0), 'Sales per bill'],
  ];

  return (
    <section aria-label="Sales" className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-xl font-bold">Sales</h2>
        <div role="group" aria-label="Date range" className="flex gap-1 rounded-full bg-slate-200/70 p-1">
          {RANGES.map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={n === days}
              onClick={() => setDays(n)}
              className="cursor-pointer rounded-full px-3 py-1 text-sm font-medium text-slate-700 aria-pressed:bg-white aria-pressed:text-emerald-900 aria-pressed:shadow-sm"
            >
              {n} days
            </button>
          ))}
        </div>
      </div>

      <div className={`space-y-3 transition-opacity ${updating ? 'opacity-60' : ''}`}>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {stats.map(([label, value, note]) => (
            <div key={label} className="card bg-linear-to-br from-white to-emerald-50">
              <p className="text-sm text-slate-600">{label}</p>
              <p className="text-xl font-bold sm:text-2xl">{value}</p>
              <p className="mt-1 text-xs text-slate-600">{note}</p>
            </div>
          ))}
        </div>

        {period.bills === 0 ? (
          <EmptyState>
            <p className="mb-3">No sales in the last {days} days. Save a bill to see your charts.</p>
            <Link className="btn" to="/billing">
              Make a sale
            </Link>
          </EmptyState>
        ) : (
          <div className="grid gap-3 lg:grid-cols-2">
            <ChartCard
              className="lg:col-span-2"
              title="Sales by day"
              note={`Rupees earned each day, last ${days} days`}
              columns={['Day', 'Bills', 'Earned']}
              rows={byDay.map((d) => [formatDay(d.date), d.bills, formatMoney(d.earnedPaise)])}
            >
              <DailyColumns key={days} data={byDay} />
            </ChartCard>
            <ChartCard
              title="Earned by category"
              note={`Last ${days} days`}
              columns={['Category', 'Units', 'Earned']}
              rows={byCategory.map((c) => [categoryLabel(c.category), c.quantity, formatMoney(c.earnedPaise)])}
            >
              <RankedBars
                rows={byCategory.map((c) => ({
                  key: c.category,
                  label: categoryLabel(c.category),
                  icon: <CategoryIcon category={c.category} className="size-8 rounded-lg" />,
                  paise: c.earnedPaise,
                  detail: `${c.quantity} sold · ${share(c.earnedPaise, period.earnedPaise)}`,
                }))}
              />
            </ChartCard>
            <ChartCard
              title="Top products"
              note={`Highest earning, last ${days} days`}
              columns={['Product', 'Units', 'Earned']}
              rows={topProducts.map((p) => [p.name, p.quantity, formatMoney(p.earnedPaise)])}
            >
              <RankedBars
                rows={topProducts.map((p) => ({
                  key: p.id,
                  label: p.name,
                  paise: p.earnedPaise,
                  detail: `${p.quantity} sold · ${share(p.earnedPaise, period.earnedPaise)}`,
                }))}
              />
            </ChartCard>
          </div>
        )}
      </div>
    </section>
  );
}

function Stock({ summary: s, stockByCategory }) {
  const alerts = [
    ['Low stock', s.lowStock, 'low', TrendingDown, 'from-amber-50 to-amber-200 text-amber-950'],
    ['Expired', s.expired, 'expired', CalendarX2, 'from-red-50 to-red-200 text-red-950'],
    ['Expiring within 30 days', s.expiringSoon, 'expiring', CalendarClock, 'from-orange-50 to-orange-200 text-orange-950'],
  ];
  return (
    <section aria-label="Stock" className="space-y-3">
      <h2 className="text-xl font-bold">Stock now</h2>
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="grid content-start gap-3">
          {alerts.map(([label, value, status, Icon, colors]) => (
            <Link
              key={status}
              to={`/products?status=${status}`}
              className={`flex items-center gap-3 rounded-2xl bg-linear-to-r p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${colors}`}
            >
              <span aria-hidden="true" className="order-first grid size-10 place-items-center rounded-full bg-white/70 font-bold">
                <Icon className="size-5" />
              </span>
              <span className="font-medium">{label}</span>
              <span className="ml-auto text-2xl font-bold">{value}</span>
            </Link>
          ))}
        </div>
        <ChartCard
          title="Stock value by category"
          note="At cost price, all products on the shelf"
          columns={['Category', 'Products', 'Value']}
          rows={stockByCategory.map((c) => [categoryLabel(c.category), c.products, formatMoney(c.stockValuePaise)])}
        >
          <RankedBars
            rows={stockByCategory.map((c) => ({
              key: c.category,
              label: categoryLabel(c.category),
              icon: <CategoryIcon category={c.category} className="size-8 rounded-lg" />,
              paise: c.stockValuePaise,
              detail: `${c.products} ${c.products === 1 ? 'product' : 'products'} · ${share(c.stockValuePaise, s.stockValuePaise)}`,
            }))}
          />
        </ChartCard>
      </div>
    </section>
  );
}

export default function Dashboard() {
  const { user } = useOutletContext();
  const [days, setDays] = useState(30);
  const summary = useQuery({ queryKey: ['dashboard'], queryFn: getSummary });
  const sales = useQuery({
    queryKey: ['dashboard', 'sales', days],
    queryFn: () => getSales(days),
    placeholderData: keepPreviousData,
  });

  for (const query of [summary, sales]) {
    if (query.isError && !query.data) return <ErrorState error={query.error} onRetry={query.refetch} />;
  }
  if (!summary.data || !sales.data) return <Loading />;

  const s = summary.data;
  const { allTime, stockByCategory } = sales.data;
  if (s.totalProducts === 0 && allTime.bills === 0) {
    return (
      <EmptyState>
        <p className="mb-3">Your shop has no products yet.</p>
        <Link className="btn" to="/products?new=1">
          Add your first product
        </Link>
      </EmptyState>
    );
  }

  const tiles = [
    ["Today's sales", formatMoney(s.salesTodayPaise), 'from-emerald-700 to-teal-800', IndianRupee, '/bills'],
    ['Bills today', s.billsToday, 'from-teal-700 to-cyan-800', ReceiptText, '/bills'],
    ['Stock value', formatMoney(s.stockValuePaise), 'from-sky-700 to-indigo-800', Boxes, '/products'],
    ['Total products', s.totalProducts, 'from-indigo-700 to-violet-800', Package, '/products'],
  ];

  return (
    <div className="space-y-8">
      <div className="space-y-3">
        <section
          aria-label="All time"
          className="relative flex flex-wrap items-end gap-x-10 gap-y-5 overflow-hidden rounded-3xl bg-linear-to-br from-emerald-950 via-emerald-800 to-teal-700 p-6 text-white shadow-lg sm:p-8"
        >
          <div aria-hidden="true" className="absolute -top-24 right-10 size-72 rounded-full bg-cyan-300/20 blur-3xl" />
          <div aria-hidden="true" className="absolute -right-10 -bottom-24 size-64 rounded-full border-[2.5rem] border-white/5" />
          <h1 className="relative w-full text-lg font-semibold">
            {greeting()}, {user.name.split(' ')[0]}
          </h1>
          <div className="relative">
            <p className="font-medium text-emerald-100">Total earned</p>
            <p className="text-4xl font-bold tracking-tight sm:text-5xl">{formatMoney(allTime.earnedPaise)}</p>
            <p className="mt-1 text-sm text-emerald-100">All sales billed so far</p>
          </div>
          <dl className="relative flex gap-8">
            {[
              ['Total profit', formatMoney(allTime.profitPaise)],
              ['Total bills', allTime.bills],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-sm text-emerald-100">{label}</dt>
                <dd className="text-xl font-bold">{value}</dd>
              </div>
            ))}
          </dl>
          <Link
            className="btn relative from-white to-emerald-50 text-emerald-900 hover:from-emerald-50 hover:to-emerald-100 sm:ml-auto"
            to="/billing"
          >
            <Plus aria-hidden="true" className="size-5" />
            New bill
          </Link>
        </section>
        <KpiCards cards={tiles} />
      </div>

      <Sales sales={sales.data} days={days} setDays={setDays} updating={sales.isPlaceholderData} />
      <Stock summary={s} stockByCategory={stockByCategory} />
    </div>
  );
}
