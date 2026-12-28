import { useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { LuBanknote, LuHandshake, LuFlag, LuTrophy, LuTriangleAlert } from 'react-icons/lu';
import { useDestinacoesLoa, useCaptacoes, useParlamentaresGO, filtrarParlamentaresPorEsfera, unificarDestinacoes, ETAPAS_CAPTACAO } from '../lib/data.js';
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

export default function DestinacoesLoa() {
  const { esfera } = useParams();
  const { tipo } = useAuthContext();
  const { loading, destinacoes, updateDestinacaoLoa } = useDestinacoesLoa();
  const { loading: loadingCaptacoes, captacoes } = useCaptacoes();
  const { parlamentares } = useParlamentaresGO();
  const [searchParams] = useSearchParams();

  const [anoSelecionado, setAnoSelecionado] = useState(searchParams.get('ano') || 'todos');
  const [busca, setBusca] = useState('');
  // 'todos' | '' (a classificar) | um dos valores de ETAPAS_CAPTACAO
  const [etapaFiltro, setEtapaFiltro] = useState(searchParams.get('etapa') ?? 'todos');

  const parlamentaresDaEsfera = useMemo(() => filtrarParlamentaresPorEsfera(parlamentares, esfera), [parlamentares, esfera]);
  const chavesDaEsfera = useMemo(() => new Set(parlamentaresDaEsfera.map((p) => `${p.casa}:${p.id}`)), [parlamentaresDaEsfera]);
  const nomePorChave = useMemo(() => new Map(parlamentaresDaEsfera.map((p) => [`${p.casa}:${p.id}`, p])), [parlamentaresDaEsfera]);

  const itens = useMemo(() => unificarDestinacoes(captacoes, destinacoes), [captacoes, destinacoes]);
  const itensDaEsfera = useMemo(() => itens.filter((it) => chavesDaEsfera.has(it.parlamentarKey)), [itens, chavesDaEsfera]);

  const anosDisponiveis = useMemo(() => [...new Set(itensDaEsfera.map((it) => it.anoLoa))].sort((a, b) => b - a), [itensDaEsfera]);

  // Filtro de ano/busca — alimenta tanto os totais quanto a lista (antes do filtro de etapa,
  // que só recorta a lista exibida sem mexer nos totais, pra dar pra comparar etapa com etapa).
  const baseFiltradas = useMemo(() => {
    const term = busca.trim().toLowerCase();
    return itensDaEsfera
      .filter((it) => anoSelecionado === 'todos' || String(it.anoLoa) === anoSelecionado)
      .filter((it) => {
        if (!term) return true;
        const p = nomePorChave.get(it.parlamentarKey);
        return (p?.nome || '').toLowerCase().includes(term) || (it.objeto || '').toLowerCase().includes(term) || (it.municipio || '').toLowerCase().includes(term);
      })
      .sort((a, b) => (b.valor || 0) - (a.valor || 0));
  }, [itensDaEsfera, anoSelecionado, busca, nomePorChave]);

  const semArquivadas = useMemo(() => baseFiltradas.filter((it) => !it.arquivado), [baseFiltradas]);
  const totalSolicitado = semArquivadas.reduce((s, it) => s + (it.valor || 0), 0);
  const totaisPorEstagio = useMemo(() => {
    const m = Object.fromEntries(ETAPAS_CAPTACAO.map((e) => [e.valor, 0]));
    let aClassificar = 0;
    semArquivadas.forEach((it) => {
      if (it.estagio && m[it.estagio] !== undefined) m[it.estagio] += it.valor || 0;
      else aClassificar += it.valor || 0;
    });
    return { ...m, 'Indicado pelo parlamentar': m['Indicado pelo parlamentar'] + m['Efetivamente captado'], aClassificar };
  }, [semArquivadas]);

  const filtradas = useMemo(() => {
    if (etapaFiltro === 'todos') return baseFiltradas;
    if (etapaFiltro === 'a-classificar') return baseFiltradas.filter((it) => !it.arquivado && !it.estagio);
    if (etapaFiltro === 'Indicado pelo parlamentar') return baseFiltradas.filter((it) => it.estagio === 'Indicado pelo parlamentar' || it.estagio === 'Efetivamente captado');
    return baseFiltradas.filter((it) => it.estagio === etapaFiltro);
  }, [baseFiltradas, etapaFiltro]);

  if (tipo !== 'assessoria') {
    return (
      <div className="mx-auto max-w-2xl px-4 py-10 text-center">
        <h1 className="mt-3 text-lg font-semibold text-slate-900 dark:text-white">Área restrita à assessoria parlamentar</h1>
        <p className="mt-2 text-sm text-slate-400">Destinações de emenda (LOA) são administradas só pela assessoria parlamentar.</p>
      </div>
    );
  }

  if (loading || loadingCaptacoes) return null;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 pb-24 sm:px-6 lg:px-10 lg:pb-8">
      <ScrollReveal>
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Destinações de emenda (LOA)</h1>
        <p className="mt-1 text-sm text-slate-400">
          Panorama geral de UR/ABTF/ABTS/obras por parlamentar e ano orçamentário. "Em articulação" e "Confirmado verbalmente" ainda não são oficiais; "Indicado pelo parlamentar" já foi oficializado (inclui o "Efetivamente captado", que já virou compra/obra/contrato).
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

      <ScrollReveal delay={0.05}>
        <StatCard onClick={() => setEtapaFiltro('todos')} active={etapaFiltro === 'todos'} dense valueSize="text-3xl" label="Total solicitado" value={fmtRCompact(totalSolicitado)} icon={<LuBanknote />} accent="red" />
      </ScrollReveal>
      <ScrollReveal delay={0.06} className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard onClick={() => setEtapaFiltro('Em articulação')} active={etapaFiltro === 'Em articulação'} dense valueSize="text-2xl" label="Em articulação" value={fmtRCompact(totaisPorEstagio['Em articulação'])} icon={<LuHandshake />} accent="indigo" />
        <StatCard onClick={() => setEtapaFiltro('Confirmado verbalmente')} active={etapaFiltro === 'Confirmado verbalmente'} dense valueSize="text-2xl" label="Confirmado verbalmente" value={fmtRCompact(totaisPorEstagio['Confirmado verbalmente'])} icon={<LuFlag />} accent="amber" />
        <StatCard onClick={() => setEtapaFiltro('Indicado pelo parlamentar')} active={etapaFiltro === 'Indicado pelo parlamentar'} dense valueSize="text-2xl" label="Indicado pelo parlamentar" value={fmtRCompact(totaisPorEstagio['Indicado pelo parlamentar'])} icon={<LuTrophy />} accent="emerald" />
        <StatCard onClick={() => setEtapaFiltro('Efetivamente captado')} active={etapaFiltro === 'Efetivamente captado'} dense valueSize="text-2xl" label="Efetivamente captado" value={fmtRCompact(totaisPorEstagio['Efetivamente captado'])} sub="já incluído no indicado" icon={<LuTrophy />} accent="emerald" />
        {totaisPorEstagio.aClassificar > 0 && (
          <StatCard onClick={() => setEtapaFiltro('a-classificar')} active={etapaFiltro === 'a-classificar'} dense valueSize="text-2xl" label="A classificar" value={fmtRCompact(totaisPorEstagio.aClassificar)} icon={<LuTriangleAlert />} accent="rose" />
        )}
      </ScrollReveal>

      {etapaFiltro !== 'todos' && (
        <p className="mt-2 text-xs text-slate-400">
          Mostrando só "{etapaFiltro === 'a-classificar' ? 'A classificar' : etapaFiltro}". <button type="button" onClick={() => setEtapaFiltro('todos')} className="font-medium text-red-600 hover:underline">Limpar filtro</button>
        </p>
      )}

      <ScrollReveal delay={0.1} className="mt-6 flex flex-col gap-2">
        {filtradas.length ? (
          filtradas.map((it) => (
            <DestinacaoLoaCard
              key={`${it.tipo}-${it.id}`}
              destinacao={{ objeto: it.objeto, municipio: it.municipio, valor: it.valor, ano_loa: it.anoLoa, contingenciado: it.contingenciado, observacoes: it.observacoes, estagio: it.arquivado ? 'Arquivado' : it.estagio }}
              esfera={esfera}
              parlamentar={nomePorChave.get(it.parlamentarKey)}
              linkId={it.linkId}
              onMudarEstagio={it.tipo === 'loa' ? (estagio) => updateDestinacaoLoa(it.id, { estagio }) : undefined}
            />
          ))
        ) : (
          <EmptyState title="Nenhuma destinação encontrada" description="Ajuste o ano ou a busca pra ver os resultados." />
        )}
      </ScrollReveal>
    </div>
  );
}
