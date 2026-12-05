import { useMemo, useState } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { LuBanknote, LuFlag, LuHandshake } from 'react-icons/lu';
import { useDestinacoesLoa, useParlamentaresGO, filtrarParlamentaresPorEsfera } from '../lib/data.js';
import { useAuthContext } from '../lib/auth.js';
import { fmtR } from '../components/CaptacaoForm.jsx';
import ScrollReveal from '../components/ScrollReveal.jsx';
import EmptyState from '../components/EmptyState.jsx';
import StatCard from '../components/StatCard.jsx';

function fmtRCompact(v) {
  if (!v) return 'R$0';
  if (v >= 1e6) return `R$${(v / 1e6).toFixed(1)}Mi`;
  if (v >= 1e3) return `R$${(v / 1e3).toFixed(0)}mil`;
  return fmtR(v);
}

const ETAPAS_CONFIRMADAS_LOA = ['Emenda confirmada', 'Publicado na LOA', 'Ofício de Confirmação Recebido', 'Em processo de compra/licitação', 'Objeto recebido'];

export default function DestinacoesLoa() {
  const { esfera } = useParams();
  const { tipo } = useAuthContext();
  const { loading, destinacoes } = useDestinacoesLoa();
  const { parlamentares } = useParlamentaresGO();
  const [searchParams] = useSearchParams();

  const [anoSelecionado, setAnoSelecionado] = useState(searchParams.get('ano') || 'todos');
  const [busca, setBusca] = useState('');

  const parlamentaresDaEsfera = useMemo(() => filtrarParlamentaresPorEsfera(parlamentares, esfera), [parlamentares, esfera]);
  const chavesDaEsfera = useMemo(() => new Set(parlamentaresDaEsfera.map((p) => `${p.casa}:${p.id}`)), [parlamentaresDaEsfera]);
  const nomePorChave = useMemo(() => new Map(parlamentaresDaEsfera.map((p) => [`${p.casa}:${p.id}`, p])), [parlamentaresDaEsfera]);

  const destinacoesDaEsfera = useMemo(() => destinacoes.filter((d) => chavesDaEsfera.has(d.parlamentar_key)), [destinacoes, chavesDaEsfera]);

  const anosDisponiveis = useMemo(() => [...new Set(destinacoesDaEsfera.map((d) => d.ano_loa))].sort((a, b) => b - a), [destinacoesDaEsfera]);

  const filtradas = useMemo(() => {
    const term = busca.trim().toLowerCase();
    return destinacoesDaEsfera
      .filter((d) => anoSelecionado === 'todos' || String(d.ano_loa) === anoSelecionado)
      .filter((d) => {
        if (!term) return true;
        const p = nomePorChave.get(d.parlamentar_key);
        return (p?.nome || '').toLowerCase().includes(term) || (d.objeto || '').toLowerCase().includes(term) || (d.municipio || '').toLowerCase().includes(term);
      })
      .sort((a, b) => (b.valor || 0) - (a.valor || 0));
  }, [destinacoesDaEsfera, anoSelecionado, busca, nomePorChave]);

  const totalPleiteado = filtradas.reduce((s, d) => s + (d.valor || 0), 0);
  const totalConfirmado = filtradas.filter((d) => ETAPAS_CONFIRMADAS_LOA.includes(d.etapa)).reduce((s, d) => s + (d.valor || 0), 0);

  if (tipo !== 'assessoria') {
    return (
      <div className="mx-auto max-w-2xl px-4 py-10 text-center">
        <h1 className="mt-3 text-lg font-semibold text-slate-900 dark:text-white">Área restrita à assessoria parlamentar</h1>
        <p className="mt-2 text-sm text-slate-400">Destinações de emenda (LOA) são administradas só pela assessoria parlamentar.</p>
      </div>
    );
  }

  if (loading) return null;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 pb-24 sm:px-6 lg:px-10 lg:pb-8">
      <ScrollReveal>
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Destinações de emenda (LOA)</h1>
        <p className="mt-1 text-sm text-slate-400">Panorama geral de UR/ABTF/ABTS/obras pleiteadas ou destinadas, por parlamentar e ano orçamentário.</p>
      </ScrollReveal>

      <ScrollReveal delay={0.03} className="mt-5 flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Ano</span>
        <button type="button" onClick={() => setAnoSelecionado('todos')} className={`rounded-full px-3 py-1 text-xs font-medium ${anoSelecionado === 'todos' ? 'bg-red-600 text-white' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>
          Todos
        </button>
        {anosDisponiveis.map((ano) => (
          <button key={ano} type="button" onClick={() => setAnoSelecionado(String(ano))} className={`rounded-full px-3 py-1 text-xs font-medium ${anoSelecionado === String(ano) ? 'bg-red-600 text-white' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>
            {ano}
          </button>
        ))}
        <input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar parlamentar, objeto ou município..."
          className="ml-auto min-w-[180px] flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700 outline-none transition focus:border-red-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 sm:flex-none sm:max-w-xs"
        />
      </ScrollReveal>

      <ScrollReveal delay={0.06} className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <StatCard dense valueSize="text-2xl" label="Total pleiteado" value={fmtRCompact(totalPleiteado)} icon={<LuBanknote />} accent="red" />
        <StatCard dense valueSize="text-2xl" label="Total confirmado" value={fmtRCompact(totalConfirmado)} icon={<LuFlag />} accent="emerald" />
        <StatCard dense valueSize="text-2xl" label="Destinações" value={filtradas.length} icon={<LuHandshake />} accent="indigo" />
      </ScrollReveal>

      <ScrollReveal delay={0.1} className="mt-6 flex flex-col gap-2">
        {filtradas.length ? (
          filtradas.map((d) => {
            const p = nomePorChave.get(d.parlamentar_key);
            return (
              <div key={d.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    {p ? (
                      <Link to={`/${esfera}/parlamentares/${p.casa}/${p.id}`} className="text-sm font-semibold text-slate-900 hover:text-red-600 dark:text-white">
                        {p.nome}
                      </Link>
                    ) : (
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">{d.parlamentar_key}</p>
                    )}
                    <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
                      {d.objeto || '—'} {d.municipio && <span className="text-slate-400">· {d.municipio}</span>}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">{d.valor ? `${fmtR(d.valor)} previsto` : 'sem valor definido'} <span className="text-slate-300">· LOA {d.ano_loa}</span></p>
                  </div>
                  <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">{d.etapa}</span>
                </div>
                <div className="mt-2 grid grid-cols-1 gap-2 text-xs text-slate-500 sm:grid-cols-2">
                  {d.acao && <p><span className="font-medium text-slate-400">Ação/responsável:</span> {d.acao}</p>}
                  {d.processo_sei && d.processo_sei !== 'Não tem' && <p><span className="font-medium text-slate-400">Processo SEI:</span> {d.processo_sei}</p>}
                </div>
                {d.observacoes && <p className="mt-2 text-xs text-slate-500">{d.observacoes}</p>}
              </div>
            );
          })
        ) : (
          <EmptyState title="Nenhuma destinação encontrada" description="Ajuste o ano ou a busca pra ver os resultados." />
        )}
      </ScrollReveal>
    </div>
  );
}
