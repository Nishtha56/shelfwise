import { Cookie, CupSoda, Milk, Package, Sparkles, SprayCan, Tag, Wheat } from 'lucide-react';

const LOOKS = {
  grocery: [Wheat, 'from-amber-400 to-orange-500'],
  dairy: [Milk, 'from-sky-400 to-blue-600'],
  snacks: [Cookie, 'from-rose-400 to-pink-600'],
  beverages: [CupSoda, 'from-cyan-400 to-teal-600'],
  household: [SprayCan, 'from-violet-400 to-indigo-600'],
  'personal-care': [Sparkles, 'from-fuchsia-400 to-purple-600'],
  other: [Package, 'from-slate-400 to-slate-600'],
};

const COLORS = [
  'from-lime-500 to-green-600',
  'from-red-400 to-rose-600',
  'from-indigo-400 to-blue-700',
  'from-yellow-500 to-amber-600',
  'from-purple-400 to-violet-700',
];

// The shop's own categories get a tag, in a colour that stays the same for each name.
const ownLook = (name = '') => [Tag, COLORS[[...name].reduce((sum, c) => sum + c.codePointAt(0), 0) % COLORS.length]];

// Decorative: the category or product name is always written beside it.
export function CategoryIcon({ category, className = 'size-10 rounded-xl' }) {
  const [Icon, colors] = LOOKS[category] ?? ownLook(category);
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center bg-linear-to-br text-white shadow-sm ${colors} ${className}`}
    >
      <Icon className="size-1/2" strokeWidth={2} />
    </span>
  );
}
