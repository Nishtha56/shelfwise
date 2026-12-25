import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { useNavigate, useParams } from 'react-router';
import { z } from 'zod';
import { createProduct, getProduct, updateProduct } from '../../api/products.js';
import { ErrorState, Field, FormError, Loading } from '../../components/ui.jsx';
import { applyServerErrors, CATEGORIES, toPaise, UNITS } from '../../utils/format.js';

const money = z.string().regex(/^\d{1,7}(\.\d{1,2})?$/, 'Enter an amount such as 45.50');
const count = z.string().regex(/^\d{1,5}$/, 'Enter a whole number');
const schema = z.object({
  name: z.string().trim().min(1, 'Enter a name').max(100),
  sku: z.string().trim().min(1, 'Enter a SKU').max(30),
  category: z.enum(CATEGORIES),
  unit: z.enum(UNITS),
  costPaise: money,
  sellPaise: money,
  reorderLevel: count,
  expiryDate: z.string(),
  openingStock: count,
});

const toForm = (p) => ({
  name: p?.name ?? '',
  sku: p?.sku ?? '',
  category: p?.category ?? 'other',
  unit: p?.unit ?? 'pcs',
  costPaise: p ? (p.costPaise / 100).toFixed(2) : '',
  sellPaise: p ? (p.sellPaise / 100).toFixed(2) : '',
  reorderLevel: String(p?.reorderLevel ?? 5),
  expiryDate: p?.expiryDate?.slice(0, 10) ?? '',
  openingStock: '0',
});

function ProductForm({ product }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema), defaultValues: toForm(product) });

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
        [['products'], ['product', saved._id], ['dashboard']].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey })
        )
      );
      navigate(`/products/${saved._id}`);
    } catch (error) {
      applyServerErrors(error, setError);
    }
  };

  const input = (name, label, props) => (
    <Field label={label} error={errors[name]}>
      <input className="input" {...props} {...register(name)} />
    </Field>
  );
  const select = (name, label, options) => (
    <Field label={label} error={errors[name]}>
      <select className="input" {...register(name)}>
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    </Field>
  );

  return (
    <form className="card grid gap-3 sm:grid-cols-2" onSubmit={handleSubmit(onSubmit)} noValidate>
      <div className="sm:col-span-2">
        <FormError error={errors.root} />
      </div>
      {input('name', 'Name')}
      {input('sku', 'SKU')}
      {select('category', 'Category', CATEGORIES)}
      {select('unit', 'Unit', UNITS)}
      {input('costPaise', 'Cost price (₹)', { inputMode: 'decimal' })}
      {input('sellPaise', 'Selling price (₹)', { inputMode: 'decimal' })}
      {input('reorderLevel', 'Reorder level', { inputMode: 'numeric' })}
      {input('expiryDate', 'Expiry date (optional)', { type: 'date' })}
      {!product && input('openingStock', 'Opening stock', { inputMode: 'numeric' })}
      <div className="sm:col-span-2">
        <button type="submit" className="btn" disabled={isSubmitting}>
          Save
        </button>
      </div>
    </form>
  );
}

export default function ProductFormPage() {
  const { id } = useParams();
  const product = useQuery({ queryKey: ['product', id], queryFn: () => getProduct(id), enabled: Boolean(id) });

  if (id && product.isPending) return <Loading />;
  if (id && !product.data) return <ErrorState error={product.error} onRetry={product.refetch} />;

  return (
    <>
      <h1 className="title mb-4">{id ? 'Edit product' : 'Add product'}</h1>
      <ProductForm key={id ?? 'new'} product={id ? product.data : undefined} />
    </>
  );
}
