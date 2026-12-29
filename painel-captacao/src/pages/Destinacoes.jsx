import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { LuHandshake, LuFlag, LuTrophy, LuTriangleAlert, LuRotateCw } from 'react-icons/lu';
import {
  useCaptacoes, useQuarteis, useMilitares, useStakeholders, useAssessores, useParlamentaresGO, useEventos, useEntregas, useAgenda,
  filtrarCaptacoesPorEsfera, filtrarParlamentaresPorEsfera, anosLoaDisponiveis, totaisPorEtapaCaptacoes, normalizarBusca,
} from '../lib/data.js';
import { useAuthContext } from '../lib/auth.js';
import { useFiltrosComOrigem, useRolagemPersistente } from '../lib/persistencia.js';
import { fmtRCompact, fmtRCompact2, inputClassAuto, btnGhost } from '../components/CaptacaoForm.jsx';
import ScrollReveal from '../components/ScrollReveal.jsx';
import EmptyState from '../components/EmptyState.jsx';
import StatCard from '../components/StatCard.jsx';
import CaptacaoCard from '../components/CaptacaoCard.jsx';
import InfoDica from '../components/InfoDica.jsx';

// Ordem padrão (etapa "mais pronta" primeiro, depois valor do maior pro menor — ver item 14
// do pedido); qualquer status fora dessa lista (ex: Arquivado) vai pro final.
const ORDEM_ETAPA_PADRAO = ['Efetivamente captado', 'Indicado pelo parlamentar', 'Confirmado verbalmente', 'Em articulação'];
function prioridadeEtapa(status) {
  const i = ORDEM_ETAPA_PADRAO.indexOf(status);
  return i === -1 ? ORDEM_ETAPA_PADRAO.length : i;
}

// Única tela de destinações/emendas — mostra direto as captações (nenhuma leitura de
// destinacoes_loa, ver item 1 do pedido), de todos os anos, incluindo as ministeriais.
export default function Destinacoes() {
  const { esfera } = useParams();
  const { tipo, quartelId } = useAuthContext();
  const { loading, erro, captacoes: todasCaptacoes, updateCaptacao, removeCaptacao, tentarDeNovo } = useCaptacoes();
  const { eventos, addEvento: addEventoGlobal, updateEvento, removeEvento } = useEventos();
  const { loading: loadingQuarteis, quarteis } = useQuarteis();
  const { militares } = useMilitares();
  const { stakeholders, addStakeholder } = useStakeholders();
  const { assessores } = useAssessores();
  const { entregas } = useEntregas();
  const { agenda } = useAgenda();
  const agendaDaEsfera = useMemo(() => (tipo === 'assessoria' ? agenda.filter((a) => a.esfera === esfera) : []), [agenda, esfera, tipo]);
  const { loading: loadingParlamentares, parlamentares: todosParlamentares } = useParlamentaresGO();

  const parlamentares = useMemo(() => filtrarParlamentaresPorEsfera(todosParlamentares, esfera), [todosParlamentares, esfera]);
  const nomePorKey = useMemo(() => new Map(parlamentares.map((p) => [`${p.casa}:${p.id}`, p])), [parlamentares]);

  // Filtros respeitam a origem da navegação (ver "quebrou" #2 do pedido): voltando de uma
  // ficha/destinação mantém; pelo menu zera tudo; por um link com filtro (ex: "Ver destinação"
  // do Dashboard) aplica só o que veio no link.
  const valorInicialFiltros = useMemo(() => ({
    ano: 'todos', busca: '', origem: 'todas', etapa: 'todos', ordenacao: 'valor',
  }), []);
  const [filtros, setFiltros] = useFiltrosComOrigem(`filtros:destinacoes:${esfera}`, valorInicialFiltros, {
    ano: 'ano', busca: 'busca', origem: 'origem', etapa: 'etapa',
  });
  const { ano: anoSelecionado, busca, origem: origemFiltro, etapa: etapaFiltro, ordenacao } = filtros;
  function setAnoSelecionado(v) { setFiltros((f) => ({ ...f, ano: v })); }
  function setBusca(v) { setFiltros((f) => ({ ...f, busca: v })); }
  function setOrigemFiltro(v) { setFiltros((f) => ({ ...f, origem: v })); }
  function setEtapaFiltro(v) { setFiltros((f) => ({ ...f, etapa: v })); }
  function setOrdenacao(v) { setFiltros((f) => ({ ...f, ordenacao: v })); }
  function limparFiltros() { setFiltros(valorInicialFiltros); }
  const filtroAtivo = anoSelecionado !== 'todos' || !!busca || origemFiltro !== 'todas' || etapaFiltro !== 'todos' || ordenacao !== 'valor';
  const [mostrarQtd, setMostrarQtd] = useState(20);

  useRolagemPersistente(`scroll:destinacoes:${esfera}`, !loading && !loadingQuarteis && !loadingParlamentares);

  // Captações da esfera: todas as que vieram de filtrarCaptacoesPorEsfera (inclui ex-deputado/
  // ex-senador sem ficha e, pra federal, as ministeriais — ver item 4 e 7 do pedido).
  const itensDaEsfera = useMemo(
    () => filtrarCaptacoesPorEsfera(todasCaptacoes, todosParlamentares, esfera),
    [todasCaptacoes, todosParlamentares, esfera]
  );

  const anosDisponiveis = useMemo(() => anosLoaDisponiveis(itensDaEsfera), [itensDaEsfera]);

  const baseFiltradas = useMemo(() => {
    const term = normalizarBusca(busca);
    return itensDaEsfera
      .filter((c) => anoSelecionado === 'todos' || String(c.anoLoa) === anoSelecionado)
      .filter((c) => origemFiltro === 'todas' || c.origem === origemFiltro)
      .filter((c) => {
        if (!term) return true;
        return normalizarBusca([c.parlamentarNome, c.orgao, c.objeto, c.municipio, c.quartelNome, c.processoSei, c.contrato].filter(Boolean).join(' ')).includes(term);
      })
      .sort((a, b) => {
        if (ordenacao === 'recente') return (b.criadoEm || '').localeCompare(a.criadoEm || '');
        if (ordenacao === 'parlamentar') return (a.parlamentarNome || a.orgao || '').localeCompare(b.parlamentarNome || b.orgao || '');
        const prioridade = prioridadeEtapa(a.status) - prioridadeEtapa(b.status);
        return prioridade !== 0 ? prioridade : (b.valorPrevisto || 0) - (a.valorPrevisto || 0);
      });
  }, [itensDaEsfera, anoSelecionado, origemFiltro, busca, ordenacao]);

  // Soma tudo que está na lista (respeita o filtro de origem escolhido acima) — ministerial
  // entra na soma de "Total solicitado" e "Efetivamente captado" (ver item 5 do pedido), mas
  // sai da soma de "Indicado pelo parlamentar" — esse cartão é só da captação parlamentar.
  const totais = useMemo(() => totaisPorEtapaCaptacoes(baseFiltradas), [baseFiltradas]);
  const totaisParlamentar = useMemo(() => totaisPorEtapaCaptacoes(baseFiltradas.filter((c) => c.origem !== 'Ministerial')), [baseFiltradas]);

  const filtradas = useMemo(() => {
    if (etapaFiltro === 'todos') return baseFiltradas;
    if (etapaFiltro === 'Indicado pelo parlamentar') return baseFiltradas.filter((c) => c.status === 'Indicado pelo parlamentar' || c.status === 'Efetivamente captado');
    return baseFiltradas.filter((c) => c.status === etapaFiltro);
  }, [baseFiltradas, etapaFiltro]);

  // Volta pra mostrar só as 20 primeiras sempre que o filtro/ordenação muda, senão "Mostrar
  // mais" de uma busca anterior ficaria valendo pra lista nova (ver item 12 do pedido).
  useEffect(() => {
    setMostrarQtd(20);
  }, [anoSelecionado, busca, origemFiltro, etapaFiltro, ordenacao]);

  const visiveis = filtradas.slice(0, mostrarQtd);

  if (loading || loadingQuarteis || loadingParlamentares) return <div className="mx-auto max-w-6xl px-4 py-16 text-center text-sm text-slate-400">Carregando...</div>;
  if (erro) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <LuTriangleAlert className="mx-auto h-8 w-8 text-amber-500" />
        <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">{erro}</p>
        <button type="button" onClick={tentarDeNovo} className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 hover:border-red-300 hover:text-red-600 dark:border-slate-700 dark:text-slate-300">
          <LuRotateCw className="h-3.5 w-3.5" /> Tentar de novo
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 pb-24 sm:px-6 lg:px-10 lg:pb-8">
      <ScrollReveal>
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Destinações</h1>
        <p className="mt-1 flex items-center gap-1 text-sm text-slate-400">
          Todas as captações, de todos os anos, num só lugar.
          <InfoDica>
            "Em articulação" e "Confirmado verbalmente" ainda não são oficiais; "Indicado pelo parlamentar" já foi oficializado (inclui o "Efetivamente captado", que já virou compra/obra/contrato).
          </InfoDica>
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
        {esfera === 'federal' && (
          <select className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300" value={origemFiltro} onChange={(e) => setOrigemFiltro(e.target.value)}>
            <option value="todas">Parlamentar + Ministerial</option>
            <option value="Parlamentar">Só parlamentar</option>
            <option value="Ministerial">Só ministerial</option>
          </select>
        )}
        <input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar parlamentar, órgão, objeto ou município..."
          className="ml-auto min-w-[180px] flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 leading-5 text-sm text-slate-700 outline-none transition focus:border-red-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 sm:flex-none sm:max-w-xs"
        />
        <select className={inputClassAuto} value={ordenacao} onChange={(e) => setOrdenacao(e.target.value)}>
          <option value="valor">Ordenar: Maior valor</option>
          <option value="recente">Ordenar: Mais recente</option>
          <option value="parlamentar">Ordenar: Parlamentar</option>
        </select>
        {filtroAtivo && (
          <button type="button" onClick={limparFiltros} className="rounded-full border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-500 hover:border-red-300 hover:text-red-600 dark:border-slate-700 dark:text-slate-400">Limpar filtros</button>
        )}
      </ScrollReveal>

      <ScrollReveal delay={0.06} className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard onClick={() => setEtapaFiltro(etapaFiltro === 'Efetivamente captado' ? 'todos' : 'Efetivamente captado')} active={etapaFiltro === 'Efetivamente captado'} dense valueSize="text-3xl" label="Efetivamente captado" value={fmtRCompact2(totais.captado)} sub={origemFiltro === 'Parlamentar' ? 'já incluído no indicado' : 'parlamentar + ministério'} icon={<LuTrophy />} accent="emerald" />
        <StatCard onClick={() => setEtapaFiltro(etapaFiltro === 'Indicado pelo parlamentar' ? 'todos' : 'Indicado pelo parlamentar')} active={etapaFiltro === 'Indicado pelo parlamentar'} dense valueSize="text-2xl" label="Indicado pelo parlamentar" value={fmtRCompact(totaisParlamentar.indicado)} sub={totaisParlamentar.contingenciado > 0 ? `${fmtRCompact(totaisParlamentar.contingenciado)} contingenciado` : undefined} icon={<LuTrophy />} accent="purple" />
        <StatCard onClick={() => setEtapaFiltro(etapaFiltro === 'Confirmado verbalmente' ? 'todos' : 'Confirmado verbalmente')} active={etapaFiltro === 'Confirmado verbalmente'} dense valueSize="text-2xl" label="Confirmado verbalmente" value={fmtRCompact(totais.confirmadoVerbal)} icon={<LuFlag />} accent="orange" />
        <StatCard onClick={() => setEtapaFiltro(etapaFiltro === 'Em articulação' ? 'todos' : 'Em articulação')} active={etapaFiltro === 'Em articulação'} dense valueSize="text-2xl" label="Em articulação" value={fmtRCompact(totais.emArticulacao)} icon={<LuHandshake />} accent="slate" />
      </ScrollReveal>

      <ScrollReveal delay={0.08} className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
        <button type="button" onClick={() => setEtapaFiltro('todos')} className="font-medium hover:text-red-600 hover:underline dark:hover:text-red-400">
          Total solicitado: {fmtRCompact(totais.solicitado)} · ver todas as {filtradas.length}
        </button>
        {totais.arquivadoQtd > 0 && <span>· Arquivado: {totais.arquivadoQtd} ({fmtRCompact(totais.arquivadoValor)})</span>}
      </ScrollReveal>

      {etapaFiltro !== 'todos' && (
        <p className="mt-2 text-xs text-slate-400">
          Mostrando só "{etapaFiltro}". <button type="button" onClick={() => setEtapaFiltro('todos')} className="font-medium text-red-600 hover:underline">Limpar filtro</button>
        </p>
      )}

      <ScrollReveal delay={0.1} className="mt-6 flex flex-col gap-2">
        {filtradas.length ? (
          <>
            <p className="text-xs text-slate-400">Mostrando {visiveis.length} de {filtradas.length}</p>
            {visiveis.map((c) => {
              const p = c.origem === 'Ministerial' ? null : nomePorKey.get(c.parlamentarKey);
              const linkFichaTo = p ? `/${esfera}/parlamentares/${p.casa}/${p.id}?destinacao=cap-${c.id}` : undefined;
              return (
                <CaptacaoCard
                  key={c.id}
                  captacao={c}
                  eventos={eventos}
                  addEvento={addEventoGlobal}
                  updateEvento={updateEvento}
                  removeEvento={removeEvento}
                  updateCaptacao={updateCaptacao}
                  removeCaptacao={removeCaptacao}
                  quarteis={quarteis}
                  militares={militares}
                  parlamentares={parlamentares}
                  stakeholders={stakeholders}
                  captacoes={todasCaptacoes}
                  addStakeholder={tipo === 'assessoria' ? addStakeholder : undefined}
                  quartelFixoId={tipo === 'militar' ? quartelId : null}
                  linkFichaTo={linkFichaTo}
                  esfera={esfera}
                  entregas={entregas}
                  agenda={agendaDaEsfera}
                  assessores={assessores}
                />
              );
            })}
            {filtradas.length > visiveis.length && (
              <button type="button" onClick={() => setMostrarQtd((n) => n + 20)} className={`${btnGhost} min-h-[44px] self-center`}>
                Mostrar mais
              </button>
            )}
          </>
        ) : (
          <EmptyState title="Nenhuma destinação encontrada" description="Ajuste o ano, a origem ou a busca pra ver os resultados." />
        )}
      </ScrollReveal>
    </div>
  );
}
