import { BadgePercent, ChevronRight, LayoutDashboard, LogOut, Package, ReceiptText, Settings, ShoppingCart } from 'lucide-react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { Avatar } from '../../components/Avatar.jsx';
import { CartContext, useCartState } from '../billing/cart.js';

const LINKS = [
  ['/', 'Dashboard', LayoutDashboard],
  ['/billing', 'Billing', ShoppingCart],
  ['/products', 'Products', Package],
  ['/discounts', 'Discounts', BadgePercent],
  ['/bills', 'Bills', ReceiptText],
];

const Brand = () => (
  <Link to="/" className="flex items-center gap-2.5 text-lg font-bold tracking-tight">
    <span
      aria-hidden="true"
      className="grid size-9 place-items-center rounded-xl bg-linear-to-br from-emerald-300 to-cyan-400 text-emerald-950 shadow-lg shadow-emerald-950/40"
    >
      S
    </span>
    ShelfWise
  </Link>
);

const CartCount = ({ count, className }) =>
  count > 0 ? <span className={`badge bg-amber-300 text-amber-950 ${className}`}>{count}</span> : null;

// Phones have room for five tabs, so Settings is in the top bar there.
const SIDE_LINKS = [...LINKS, ['/settings', 'Settings', Settings]];

// Sidebar on wide screens; top bar and bottom tabs on phones.
export default function Shell({ user, onSignOut }) {
  const cart = useCartState(user.id);
  const { pathname } = useLocation();
  const count = cart.lines.length;

  return (
    <CartContext.Provider value={cart}>
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-60 flex-col overflow-hidden bg-linear-to-b from-emerald-950 via-emerald-900 to-teal-800 p-4 text-white lg:flex print:hidden">
        <div aria-hidden="true" className="absolute -right-16 -bottom-10 size-56 rounded-full bg-cyan-400/20 blur-3xl" />
        <div className="px-2 py-3">
          <Brand />
        </div>
        <nav aria-label="Main" className="mt-6 grid gap-1.5">
          {SIDE_LINKS.map(([to, label, Icon]) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className="flex items-center gap-3 rounded-xl px-3 py-2.5 font-medium text-emerald-50 transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white aria-[current=page]:bg-white aria-[current=page]:text-emerald-900 aria-[current=page]:shadow-lg"
            >
              <Icon aria-hidden="true" className="size-5" />
              {label}
              {to === '/billing' && <CartCount count={count} className="ml-auto" />}
            </NavLink>
          ))}
        </nav>
        <div className="relative mt-auto rounded-2xl border border-white/15 bg-white/10 p-3">
          <NavLink
            to="/profile"
            aria-label={`Profile of ${user.name}, ${user.shopName}`}
            className="-m-1 flex items-center gap-3 rounded-xl p-1 transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white aria-[current=page]:bg-white/15"
          >
            <Avatar user={user} />
            <span className="min-w-0">
              <span className="block truncate font-semibold">{user.shopName}</span>
              <span className="block truncate text-sm text-emerald-100">{user.name}</span>
            </span>
            <ChevronRight aria-hidden="true" className="ml-auto size-4 shrink-0" />
          </NavLink>
          <button
            type="button"
            onClick={onSignOut}
            className="mt-3 flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-white/10 py-2 text-sm font-medium transition hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-white"
          >
            <LogOut aria-hidden="true" className="size-4" />
            Log out
          </button>
        </div>
      </aside>

      <header className="sticky top-0 z-20 flex items-center gap-3 bg-linear-to-r from-emerald-950 via-emerald-900 to-teal-800 px-4 py-3 text-white shadow-md lg:hidden print:hidden">
        <Brand />
        <Link to="/profile" aria-label="Profile" className="ml-auto flex min-w-0 items-center gap-2 text-sm font-medium">
          <span className="max-w-28 truncate">{user.shopName}</span>
          <Avatar user={user} className="size-9 text-xs" />
        </Link>
        <Link to="/settings" aria-label="Settings" className="rounded-lg bg-white/10 p-2 hover:bg-white/20">
          <Settings aria-hidden="true" className="size-5" />
        </Link>
        <button
          type="button"
          aria-label="Log out"
          onClick={onSignOut}
          className="cursor-pointer rounded-lg bg-white/10 p-2 hover:bg-white/20"
        >
          <LogOut aria-hidden="true" className="size-5" />
        </button>
      </header>

      <main className="pb-24 lg:pb-0 lg:pl-60 print:p-0">
        <div key={pathname} className="page-enter p-4 sm:p-6">
          <Outlet context={{ user }} />
        </div>
      </main>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-slate-200 bg-white/95 px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] backdrop-blur lg:hidden print:hidden"
      >
        {LINKS.map(([to, label, Icon]) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className="group relative grid justify-items-center gap-0.5 rounded-lg py-0.5 text-xs font-medium text-slate-600 aria-[current=page]:text-emerald-800"
          >
            <span className="rounded-full px-3 py-1 group-aria-[current=page]:bg-linear-to-r group-aria-[current=page]:from-emerald-700 group-aria-[current=page]:to-teal-700 group-aria-[current=page]:text-white">
              <Icon aria-hidden="true" className="size-5" />
            </span>
            {label}
            {to === '/billing' && <CartCount count={count} className="absolute top-0 left-1/2 ml-2" />}
          </NavLink>
        ))}
      </nav>
    </CartContext.Provider>
  );
}
