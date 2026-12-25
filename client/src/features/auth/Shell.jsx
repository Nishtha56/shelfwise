import {
  BadgePercent,
  ChevronRight,
  LayoutDashboard,
  LogOut,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  ReceiptText,
  Settings,
  ShoppingCart,
} from 'lucide-react';
import { useState } from 'react';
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

const Brand = ({ small = false }) => (
  <Link to="/" className="flex items-center gap-2.5 text-lg font-bold tracking-tight">
    <span
      aria-hidden="true"
      className="grid size-9 place-items-center rounded-xl bg-linear-to-br from-emerald-300 to-cyan-400 text-emerald-950 shadow-lg shadow-emerald-950/40"
    >
      S
    </span>
    <span className={small ? 'sr-only' : ''}>ShelfWise</span>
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
  // Remembered in this browser. Only the wide-screen sidebar can be made small.
  const [small, setSmall] = useState(() => localStorage.getItem('sidebar') === 'small');
  const toggle = () => {
    localStorage.setItem('sidebar', small ? 'full' : 'small');
    setSmall(!small);
    setTip(null);
  };
  // The small sidebar shows only icons, so the name pops out beside the one in use.
  const [tip, setTip] = useState(null);
  const showTip = (label) => {
    if (!small) return {};
    const show = (e) => {
      const { top, height } = e.currentTarget.getBoundingClientRect();
      setTip({ label, top: top + height / 2 });
    };
    const hide = () => setTip(null);
    return { onMouseEnter: show, onFocus: show, onMouseLeave: hide, onBlur: hide, onClick: hide };
  };
  const toggleLabel = small ? 'Expand menu' : 'Collapse menu';
  const ToggleIcon = small ? PanelLeftOpen : PanelLeftClose;

  return (
    <CartContext.Provider value={cart}>
      <aside
        className={`fixed inset-y-0 left-0 z-20 hidden flex-col overflow-hidden bg-linear-to-b from-emerald-950 via-emerald-900 to-teal-800 p-4 text-white transition-[width] duration-200 motion-reduce:transition-none lg:flex print:hidden ${small ? 'w-20' : 'w-60'}`}
      >
        <div aria-hidden="true" className="absolute -right-16 -bottom-10 size-56 rounded-full bg-cyan-400/20 blur-3xl" />
        <div className={`flex items-center py-3 ${small ? 'justify-center' : 'pl-2'}`}>
          <Brand small={small} />
        </div>
        <nav
          aria-label="Main"
          className="-mx-1 mt-3 grid min-h-0 content-start gap-1.5 overflow-y-auto p-1 [scrollbar-width:none]"
        >
          {SIDE_LINKS.map(([to, label, Icon]) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              {...showTip(label)}
              className="group relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 font-medium whitespace-nowrap text-emerald-50 transition hover:bg-white/20 hover:text-white focus-visible:outline-2 focus-visible:outline-white aria-[current=page]:bg-white aria-[current=page]:text-emerald-900 aria-[current=page]:shadow-lg"
            >
              <Icon
                aria-hidden="true"
                className="size-5 shrink-0 transition-transform duration-200 group-hover:scale-130 motion-reduce:transition-none"
              />
              <span className={small ? 'sr-only' : ''}>{label}</span>
              {to === '/billing' && <CartCount count={count} className={small ? 'absolute top-0 right-0' : 'ml-auto'} />}
            </NavLink>
          ))}
        </nav>
        <button
          type="button"
          aria-expanded={!small}
          {...showTip(toggleLabel)}
          onClick={toggle}
          className="group relative mt-auto mb-2 flex shrink-0 cursor-pointer items-center gap-3 rounded-xl px-3.5 py-2.5 font-medium whitespace-nowrap text-emerald-50 transition hover:bg-white/20 hover:text-white focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white"
        >
          <ToggleIcon
            aria-hidden="true"
            className="size-5 shrink-0 transition-transform duration-200 group-hover:scale-130 motion-reduce:transition-none"
          />
          <span className={small ? 'sr-only' : ''}>{toggleLabel}</span>
        </button>
        <div className={`relative shrink-0 rounded-2xl border border-white/15 bg-white/10 ${small ? 'p-0.5' : 'p-2.5'}`}>
          <NavLink
            to="/profile"
            {...showTip('Profile')}
            aria-label={`Profile of ${user.name}, ${user.shopName}`}
            className="flex items-center gap-3 rounded-xl p-0.5 transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white aria-[current=page]:bg-white/15"
          >
            <Avatar user={user} />
            <span className={small ? 'hidden' : 'min-w-0'}>
              <span className="block truncate font-semibold">{user.shopName}</span>
              <span className="block truncate text-sm text-emerald-100">{user.name}</span>
            </span>
            <ChevronRight aria-hidden="true" className={`ml-auto size-4 shrink-0 ${small ? 'hidden' : ''}`} />
          </NavLink>
          <button
            type="button"
            {...showTip('Log out')}
            onClick={onSignOut}
            className="mt-2 flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-white/10 py-2 text-sm font-medium transition hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-white"
          >
            <LogOut aria-hidden="true" className="size-4 shrink-0" />
            <span className={small ? 'sr-only' : 'whitespace-nowrap'}>Log out</span>
          </button>
        </div>
      </aside>
      {tip && (
        <div
          aria-hidden="true"
          style={{ top: tip.top }}
          className="tip pointer-events-none fixed left-[5.5rem] z-30 hidden -translate-y-1/2 rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-semibold whitespace-nowrap text-white shadow-lg lg:block print:hidden"
        >
          <span className="absolute top-1/2 -left-1 size-2.5 -translate-y-1/2 rotate-45 bg-slate-900" />
          {tip.label}
        </div>
      )}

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

      <main
        className={`pb-24 transition-[padding] duration-200 motion-reduce:transition-none lg:pb-0 print:p-0 ${small ? 'lg:pl-20' : 'lg:pl-60'}`}
      >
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
