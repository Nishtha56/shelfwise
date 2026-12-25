const initials = (name) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase();

// Decorative: the person's or shop's name is always written beside it.
export const Avatar = ({ user, className = 'size-10 text-sm' }) =>
  user.picture ? (
    <img src={user.picture} alt="" className={`shrink-0 rounded-full object-cover ring-2 ring-white/40 ${className}`} />
  ) : (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center rounded-full bg-linear-to-br from-emerald-300 to-cyan-400 font-bold text-emerald-950 ring-2 ring-white/40 ${className}`}
    >
      {initials(user.name)}
    </span>
  );
