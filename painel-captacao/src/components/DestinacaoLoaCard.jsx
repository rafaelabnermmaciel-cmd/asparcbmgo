import { Link } from 'react-router-dom';
import { fmtR } from './CaptacaoForm.jsx';

// Cartão de uma destinação de emenda (LOA) — usado no perfil do parlamentar (sem nome, já que
// a página inteira já é dele) e na página de panorama geral (com nome + link pro perfil).
export default function DestinacaoLoaCard({ destinacao: d, esfera, parlamentar }) {
  const processoSei = d.processo_sei && !/^não tem/i.test(d.processo_sei) ? d.processo_sei : null;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          {parlamentar && (
            <Link to={`/${esfera}/parlamentares/${parlamentar.casa}/${parlamentar.id}`} className="text-sm font-semibold text-slate-900 hover:text-red-600 dark:text-white">
              {parlamentar.nome}
            </Link>
          )}
          <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
            {d.objeto || 'Sem objeto definido'} {d.municipio && <span className="font-normal text-slate-400">· {d.municipio}</span>}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {d.valor ? fmtR(d.valor) : 'Sem valor definido'} <span className="text-slate-300">· LOA {d.ano_loa}</span>
          </p>
        </div>
        <div className="max-w-[55%] shrink-0 text-right">
          {d.contingenciado && <span className="mb-1 inline-block rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-700 dark:bg-amber-500/10 dark:text-amber-400">Contingenciado</span>}
          {d.observacoes ? (
            <p className="text-xs italic text-slate-500">"{d.observacoes}"</p>
          ) : (
            d.etapa && <span className="inline-block rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">{d.etapa}</span>
          )}
        </div>
      </div>

      {(d.acao || processoSei || (d.observacoes && d.etapa)) && (
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
          {d.observacoes && d.etapa && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">{d.etapa}</span>}
          {d.acao && <span>{d.acao}</span>}
          {processoSei && <span>SEI {processoSei}</span>}
        </div>
      )}
    </div>
  );
}
