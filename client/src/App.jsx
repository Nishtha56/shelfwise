import { Link, Navigate, Route, Routes } from 'react-router';
import AuthPage from './features/auth/AuthPage.jsx';
import Layout from './features/auth/Layout.jsx';
import BillDetails from './features/billing/BillDetails.jsx';
import BillingPage from './features/billing/BillingPage.jsx';
import BillList from './features/billing/BillList.jsx';
import Dashboard from './features/dashboard/Dashboard.jsx';
import DiscountsPage from './features/products/DiscountsPage.jsx';
import ProductDetails from './features/products/ProductDetails.jsx';
import ProductFormPage from './features/products/ProductFormPage.jsx';
import ProductImportPage from './features/products/ProductImportPage.jsx';
import ProductList from './features/products/ProductList.jsx';
import ProfilePage from './features/profile/ProfilePage.jsx';
import SettingsPage from './features/settings/SettingsPage.jsx';

const NotFound = () => (
  <main className="p-6">
    <h1 className="text-xl font-semibold">Page not found</h1>
    <Link className="underline" to="/">
      Go to the dashboard
    </Link>
  </main>
);

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<AuthPage key="login" mode="login" />} />
      <Route path="/register" element={<AuthPage key="register" mode="register" />} />
      <Route element={<Layout />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/billing" element={<BillingPage />} />
        <Route path="/bills" element={<BillList />} />
        <Route path="/bills/:id" element={<BillDetails />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/products" element={<ProductList />} />
        <Route path="/discounts" element={<DiscountsPage />} />
        <Route path="/products/import" element={<ProductImportPage />} />
        <Route path="/products/new" element={<Navigate to="/products?new=1" replace />} />
        <Route path="/products/:id" element={<ProductDetails />} />
        <Route path="/products/:id/edit" element={<ProductFormPage />} />
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
