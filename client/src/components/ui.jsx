import { Funnel, Search, TriangleAlert } from 'lucide-react';
import { cloneElement, useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router';

export function Field({ label, error, children }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
      </label>
      {cloneElement(children, { id, 'aria-invalid': Boolean(error), 'aria-describedby': error ? `${id}-error` : undefined })}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm text-red-700">
          {error.message}
        </p>
      )}
    </div>
  );
}

export const FormError = ({ error }) =>
  error ? (
    <p role="alert" className="rounded bg-red-50 p-2 text-red-800">
      {error.message}
    </p>
  ) : null;

export const Loading = () => (
  <div role="status" className="space-y-3 p-1">
    <span className="sr-only">Loading…</span>
    <div className="h-28 rounded-2xl bg-slate-200/70 motion-safe:animate-pulse" />
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="h-20 rounded-2xl bg-slate-200/70 motion-safe:animate-pulse" />
      ))}
    </div>
  </div>
);

// Stays at the top while the page scrolls. On phones the app bar already does, so this scrolls away there.
export const PageHeader = ({ icon: Icon, title, note, children }) => (
  <header className="flex flex-wrap items-center gap-3 lg:sticky lg:top-0 lg:z-10 lg:-mx-6 lg:-mt-6 lg:bg-slate-50/85 lg:px-6 lg:pt-6 lg:pb-4 lg:backdrop-blur-md print:static">
    <span
      aria-hidden="true"
      className="grid size-12 place-items-center rounded-2xl bg-linear-to-br from-emerald-600 to-teal-700 text-white shadow-md shadow-emerald-900/20"
    >
      <Icon className="size-6" />
    </span>
    <div className="mr-auto min-w-0 flex-1 basis-32">
      <h1 className="title">{title}</h1>
      <p className="text-sm text-slate-600">{note}</p>
    </div>
    {children}
  </header>
);

// Each card is [label, value, colours, icon, link, selected]. Cards without a link only show a number.
export const KpiCards = ({ cards }) => (
  <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
    {cards.map(([label, value, colors, Icon, to, selected]) => {
      const Card = to ? Link : 'div';
      return (
        <Card
          key={label}
          {...(to && { to, 'aria-current': selected || undefined })}
          className={`group relative overflow-hidden rounded-2xl bg-linear-to-br p-4 text-white shadow-md ${to ? 'transition hover:-translate-y-0.5 hover:shadow-lg' : ''} ${selected ? 'ring-3 ring-amber-400 ring-offset-2' : ''} ${colors}`}
        >
          <Icon
            aria-hidden="true"
            className="absolute -right-3 -bottom-4 size-20 text-white/15 transition group-hover:scale-110"
          />
          <span className="relative block text-sm">{label}</span>
          <span className="relative text-xl font-bold sm:text-2xl">{value}</span>
        </Card>
      );
    })}
  </div>
);

export const SearchInput = ({ label, value, onChange }) => (
  <div className="relative flex-1">
    <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-slate-400" />
    <input
      className="input rounded-full py-2.5 pr-4 pl-11"
      type="search"
      maxLength={100}
      aria-label={label}
      placeholder={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  </div>
);

// Opens and closes the filter panel, and shows how many filters are on.
export const FilterButton = ({ open, count, onClick }) => (
  <button type="button" className="btn-plain rounded-full px-5" aria-expanded={open} aria-controls="filters" onClick={onClick}>
    <Funnel aria-hidden="true" className={`size-4 ${count > 0 ? 'fill-emerald-700 text-emerald-700' : ''}`} />
    Filter
    {count > 0 && (
      <span className="badge bg-emerald-700 text-white">
        {count}
        <span className="sr-only"> on</span>
      </span>
    )}
  </button>
);

// Asks before something is removed. Stays open with the reason if onConfirm fails.
export function ConfirmDialog({ title, confirmLabel, busyLabel, onConfirm, onClose, children }) {
  const dialog = useRef(null);
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal();
  }, []);

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
      onClose();
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={dialog}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-text`}
      onCancel={(e) => busy && e.preventDefault()}
      onClose={onClose}
      onClick={(e) => e.target === dialog.current && !busy && onClose()}
      className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-3xl bg-white text-slate-900 shadow-2xl backdrop:bg-slate-950/50 backdrop:backdrop-blur-xs"
    >
      <div className="space-y-4 p-6">
        <div className="flex items-start gap-4">
          <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-red-100 text-red-700">
            <TriangleAlert className="size-5" />
          </span>
          <div className="min-w-0">
            <h2 id={`${id}-title`} className="text-lg font-bold break-words">
              {title}
            </h2>
            <div id={`${id}-text`} className="mt-1 text-sm text-slate-600">
              {children}
            </div>
          </div>
        </div>
        <FormError error={error} />
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-plain" disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn from-red-600 to-red-700 hover:from-red-700 hover:to-red-800 focus-visible:outline-red-700"
            disabled={busy}
            onClick={confirm}
          >
            {busy ? busyLabel : confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}

export const ErrorState = ({ error, onRetry }) => (
  <div role="alert" className="card">
    <p className="mb-2">{error.message}</p>
    <button type="button" className="btn" onClick={() => onRetry()}>
      Retry
    </button>
  </div>
);

export const EmptyState = ({ children }) => <div className="card px-4 py-10 text-center text-slate-700">{children}</div>;

export const Pagination = ({ meta, onPage }) => {
  const pages = Math.max(1, Math.ceil(meta.total / meta.limit));
  return (
    <nav aria-label="Pages" className="flex items-center justify-center gap-3 text-sm">
      <button type="button" className="btn-plain" disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)}>
        Previous
      </button>
      <span>
        Page {meta.page} of {pages}
      </span>
      <button type="button" className="btn-plain" disabled={meta.page >= pages} onClick={() => onPage(meta.page + 1)}>
        Next
      </button>
    </nav>
  );
};
