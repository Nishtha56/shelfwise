import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, FilePenLine, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { deleteDraft, listDrafts } from '../../api/drafts.js';
import { ConfirmDialog, ErrorState } from '../../components/ui.jsx';
import { formatDateTime, formatMoney } from '../../utils/format.js';
import { cartTotal, openDraft, useCart } from './cart.js';

const SHOWN = 3;

const matches = (draft, search) => {
  const text = search.trim().toLowerCase();
  const phone = text.replace(/[\s()-]/g, '');
  return (
    [draft.customerName, draft.customerEmail].some((v) => v?.toLowerCase().includes(text)) ||
    (/^\+?\d{3,}$/.test(phone) && draft.customerPhone?.replace(/[\s()-]/g, '').includes(phone))
  );
};

// Carts put aside for later. Shows nothing when there are none.
export default function Drafts({ search }) {
  const cart = useCart();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [all, setAll] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [replacing, setReplacing] = useState(null);
  const drafts = useQuery({ queryKey: ['drafts'], queryFn: listDrafts });

  if (drafts.isError && !drafts.data) return <ErrorState error={drafts.error} onRetry={drafts.refetch} />;
  const found = (drafts.data ?? []).filter((d) => !search.trim() || matches(d, search));
  if (found.length === 0) return null;

  const open = (draft) => {
    const { lines, notes } = openDraft(draft);
    cart.load(draft, lines);
    navigate('/billing', { state: { draftNotes: notes } });
  };
  const choose = (draft) => {
    // Already open, perhaps with changes that are not saved yet.
    if (cart.draftId === draft._id) navigate('/billing');
    else if (cart.lines.length > 0) setReplacing(draft);
    else open(draft);
  };
  const nameOf = (d) =>
    d.customerName ||
    d.customerPhone ||
    (d.customerEmail ? <span className="normal-case">{d.customerEmail}</span> : 'Walk-in customer');

  return (
    <section aria-labelledby="drafts-title" className="space-y-2">
      <div className="flex items-center gap-2">
        <h2 id="drafts-title" className="font-bold">
          Draft bills
        </h2>
        <span className="badge bg-amber-100 text-amber-900">{found.length}</span>
        {found.length > SHOWN && (
          <button type="button" className="ml-auto cursor-pointer text-sm underline" onClick={() => setAll(!all)}>
            {all ? 'Show less' : 'Show all'}
          </button>
        )}
      </div>
      <ul className="card divide-y divide-amber-100 overflow-hidden border-amber-200 bg-amber-50/60 p-0">
        {found.slice(0, all ? undefined : SHOWN).map((d) => {
          const { lines, notes } = openDraft(d);
          const inCart = cart.draftId === d._id;
          return (
            <li key={d._id} className="flex items-center transition hover:bg-amber-100/60">
              <button
                type="button"
                className="group flex min-w-0 flex-1 cursor-pointer items-center gap-3 p-4 text-left disabled:cursor-not-allowed"
                disabled={lines.length === 0 && !inCart}
                onClick={() => choose(d)}
              >
                <span
                  aria-hidden="true"
                  className="grid size-11 shrink-0 place-items-center rounded-xl bg-linear-to-br from-amber-100 to-amber-300 text-amber-900"
                >
                  <FilePenLine className="size-5" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate">{nameOf(d)}</span>
                  <span className="block truncate text-sm text-slate-600">
                    {d.items.map((i) => `${i.product?.name ?? 'Deleted product'} × ${i.quantity}`).join(', ')}
                  </span>
                  <span className="block text-sm text-slate-500">{formatDateTime(d.updatedAt)}</span>
                </span>
                <span className="ml-auto shrink-0 text-right">
                  <span className="block text-lg font-bold">{formatMoney(cartTotal(lines))}</span>
                  <span className="badge bg-amber-200 text-amber-950">
                    {inCart
                      ? 'In cart'
                      : lines.length === 0
                        ? 'Nothing left to sell'
                        : notes.length > 0
                          ? 'Stock changed'
                          : 'Draft'}
                  </span>
                </span>
                <ChevronRight
                  aria-hidden="true"
                  className="size-5 shrink-0 text-slate-400 transition group-hover:translate-x-0.5"
                />
              </button>
              <button
                type="button"
                aria-label="Delete draft"
                className="mr-2 cursor-pointer rounded-lg p-2 text-slate-500 transition hover:bg-red-100 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-red-700"
                onClick={() => setDeleting(d)}
              >
                <Trash2 aria-hidden="true" className="size-5" />
              </button>
            </li>
          );
        })}
      </ul>
      {deleting && (
        <ConfirmDialog
          title="Delete this draft?"
          confirmLabel="Delete"
          busyLabel="Deleting…"
          onConfirm={async () => {
            try {
              await deleteDraft(deleting._id);
            } catch (error) {
              // Already gone, for example deleted on another device.
              if (error.status !== 404) throw error;
            }
            await queryClient.invalidateQueries({ queryKey: ['drafts'] });
          }}
          onClose={() => setDeleting(null)}
        >
          {nameOf(deleting)}, {deleting.items.length} {deleting.items.length === 1 ? 'product' : 'products'}. Stock does not
          change.
        </ConfirmDialog>
      )}
      {replacing && (
        <ConfirmDialog
          title="Replace your cart?"
          confirmLabel="Open draft"
          busyLabel="Opening…"
          onConfirm={() => open(replacing)}
          onClose={() => setReplacing(null)}
        >
          Your cart already has {cart.lines.length} {cart.lines.length === 1 ? 'product' : 'products'}. Opening this draft removes
          them. To keep them, cancel and save the cart as a draft first.
        </ConfirmDialog>
      )}
    </section>
  );
}
