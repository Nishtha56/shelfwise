import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, Navigate, NavLink, Outlet } from 'react-router';
import { getMe, logout } from '../../api/auth.js';
import { ErrorState, Loading } from '../../components/ui.jsx';
import { CartContext, useCartState } from '../billing/cart.js';

const LINKS = [
  ['/', 'Dashboard'],
  ['/billing', 'Billing'],
  ['/products', 'Products'],
  ['/bills', 'Bills'],
];

function Shell({ user, onSignOut }) {
  const cart = useCartState(user.id);
  return (
    <CartContext.Provider value={cart}>
      <header className="sticky top-0 z-20 bg-linear-to-r from-emerald-950 via-emerald-900 to-teal-800 text-white shadow-md print:hidden">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <Link to="/" className="flex items-center gap-2 text-lg font-bold">
            <span aria-hidden="true" className="grid size-8 place-items-center rounded-lg bg-linear-to-br from-emerald-300 to-teal-400 text-emerald-950">S</span>
            ShelfWise
          </Link>
          <nav aria-label="Main" className="order-last flex w-full gap-1 overflow-x-auto sm:order-none sm:w-auto">
            {LINKS.map(([to, label]) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className="rounded-full px-3 py-1.5 text-sm font-medium text-emerald-50 hover:bg-white/10 aria-[current=page]:bg-white aria-[current=page]:text-emerald-900"
              >
                {label}
                {to === '/billing' && cart.lines.length > 0 && (
                  <span className="badge ml-1 bg-amber-300 text-amber-950">{cart.lines.length}</span>
                )}
              </NavLink>
            ))}
          </nav>
          <span className="ml-auto max-w-32 truncate text-sm font-medium text-emerald-50">{user.shopName}</span>
          <button type="button" className="cursor-pointer rounded-lg border border-white/40 px-3 py-1.5 text-sm font-medium hover:bg-white/10" onClick={onSignOut}>
            Log out
          </button>
        </div>
      </header>
      <main className="mx-auto max-w-6xl p-4 sm:py-6">
        <Outlet context={{ user }} />
      </main>
    </CartContext.Provider>
  );
}

// Also the guard for every page that needs a login.
export default function Layout() {
  const queryClient = useQueryClient();
  const me = useQuery({ queryKey: ['me'], queryFn: getMe, staleTime: 60_000 });

  if (me.isPending) return <Loading />;
  // Keep the page on a failed background refetch. `null` means logged out, so test for undefined.
  if (me.data === undefined) return <ErrorState error={me.error} onRetry={me.refetch} />;
  if (!me.data) return <Navigate to="/login" replace />;

  const signOut = async () => {
    try {
      await logout();
    } catch (error) {
      window.alert(`Could not log out: ${error.message}`);
      return;
    }
    sessionStorage.removeItem(`cart:${me.data.id}`);
    queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' });
    queryClient.setQueryData(['me'], null);
  };

  return <Shell key={me.data.id} user={me.data} onSignOut={signOut} />;
}
