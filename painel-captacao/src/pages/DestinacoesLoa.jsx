import { useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { LuBanknote, LuFlag, LuTrophy, LuHandshake } from 'react-icons/lu';
import { useDestinacoesLoa, useParlamentaresGO, filtrarParlamentaresPorEsfera } from '../lib/data.js';
import { useAuthContext } from '../lib/auth.js';
import { fmtR } from '../components/CaptacaoForm.jsx';
import ScrollReveal from '../components/ScrollReveal.jsx';
import EmptyState from '../components/EmptyState.jsx';
import StatCard from '../components/StatCard.jsx';
import DestinacaoLoaCard from '../components/DestinacaoLoaCard.jsx';

function fmtRCompact(v) {
  if (!v) return 'R$0';
  if (v >= 1e6) return `R$${(v / 1e6).toFixed(1)}Mi`;
  if (v >= 1e3) return `R$${(v / 1e3).toFixed(0)}mil`;
  return fmtR(v);
}

// Mesmo funil de três estágios das captações (articulado → destinado → entregue), de forma
// cumulativa — ver comentário equivalente em Dashboard.jsx.
const ETAPAS_DESTINADO_OU_MAIS_LOA = ['Emenda confirmada', 'Publicado na LOA', 'Ofício de Confirmação Recebido', 'Confirmado, aguardando liberação', 'Em processo de compra/licitação', 'Objeto recebido'];
const ETAPAS_EM_EXECUCAO_LOA = ['Em processo de compra/licitação', 'Objeto recebido'];

export default function DestinacoesLoa() {
  const { esfera } = useParams();
  const { tipo } = useAuthContext();
  const { loading, destinacoes } = useDestinacoesLoa();
  const { parlamentares } = useParlamentaresGO();
  const [searchParams] = useSearchParams();

  const [anoSelecionado, setAnoSelecionado] = useState(searchParams.get('ano') || 'todos');
  const [busca, setBusca] = useState('');
  const [estagio, setEstagio] = useState('todos'); // 'todos' | 'destinado' | 'execucao'

  const parlamentaresDaEsfera = useMemo(() => filtrarParlamentaresPorEsfera(parlamentares, esfera), [parlamentares, esfera]);
  const chavesDaEsfera = useMemo(() => new Set(parlamentaresDaEsfera.map((p) => `${p.casa}:${p.id}`)), [parlamentaresDaEsfera]);
  const nomePorChave = useMemo(() => new Map(parlamentaresDaEsfera.map((p) => [`${p.casa}:${p.id}`, p])), [parlamentaresDaEsfera]);

  const destinacoesDaEsfera = useMemo(() => destinacoes.filter((d) => chavesDaEsfera.has(d.parlamentar_key)), [destinacoes, chavesDaEsfera]);

  const anosDisponiveis = useMemo(() => [...new Set(destinacoesDaEsfera.map((d) => d.ano_loa))].sort((a, b) => b - a), [destinacoesDaEsfera]);

  // Filtro de ano/busca — alimenta tanto os totais quanto a lista (antes do filtro de estágio,
  // que só recorta a lista exibida sem mexer nos totais, pra dar pra comparar estágio com
  // estágio).
  const baseFiltradas = useMemo(() => {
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

  const totalArticulado = baseFiltradas.reduce((s, d) => s + (d.valor || 0), 0);
  const totalDestinado = baseFiltradas.filter((d) => ETAPAS_DESTINADO_OU_MAIS_LOA.includes(d.etapa)).reduce((s, d) => s + (d.valor || 0), 0);
  // Emenda contingenciada conta como "em execução" mesmo com etapa ainda não refletindo isso —
  // ver comentário equivalente em Dashboard.jsx.
  const totalEmExecucao = baseFiltradas.filter((d) => ETAPAS_EM_EXECUCAO_LOA.includes(d.etapa) || d.contingenciado).reduce((s, d) => s + (d.valor || 0), 0);

  const filtradas = useMemo(() => {
    if (estagio === 'destinado') return baseFiltradas.filter((d) => ETAPAS_DESTINADO_OU_MAIS_LOA.includes(d.etapa));
    if (estagio === 'execucao') return baseFiltradas.filter((d) => ETAPAS_EM_EXECUCAO_LOA.includes(d.etapa) || d.contingenciado);
    return baseFiltradas;
  }, [baseFiltradas, estagio]);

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
        <p className="mt-1 text-sm text-slate-400">
          Panorama geral de UR/ABTF/ABTS/obras por parlamentar e ano orçamentário. "Solicitado" é tudo que foi pleiteado; "Indicado pelo parlamentar" é só o que ele já confirmou oficialmente; "Efetivamente captado" é a parte disso que já virou compra/obra/contrato em andamento.
        </p>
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

      <ScrollReveal delay={0.06} className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard onClick={() => setEstagio('todos')} active={estagio === 'todos'} dense valueSize="text-2xl" label="Total solicitado" value={fmtRCompact(totalArticulado)} icon={<LuBanknote />} accent="red" />
        <StatCard onClick={() => setEstagio('destinado')} active={estagio === 'destinado'} dense valueSize="text-2xl" label="Total indicado pelo parlamentar" value={fmtRCompact(totalDestinado)} icon={<LuFlag />} accent="amber" />
        <StatCard onClick={() => setEstagio('execucao')} active={estagio === 'execucao'} dense valueSize="text-2xl" label="Total efetivamente captado" value={fmtRCompact(totalEmExecucao)} icon={<LuTrophy />} accent="emerald" />
        <StatCard onClick={() => setEstagio('todos')} active={false} dense valueSize="text-2xl" label="Destinações" value={filtradas.length} icon={<LuHandshake />} accent="indigo" />
      </ScrollReveal>
      {estagio !== 'todos' && (
        <p className="mt-2 text-xs text-slate-400">
          Mostrando só {estagio === 'destinado' ? 'as indicadas pelo parlamentar (ou mais)' : 'as efetivamente captadas'}. <button type="button" onClick={() => setEstagio('todos')} className="font-medium text-red-600 hover:underline">Limpar filtro</button>
        </p>
      )}

      <ScrollReveal delay={0.1} className="mt-6 flex flex-col gap-2">
        {filtradas.length ? (
          filtradas.map((d) => (
            <DestinacaoLoaCard key={d.id} destinacao={d} esfera={esfera} parlamentar={nomePorChave.get(d.parlamentar_key)} />
          ))
        ) : (
          <EmptyState title="Nenhuma destinação encontrada" description="Ajuste o ano ou a busca pra ver os resultados." />
        )}
      </ScrollReveal>
    </div>
  );
}
