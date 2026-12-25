import { useQuery } from '@tanstack/react-query';
import { Package } from 'lucide-react';
import { useNavigate, useParams } from 'react-router';
import { getProduct } from '../../api/products.js';
import { ErrorState, Loading, PageHeader } from '../../components/ui.jsx';
import ProductForm from './ProductForm.jsx';

export default function ProductFormPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const product = useQuery({ queryKey: ['product', id], queryFn: () => getProduct(id) });

  if (product.isPending) return <Loading />;
  if (!product.data) return <ErrorState error={product.error} onRetry={product.refetch} />;

  return (
    <div className="space-y-4">
      <PageHeader icon={Package} title="Edit product" note="Change stock from the product page" />
      <ProductForm key={id} product={product.data} onSaved={() => navigate(`/products/${id}`)} />
    </div>
  );
}
