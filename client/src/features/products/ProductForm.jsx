import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { useOutletContext } from 'react-router';
import { z } from 'zod';
import { createProduct, updateProduct } from '../../api/products.js';
import { Field, FormError } from '../../components/ui.jsx';
import { applyServerErrors, categoryLabel, FALLBACK_CATEGORY, toPaise, UNITS } from '../../utils/format.js';

const money = z.string().regex(/^\d{1,7}(\.\d{1,2})?$/, 'Enter an amount such as 45.50');
const count = z.string().regex(/^\d{1,5}$/, 'Enter a whole number');
const schema = z.object({
  name: z.string().trim().min(1, 'Enter a name').max(100),
  sku: z.string().trim().min(1, 'Enter a SKU').max(30),
  category: z.string(),
  unit: z.enum(UNITS),
  costPaise: money,
  sellPaise: money,
  reorderLevel: count,
  expiryDate: z.string(),
  openingStock: count,
});

const toForm = (p, categories) => ({
  name: p?.name ?? '',
  sku: p?.sku ?? '',
  category: categories.includes(p?.category) ? p.category : FALLBACK_CATEGORY,
  unit: p?.unit ?? 'pcs',
  costPaise: p ? (p.costPaise / 100).toFixed(2) : '',
  sellPaise: p ? (p.sellPaise / 100).toFixed(2) : '',
  reorderLevel: String(p?.reorderLevel ?? 5),
  expiryDate: p?.expiryDate?.slice(0, 10) ?? '',
  openingStock: '0',
});

// Fills a page, or with `onCancel` a narrow panel.
export default function ProductForm({ product, onSaved, onCancel, onDirty }) {
  const queryClient = useQueryClient();
  const { categories } = useOutletContext().user;
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isDirty, isSubmitting },
  } = useForm({ resolver: zodResolver(schema), defaultValues: toForm(product, categories) });

  useEffect(() => onDirty?.(isDirty), [isDirty, onDirty]);

  const onSubmit = async ({ openingStock, ...values }) => {
    const body = {
      ...values,
      costPaise: toPaise(values.costPaise),
      sellPaise: toPaise(values.sellPaise),
      reorderLevel: Number(values.reorderLevel),
      expiryDate: values.expiryDate || null,
    };
    try {
      const saved = product
        ? await updateProduct(product._id, body)
        : await createProduct({ ...body, openingStock: Number(openingStock) });
      await Promise.all(
        [['products'], ['product', saved._id], ['dashboard']].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
      onSaved(saved);
    } catch (error) {
      applyServerErrors(error, setError);
    }
  };

  const input = (name, label, props) => (
    <Field label={label} error={errors[name]}>
      <input className="input" {...props} {...register(name)} />
    </Field>
  );
  const select = (name, label, options, display = (o) => o) => (
    <Field label={label} error={errors[name]}>
      <select className="input" {...register(name)}>
        {options.map((o) => (
          <option key={o} value={o}>
            {display(o)}
          </option>
        ))}
      </select>
    </Field>
  );

  return (
    <form
      className={onCancel ? 'grid grid-cols-2 items-start gap-4 px-6 pt-1' : 'card grid gap-4 p-6 sm:grid-cols-2 xl:grid-cols-3'}
      onSubmit={handleSubmit(onSubmit)}
      noValidate
    >
      <div className="col-span-full empty:hidden">
        <FormError error={errors.root} />
      </div>
      <div className={onCancel ? 'col-span-full' : ''}>{input('name', 'Name')}</div>
      {input('sku', 'SKU')}
      {select('category', 'Category', categories, categoryLabel)}
      {select('unit', 'Unit', UNITS)}
      {input('costPaise', 'Cost price (₹)', { inputMode: 'decimal' })}
      {input('sellPaise', 'Selling price (₹)', { inputMode: 'decimal' })}
      {input('reorderLevel', 'Reorder level', { inputMode: 'numeric' })}
      {input('expiryDate', 'Expiry date (optional)', { type: 'date' })}
      {!product && input('openingStock', 'Opening stock', { inputMode: 'numeric' })}
      <div
        className={`col-span-full flex gap-2 ${onCancel ? 'sticky bottom-0 -mx-6 border-t border-slate-200 bg-white px-6 py-4' : ''}`}
      >
        <button type="submit" className={`btn ${onCancel ? 'flex-1' : ''}`} disabled={isSubmitting}>
          {isSubmitting ? 'Saving…' : 'Save'}
        </button>
        {onCancel && (
          <button type="button" className="btn-plain" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
