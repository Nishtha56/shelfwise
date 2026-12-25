import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Settings, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { addCategory, deleteCategory, listCategories } from '../../api/categories.js';
import { ConfirmDialog, ErrorState, Field, Loading, PageHeader } from '../../components/ui.jsx';
import { CategoryIcon } from '../../utils/categories.jsx';
import { categoryLabel, FALLBACK_CATEGORY } from '../../utils/format.js';

const countOf = (n) => `${n} ${n === 1 ? 'product' : 'products'}`;

function Categories() {
  const queryClient = useQueryClient();
  const categories = useQuery({ queryKey: ['categories'], queryFn: listCategories });
  const [name, setName] = useState('');
  const [error, setError] = useState(null);
  const [done, setDone] = useState('');
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(null);

  const change = async (action, message) => {
    setError(null);
    setDone('');
    const names = await action();
    // The rest of the app reads the list from the logged-in user.
    queryClient.setQueryData(['me'], (user) => user && { ...user, categories: names });
    const changed = ['categories', 'products', 'product', 'dashboard'];
    await Promise.all(changed.map((key) => queryClient.invalidateQueries({ queryKey: [key] })));
    setDone(message);
  };

  const add = async (e) => {
    e.preventDefault();
    if (!name.trim()) return setError({ message: 'Enter a category name' });
    setBusy(true);
    try {
      await change(() => addCategory(name), `${name.trim()} added`);
      setName('');
    } catch (err) {
      setError({ message: err.details?.[0]?.message ?? err.message });
    }
    setBusy(false);
  };

  return (
    <section aria-labelledby="categories-title" className="card space-y-5 p-6">
      {deleting && (
        <ConfirmDialog
          title={`Delete ${categoryLabel(deleting.name)}?`}
          confirmLabel="Delete"
          busyLabel="Deleting…"
          onConfirm={() => change(() => deleteCategory(deleting.name), `${categoryLabel(deleting.name)} deleted`)}
          onClose={() => setDeleting(null)}
        >
          {deleting.products > 0
            ? `${countOf(deleting.products)} will move to ${categoryLabel(FALLBACK_CATEGORY)}.`
            : 'No products use this category.'}
        </ConfirmDialog>
      )}
      <div>
        <h2 id="categories-title" className="text-lg font-bold">
          Product categories
        </h2>
        <p className="text-sm text-slate-600">Used when you add products, bulk upload, filter and bill.</p>
      </div>

      <form className="flex max-w-xl items-start gap-3" onSubmit={add} noValidate>
        <div className="flex-1">
          <Field label="New category" error={error}>
            <input
              className="input"
              maxLength={30}
              placeholder="Fruits & vegetables"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
            />
          </Field>
        </div>
        <button type="submit" className="btn mt-6" disabled={busy}>
          <Plus aria-hidden="true" className="size-5" />
          Add
        </button>
      </form>
      <p role="status" className="text-sm font-medium text-emerald-800 empty:hidden">
        {done}
      </p>

      {categories.isPending && <Loading />}
      {categories.isError && !categories.data && <ErrorState error={categories.error} onRetry={categories.refetch} />}
      {categories.data && (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {categories.data.map((c) => (
            <li key={c.name} className="flex items-center gap-3 rounded-xl border border-slate-200 p-3">
              <CategoryIcon category={c.name} />
              <div className="mr-auto min-w-0">
                <p className="font-semibold break-words">{categoryLabel(c.name)}</p>
                <p className="text-sm text-slate-600">{countOf(c.products)}</p>
              </div>
              {c.name === FALLBACK_CATEGORY ? (
                <span className="badge bg-slate-100 text-slate-700">Always kept</span>
              ) : (
                <button
                  type="button"
                  aria-label={`Delete ${categoryLabel(c.name)}`}
                  disabled={busy}
                  onClick={() => setDeleting(c)}
                  className="cursor-pointer rounded-lg p-2 text-slate-500 transition hover:bg-red-50 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-red-700 disabled:opacity-50"
                >
                  <Trash2 aria-hidden="true" className="size-5" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function SettingsPage() {
  return (
    <div className="space-y-4">
      <PageHeader icon={Settings} title="Settings" note="Set up ShelfWise for your shop" />
      <Categories />
    </div>
  );
}
