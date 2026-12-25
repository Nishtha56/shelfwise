import { useState } from 'react';
import { formatCompact, formatDay, formatMoney } from '../../utils/format.js';

// One colour for every bar: length shows the amount and the label says what it is.
const BAR = 'bg-emerald-700';

// Rounds up to 1, 2, 2.5 or 5 times a power of ten, so the axis has clean numbers.
function niceMax(paise) {
  const rupees = Math.max(paise / 100, 1);
  const power = 10 ** Math.floor(Math.log10(rupees));
  return [1, 2, 2.5, 5, 10].find((step) => step * power >= rupees) * power * 100;
}

export function ChartCard({ title, note, columns, rows, className = '', children }) {
  return (
    <section aria-label={title} className={`card min-w-0 ${className}`}>
      <h3 className="font-semibold">{title}</h3>
      <p className="mb-4 text-sm text-slate-600">{note}</p>
      {children}
      {rows.length > 0 && (
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer text-slate-600">View as table</summary>
          <div className="mt-2 max-h-64 overflow-auto">
            <table className="w-full text-left tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600">
                  {columns.map((c, i) => (
                    <th key={c} className={`py-1 font-medium ${i ? 'text-right' : ''}`}>
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row[0]} className="border-b border-slate-100 last:border-0">
                    {row.map((cell, i) => (
                      <td key={columns[i]} className={`py-1 ${i ? 'text-right' : ''}`}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </section>
  );
}

const Tooltip = ({ value, label, className, style }) => (
  <span
    className={`pointer-events-none absolute z-10 whitespace-nowrap rounded-lg bg-slate-900 px-3 py-1.5 text-left text-xs text-slate-300 shadow-lg ${className}`}
    style={style}
  >
    <strong className="block text-sm text-white">{value}</strong>
    {label}
  </span>
);

export function DailyColumns({ data }) {
  const [active, setActive] = useState(null);
  const top = niceMax(Math.max(...data.map((d) => d.earnedPaise)));
  const point = data[active];

  const onKeyDown = (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    setActive((i) => Math.min(Math.max((i ?? data.length - 1) + step, 0), data.length - 1));
  };
  const onPointerMove = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    const index = Math.floor(((e.clientX - box.left) / box.width) * data.length);
    setActive(Math.min(Math.max(index, 0), data.length - 1));
  };
  const centre = ((active ?? 0) + 0.5) / data.length;

  return (
    <div className="flex gap-2 text-xs text-slate-600">
      <div aria-hidden="true" className="flex h-52 flex-col justify-between text-right tabular-nums">
        {[1, 0.5, 0].map((f) => (
          <span key={f} className="-my-2 leading-4">
            {formatCompact(top * f)}
          </span>
        ))}
      </div>
      <div className="min-w-0 flex-1">
        <div
          role="group"
          tabIndex={0}
          aria-label="Daily sales chart. Use the left and right arrow keys to read each day."
          className="relative h-52 rounded-sm outline-offset-4 focus-visible:outline-2 focus-visible:outline-emerald-700"
          onPointerMove={onPointerMove}
          onPointerLeave={() => setActive(null)}
          onFocus={(e) => e.target.matches(':focus-visible') && setActive(data.length - 1)}
          onBlur={() => setActive(null)}
          onKeyDown={onKeyDown}
        >
          {['top-0', 'top-1/2', 'top-full'].map((y) => (
            <div key={y} className={`absolute inset-x-0 border-t border-slate-200 ${y}`} />
          ))}
          <div className="absolute inset-0 flex items-end">
            {data.map((d, i) => (
              <div key={d.date} className="flex h-full flex-1 items-end justify-center px-px">
                <div
                  className={`w-full max-w-6 rounded-t ${i === active ? 'bg-emerald-500' : BAR}`}
                  style={{ height: `${(d.earnedPaise / top) * 100}%`, minHeight: d.earnedPaise ? 2 : 0 }}
                />
              </div>
            ))}
          </div>
          {point && (
            <Tooltip
              className="-top-2"
              // Slides with the pointer, so it never leaves the chart at either end.
              style={{ left: `${centre * 100}%`, transform: `translateX(-${centre * 100}%)` }}
              value={formatMoney(point.earnedPaise)}
              label={`${formatDay(point.date)} · ${point.bills} ${point.bills === 1 ? 'bill' : 'bills'}`}
            />
          )}
          <span className="sr-only" aria-live="polite">
            {point && `${formatDay(point.date)}: ${formatMoney(point.earnedPaise)}, ${point.bills} bills`}
          </span>
        </div>
        <div aria-hidden="true" className="mt-2 flex justify-between">
          {[0, Math.floor((data.length - 1) / 2), data.length - 1].map((i) => (
            <span key={i}>{formatDay(data[i].date)}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

export function RankedBars({ rows }) {
  const top = Math.max(...rows.map((r) => r.paise), 1);
  return (
    <ul className="space-y-1">
      {rows.map((r) => (
        <li
          key={r.key}
          tabIndex={0}
          className="group relative flex items-center gap-3 rounded-lg px-1 py-1.5 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-emerald-700"
        >
          {r.icon}
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex justify-between gap-3 text-sm">
              <span className="truncate">{r.label}</span>
              <span className="font-semibold tabular-nums">{formatMoney(r.paise)}</span>
            </div>
            <div className={`h-2.5 rounded-r ${BAR} group-hover:bg-emerald-500`} style={{ width: `${(r.paise / top) * 100}%` }} />
          </div>
          <Tooltip
            className="right-1 bottom-full hidden group-hover:block group-focus-visible:block"
            value={formatMoney(r.paise)}
            label={r.detail}
          />
        </li>
      ))}
    </ul>
  );
}
