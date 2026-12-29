import { Link } from 'react-router-dom';

export default function StatCard({ label, value, sub, accent = 'indigo', icon, valueSize = 'text-3xl', dense = false, to, onClick, active = false }) {
  const accents = {
    slate: 'text-slate-600 dark:text-slate-300',
    purple: 'text-purple-600 dark:text-purple-400',
    emerald: 'text-emerald-600 dark:text-emerald-400',
    orange: 'text-orange-600 dark:text-orange-400',
    red: 'text-red-600 dark:text-red-400',
    // Mantidos pra quem ainda usa (fora da régua de etapas) — ver item 23.
    indigo: 'text-indigo-600 dark:text-indigo-400',
    amber: 'text-amber-600 dark:text-amber-400',
    rose: 'text-rose-600 dark:text-rose-400',
  };
  const badgeAccents = {
    slate: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
    purple: 'bg-purple-50 text-purple-600 dark:bg-purple-500/10 dark:text-purple-400',
    emerald: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400',
    orange: 'bg-orange-50 text-orange-600 dark:bg-orange-500/10 dark:text-orange-400',
    red: 'bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400',
    indigo: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400',
    amber: 'bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400',
    rose: 'bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400',
  };
  const Wrapper = to ? Link : onClick ? 'button' : 'div';
  const wrapperProps = to ? { to } : onClick ? { type: 'button', onClick } : {};
  const interativo = to || onClick;
  const corBorda = active
    ? 'border-red-400 bg-red-50/40 ring-1 ring-red-400 dark:border-red-700 dark:bg-red-500/5'
    : interativo
      ? 'border-slate-200 bg-white hover:border-red-300 dark:border-slate-800 dark:hover:border-red-900'
      : 'border-slate-200 bg-white dark:border-slate-800';
  return (
    <Wrapper
      {...wrapperProps}
      className={`min-w-0 rounded-2xl border shadow-sm dark:bg-slate-900 ${dense ? 'p-4' : 'p-6'} ${interativo ? 'block w-full text-left transition hover:shadow-md' : ''} ${corBorda}`}
    >
      <div className="flex items-start justify-between gap-2">
        <p className={`font-medium uppercase leading-snug tracking-wide text-slate-400 ${dense ? 'text-[11px]' : 'text-xs'}`}>{label}</p>
        {icon && (
          <span className={`flex shrink-0 items-center justify-center rounded-xl ${badgeAccents[accent]} ${dense ? 'h-7 w-7 text-sm' : 'h-8 w-8 text-base'}`}>
            {icon}
          </span>
        )}
      </div>
      <p className={`mt-2 break-words ${valueSize} font-semibold ${accents[accent]}`}>{value}</p>
      {sub && <p className="mt-1 break-words text-xs text-slate-400">{sub}</p>}
    </Wrapper>
  );
}
