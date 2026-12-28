import { useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { useParlamentaresGO, useCaptacoes, useQuarteis, useResultadosEleitorais, useArticulacoesAtivas, filtrarParlamentaresPorEsfera, ETAPA_ARQUIVADO, normalizarBusca } from '../lib/data.js';
import { useFiltrosComOrigem, useRolagemPersistente } from '../lib/persistencia.js';
import ParlamentarCard from '../components/ParlamentarCard.jsx';
import EmptyState from '../components/EmptyState.jsx';
import ScrollReveal from '../components/ScrollReveal.jsx';

const CASAS_POR_ESFERA = {
  federal: [
    { value: 'camara', label: 'Câmara dos Deputados' },
    { value: 'senado', label: 'Senado Federal' },
  ],
  estadual: [{ value: 'alego', label: 'Assembleia Legislativa (ALEGO)' }],
};

export default function Parlamentares() {
  const { esfera } = useParams();
  const { loading, parlamentares: todosParlamentares } = useParlamentaresGO();
  const { captacoes } = useCaptacoes();
  const { quarteis } = useQuarteis();
  const { resultados: resultadosEleitorais } = useResultadosEleitorais();
  const articulacoesAtivas = useArticulacoesAtivas();
  // Filtros respeitam a origem da navegação (ver "quebrou" #2 do pedido): voltando de uma
  // ficha mantém; pelo menu zera tudo.
  const valorInicialFiltros = useMemo(() => ({ q: '', casa: '', partido: '', quartelId: '', municipio: '' }), []);
  const [filtros, setFiltros] = useFiltrosComOrigem(`filtros:parlamentares:${esfera}`, valorInicialFiltros);
  const { q, casa, partido, quartelId, municipio } = filtros;
  function setQ(v) { setFiltros((f) => ({ ...f, q: v })); }
  function setCasa(v) { setFiltros((f) => ({ ...f, casa: v })); }
  function setPartido(v) { setFiltros((f) => ({ ...f, partido: v })); }
  function setQuartelId(v) { setFiltros((f) => ({ ...f, quartelId: v })); }
  function setMunicipio(v) { setFiltros((f) => ({ ...f, municipio: v })); }
  function limparFiltros() { setFiltros(valorInicialFiltros); }
  const filtroAtivo = !!q || !!casa || !!partido || !!quartelId || !!municipio;

  useRolagemPersistente(`scroll:parlamentares:${esfera}`, !loading);

  const parlamentares = useMemo(() => filtrarParlamentaresPorEsfera(todosParlamentares, esfera), [todosParlamentares, esfera]);
  const casasDisponiveis = CASAS_POR_ESFERA[esfera] || [];

  const partidos = useMemo(() => [...new Set(parlamentares.map((p) => p.partido).filter(Boolean))].sort(), [parlamentares]);

  // Municípios onde algum parlamentar aparece no top 10 de votos (ver
  // scripts/gerar-municipios-votos-go-2022.js) — usado pro filtro "votou naquele
  // município" abaixo.
  const municipios = useMemo(() => {
    const set = new Set();
    for (const r of Object.values(resultadosEleitorais)) {
      r.topMunicipios?.forEach((m) => set.add(m.municipio));
    }
    return [...set].sort();
  }, [resultadosEleitorais]);

  // Por parlamentar: quantas captações em cada etapa ele tem, e com quais quartéis — usado pro
  // selo de etapas e pro filtro por quartel abaixo. Chave é "casa:id" (parlamentarKey) — nunca
  // só o nome, porque duas fichas podem ter o mesmo nome (ex: Gustavo Gayer, deputado e
  // senador) e não podem dividir a mesma contagem.
  const chaveParlamentar = (p) => `${p.casa}:${p.id}`;
  const infoPorParlamentar = useMemo(() => {
    const mapa = new Map();
    for (const c of captacoes) {
      const chave = c.parlamentarKey || `nome:${c.parlamentarNome}`;
      const info = mapa.get(chave) || { total: 0, porEtapa: {}, quarteis: new Set() };
      info.total += 1;
      if (c.status !== ETAPA_ARQUIVADO) info.porEtapa[c.status] = (info.porEtapa[c.status] || 0) + 1;
      info.quarteis.add(c.quartelId);
      mapa.set(chave, info);
    }
    return mapa;
  }, [captacoes]);

  const filtrados = useMemo(() => {
    const term = normalizarBusca(q);
    return parlamentares
      .filter((p) => !term || normalizarBusca(p.nome).includes(term))
      .filter((p) => !casa || p.casa === casa)
      .filter((p) => !partido || p.partido === partido)
      .filter((p) => !quartelId || infoPorParlamentar.get(chaveParlamentar(p))?.quarteis.has(quartelId) || infoPorParlamentar.get(`nome:${p.nome}`)?.quarteis.has(quartelId))
      .filter((p) => !municipio || resultadosEleitorais[`${p.casa}:${p.id}`]?.topMunicipios?.some((m) => m.municipio === municipio))
      .sort((a, b) => (a.nome || '').localeCompare(b.nome || ''));
  }, [parlamentares, q, casa, partido, quartelId, municipio, infoPorParlamentar, resultadosEleitorais]);

  const selectClass =
    'shrink-0 max-w-[145px] truncate rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-700 outline-none transition focus:border-red-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200';

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 pb-24 sm:px-6 lg:px-10 lg:pb-8">
      <ScrollReveal>
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Parlamentares {esfera === 'estadual' ? 'estaduais' : 'federais'} de Goiás</h1>
        <p className="mt-1 text-sm text-slate-400">
          {parlamentares.length
            ? `${filtrados.length} de ${parlamentares.length} parlamentares`
            : esfera === 'estadual'
              ? 'Assembleia Legislativa de Goiás (ALEGO)'
              : 'Câmara dos Deputados e Senado Federal'}
        </p>
      </ScrollReveal>

      <ScrollReveal delay={0.05} className="mt-5 flex flex-wrap items-center gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Buscar por nome..."
          className={`${selectClass} max-w-[160px]`}
        />
        {casasDisponiveis.length > 1 && (
          <select value={casa} onChange={(e) => setCasa(e.target.value)} className={selectClass}>
            <option value="">Casa Legislativa</option>
            {casasDisponiveis.map((c) => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
          </select>
        )}
        <select value={partido} onChange={(e) => setPartido(e.target.value)} className={selectClass}>
          <option value="">Partidos</option>
          {partidos.map((p) => (
            <option key={p} value={p}>{p}</option>
          ))}
        </select>
        <select value={quartelId} onChange={(e) => setQuartelId(e.target.value)} className={selectClass}>
          <option value="">Quartéis</option>
          {quarteis.map((q2) => (
            <option key={q2.id} value={q2.id}>{q2.nome}</option>
          ))}
        </select>
        <select value={municipio} onChange={(e) => setMunicipio(e.target.value)} className={selectClass} title="Filtra pelos parlamentares mais votados naquele município (top 10 da eleição de 2022)">
          <option value="">Municípios</option>
          {municipios.map((m) => (
            <option key={m} value={m}>{m}</option>
          ))}
        </select>
        {filtroAtivo && (
          <button type="button" onClick={limparFiltros} className="shrink-0 rounded-full border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-500 hover:border-red-300 hover:text-red-600 dark:border-slate-700 dark:text-slate-400">Limpar filtros</button>
        )}
      </ScrollReveal>

      <ScrollReveal delay={0.08} className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {filtrados.map((p) => {
          // Junta a contagem "pela chave certa" (captações federais importadas) com a antiga
          // "só pelo nome" (captação de quartel sem vínculo próprio) — nunca mistura duas
          // fichas de nomes iguais (ex: Gustavo Gayer deputado x senador).
          const porEtapaChave = infoPorParlamentar.get(chaveParlamentar(p))?.porEtapa || {};
          const porEtapaNome = infoPorParlamentar.get(`nome:${p.nome}`)?.porEtapa || {};
          const porEtapa = { ...porEtapaNome };
          for (const [k, v] of Object.entries(porEtapaChave)) porEtapa[k] = (porEtapa[k] || 0) + v;
          return (
            <ParlamentarCard key={`${p.casa}-${p.id}`} p={p} esfera={esfera} porEtapa={porEtapa} temArticulacaoAtiva={articulacoesAtivas.has(p.nome)} />
          );
        })}
      </ScrollReveal>

      {!loading && !todosParlamentares.length && (
        <div className="mt-8">
          <EmptyState
            title="Nenhum dado carregado ainda"
            description="Rode painel-captacao/scripts/gerar-parlamentares-go.js depois de atualizar os dados do painel-nacional."
            command="npm run sync:parlamentares-go"
          />
        </div>
      )}
      {!loading && parlamentares.length > 0 && !filtrados.length && (
        <div className="mt-8">
          <EmptyState title="Nenhum parlamentar encontrado" description="Tente ajustar a busca ou os filtros." />
        </div>
      )}
    </div>
  );
}
