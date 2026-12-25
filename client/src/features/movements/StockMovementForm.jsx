import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { recordMovement } from '../../api/products.js';
import { Field, FormError } from '../../components/ui.jsx';
import { applyServerErrors } from '../../utils/format.js';

// "opening" is recorded only when a product is created.
const REASONS = {
  IN: ['purchase', 'customer-return', 'correction'],
  OUT: ['sale', 'damaged', 'expired', 'correction'],
};

const schema = z.object({
  reason: z.string().min(1),
  quantity: z
    .string()
    .regex(/^[1-9]\d{0,4}$/, 'Enter a whole number of 1 or more'),
  note: z.string().trim().max(200, 'Keep the note under 200 characters'),
});

export default function StockMovementForm({ productId, type }) {
  const queryClient = useQueryClient();
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { reason: REASONS[type][0], quantity: '', note: '' },
  });

  const onSubmit = async ({ reason, quantity, note }) => {
    try {
      await recordMovement({ productId, type, reason, quantity: Number(quantity), note: note || undefined });
      reset();
    } catch (error) {
      applyServerErrors(error, setError);
    }
    // Refresh after a failure too: a 409 means the stock shown may be out of date.
    await Promise.all(
      [['product', productId], ['movements', productId], ['products'], ['dashboard']].map((queryKey) =>
        queryClient.invalidateQueries({ queryKey })
      )
    );
  };

  return (
    <form className="card space-y-3" onSubmit={handleSubmit(onSubmit)} noValidate>
      <h2 className="font-semibold">{type === 'IN' ? 'Stock in' : 'Stock out'}</h2>
      <FormError error={errors.root} />
      <Field label="Reason" error={errors.reason}>
        <select className="input" {...register('reason')}>
          {REASONS[type].map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
      </Field>
      <Field label="Quantity" error={errors.quantity}>
        <input className="input" inputMode="numeric" {...register('quantity')} />
      </Field>
      <Field label="Note (optional)" error={errors.note}>
        <input className="input" {...register('note')} />
      </Field>
      <button type="submit" className="btn" disabled={isSubmitting}>
        Save
      </button>
    </form>
  );
}
