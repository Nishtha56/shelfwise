import { X } from 'lucide-react';
import { useCallback, useEffect, useId, useRef } from 'react';
import ProductForm from './ProductForm.jsx';

// Slides in from the right, over the product list.
export default function AddProductPanel({ onSaved, onClose }) {
  const dialog = useRef(null);
  const dirty = useRef(false);
  const id = useId();
  const onDirty = useCallback((value) => {
    dirty.current = value;
  }, []);
  // Closing the dialog, rather than just removing it, puts the focus back where it was.
  const close = () => dialog.current.close();

  useEffect(() => {
    if (dialog.current.open) return;
    dialog.current.showModal();
    dialog.current.querySelector('input').focus();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={id}
      // Once something is typed, only Cancel and the cross close the panel.
      onCancel={(e) => dirty.current && e.preventDefault()}
      onClick={(e) => e.target === dialog.current && !dirty.current && close()}
      onClose={onClose}
      className="slide-in mr-0 ml-auto h-dvh max-h-none w-full max-w-none overflow-y-auto overscroll-contain bg-white text-slate-900 shadow-2xl backdrop:bg-slate-950/40 sm:w-[30vw] sm:min-w-96 sm:rounded-l-3xl"
    >
      <div className="flex min-h-full flex-col">
        <header className="sticky top-0 z-10 flex items-start gap-3 bg-white px-6 pt-5 pb-4">
          <div className="mr-auto">
            <h2 id={id} className="text-xl font-bold">
              Add product
            </h2>
            <p className="text-sm text-slate-600">Add its price, stock and expiry date</p>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={close}
            className="-mr-2 cursor-pointer rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-emerald-700"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </header>
        <ProductForm
          onDirty={onDirty}
          onCancel={close}
          onSaved={(product) => {
            onSaved(product);
            dialog.current?.close();
          }}
        />
      </div>
    </dialog>
  );
}
