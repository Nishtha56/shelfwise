import { cloneElement, useId } from 'react';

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

export const Loading = () => <p role="status">Loading…</p>;

export const ErrorState = ({ error, onRetry }) => (
  <div role="alert" className="card">
    <p className="mb-2">{error.message}</p>
    <button type="button" className="btn" onClick={() => onRetry()}>
      Retry
    </button>
  </div>
);

export const EmptyState = ({ children }) => <div className="card text-center">{children}</div>;

export const Pagination = ({ meta, onPage }) => {
  const pages = Math.max(1, Math.ceil(meta.total / meta.limit));
  return (
    <nav aria-label="Pages" className="flex items-center gap-3">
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
