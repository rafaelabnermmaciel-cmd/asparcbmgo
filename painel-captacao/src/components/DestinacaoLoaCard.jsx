import { Link } from 'react-router-dom';
import { LuArrowUpRight } from 'react-icons/lu';
import { fmtR } from './CaptacaoForm.jsx';

// Cartão de uma destinação de emenda (LOA) — usado no perfil do parlamentar (sem nome, já que
// a página inteira já é dele) e na página de panorama geral (com nome + link pro perfil).
// Visual propositalmente simples: parlamentar, objeto, valor e um comentário só — etapa/ação/
// processo SEI continuam no banco (pros totais articulado/destinado/em execução, ver
// Dashboard.jsx e DestinacoesLoa.jsx), mas não viram selos/rótulos separados aqui, que deixava
// o cartão poluído.
export default function DestinacaoLoaCard({ destinacao: d, esfera, parlamentar }) {
  const [casa, id] = (parlamentar ? `${parlamentar.casa}:${parlamentar.id}` : d.parlamentar_key || '').split(':');
  // "?destinacao=<id da captação>" avisa a ficha do parlamentar pra já abrir sozinha a linha do
  // tempo desta destinação — só existe quando a destinação veio de uma captação importada.
  const linkFicha = casa && id ? `/${esfera}/parlamentares/${casa}/${id}${d.captacao_id ? `?destinacao=${d.captacao_id}` : ''}` : null;
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          {parlamentar && (
            <Link to={linkFicha} className="text-sm font-semibold text-slate-900 hover:text-red-600 dark:text-white">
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
        {d.contingenciado && <span className="shrink-0 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-700 dark:bg-amber-500/10 dark:text-amber-400">Contingenciado</span>}
      </div>
      {d.observacoes && <p className="mt-2 text-xs text-slate-500">{d.observacoes}</p>}
      {!parlamentar && linkFicha && d.captacao_id && (
        <Link to={linkFicha} className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:underline">
          Ver linha do tempo <LuArrowUpRight className="h-3 w-3" />
        </Link>
      )}
    </div>
  );
}
