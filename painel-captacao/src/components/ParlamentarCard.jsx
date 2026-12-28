import { Link } from 'react-router-dom';
import { initials, ETAPAS_CAPTACAO } from '../lib/data.js';
import { statusBadgeClass } from './CaptacaoForm.jsx';

const NOME_CASA = {
  senado: 'Senado Federal (DF)',
  camara: 'Câmara dos Deputados (DF)',
  alego: 'Assembleia Legislativa (GO)',
};

// Sigla curta pra caber no selo (a etapa inteira escrita fica grande demais num cartão
// pequeno) — mesma cor de ETAPAS_CAPTACAO/statusBadgeClass em todo o resto do site.
const SIGLA_ETAPA = {
  'Em articulação': 'articulação',
  'Confirmado verbalmente': 'confirmado',
  'Indicado pelo parlamentar': 'indicado',
  'Efetivamente captado': 'captado',
};

export default function ParlamentarCard({ p, esfera, porEtapa = {}, temArticulacaoAtiva = false }) {
  const etapasComCaptacao = ETAPAS_CAPTACAO.filter((e) => porEtapa[e.valor] > 0);
  return (
    <Link
      to={`/${esfera}/parlamentares/${p.casa}/${p.id}`}
      className="group flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-red-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-red-700"
    >
      {p.foto ? (
        <img src={p.foto} alt={p.nome} className="h-12 w-12 shrink-0 rounded-xl object-cover" loading="lazy" />
      ) : (
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-red-50 text-sm font-semibold text-red-600 dark:bg-red-500/10 dark:text-red-300">
          {initials(p.nome)}
        </div>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <p className="truncate text-sm font-semibold text-slate-900 group-hover:text-red-600 dark:text-white dark:group-hover:text-red-400">
            {p.nome}
          </p>
          {temArticulacaoAtiva && (
            <span
              title="Já existe articulação em andamento com este parlamentar (algum quartel)"
              className="h-2 w-2 shrink-0 rounded-full bg-sky-500"
            />
          )}
        </div>
        <p className="truncate text-xs text-slate-400">
          {p.cargo} · {p.partido || '—'} · {NOME_CASA[p.casa] || p.casa}
        </p>
        {etapasComCaptacao.length > 0 && (
          <div className="mt-1 flex flex-wrap gap-1">
            {etapasComCaptacao.map((e) => (
              <span key={e.valor} className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide ${statusBadgeClass(e.valor)}`}>
                {SIGLA_ETAPA[e.valor]} · {porEtapa[e.valor]}
              </span>
            ))}
          </div>
        )}
      </div>
    </Link>
  );
}
