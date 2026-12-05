import { Link } from 'react-router-dom';

export default function StatCard({ label, value, sub, accent = 'indigo', icon, valueSize = 'text-3xl', dense = false, to }) {
  const accents = {
    indigo: 'text-indigo-600 dark:text-indigo-400',
    emerald: 'text-emerald-600 dark:text-emerald-400',
    amber: 'text-amber-600 dark:text-amber-400',
    rose: 'text-rose-600 dark:text-rose-400',
    red: 'text-red-600 dark:text-red-400',
  };
  const badgeAccents = {
    indigo: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400',
    emerald: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400',
    amber: 'bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400',
    rose: 'bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400',
    red: 'bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400',
  };
  const Wrapper = to ? Link : 'div';
  const wrapperProps = to ? { to } : {};
  return (
    <Wrapper
      {...wrapperProps}
      className={`min-w-0 rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900 ${dense ? 'p-4' : 'p-6'} ${to ? 'block transition hover:border-red-300 hover:shadow-md dark:hover:border-red-900' : ''}`}
    >
      <div className="flex items-start justify-between gap-2">
        <p className={`font-medium uppercase leading-snug tracking-wide text-slate-400 ${dense ? 'text-[11px]' : 'text-xs'}`}>{label}</p>
        {icon && (
          <span className={`flex shrink-0 items-center justify-center rounded-xl ${badgeAccents[accent]} ${dense ? 'h-7 w-7 text-sm' : 'h-8 w-8 text-base'}`}>
            {icon}
          </span>
        )}
      </div>
      <p className={`mt-2 truncate ${valueSize} font-semibold ${accents[accent]}`}>{value}</p>
      {sub && <p className="mt-1 truncate text-xs text-slate-400">{sub}</p>}
    </Wrapper>
  );
}
