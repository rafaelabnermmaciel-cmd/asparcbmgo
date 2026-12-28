import { useMemo } from 'react';
import { useParams } from 'react-router-dom';
import {
  useQuarteis, useMilitares, useCaptacoes, useEventos, useEntregas, useParlamentaresGO, useStakeholders, useAgenda,
  filtrarParlamentaresPorEsfera, filtrarCaptacoesPorEsfera, anosLoaDisponiveis, normalizarBusca,
} from '../lib/data.js';
import { useAuthContext } from '../lib/auth.js';
import { useFiltrosComOrigem, useRolagemPersistente } from '../lib/persistencia.js';
import ScrollReveal from '../components/ScrollReveal.jsx';
import EmptyState from '../components/EmptyState.jsx';
import { inputClassAuto } from '../components/CaptacaoForm.jsx';
import CaptacaoCard from '../components/CaptacaoCard.jsx';

// Aba própria pra registrar o dia a dia de cada captação já cadastrada — reuniões, visitas,
// atualizações — sem precisar passar pelo formulário de "Cadastrar primeiro contato". A etapa
// só muda manualmente, pelo botão "Mudar etapa" de cada cartão (mesmo cartão usado em todo o
// site, ver CaptacaoCard.jsx).
export default function Andamentos() {
  const { esfera } = useParams();
  const { tipo, quartelId } = useAuthContext();
  const { quarteis } = useQuarteis();
  const { militares } = useMilitares();
  const { loading, captacoes: todasCaptacoes, updateCaptacao, removeCaptacao } = useCaptacoes();
  const { eventos, addEvento, updateEvento, removeEvento } = useEventos();
  const { entregas } = useEntregas();
  const { agenda } = useAgenda();
  const agendaDaEsfera = useMemo(() => (tipo === 'assessoria' ? agenda.filter((a) => a.esfera === esfera) : []), [agenda, esfera, tipo]);
  const { loading: loadingParlamentares, parlamentares: todosParlamentares } = useParlamentaresGO();
  const parlamentares = useMemo(() => filtrarParlamentaresPorEsfera(todosParlamentares, esfera), [todosParlamentares, esfera]);
  const captacoes = useMemo(() => filtrarCaptacoesPorEsfera(todasCaptacoes, todosParlamentares, esfera), [todasCaptacoes, todosParlamentares, esfera]);
  const { stakeholders, addStakeholder } = useStakeholders();

  // Filtros respeitam a origem da navegação (ver "quebrou" #2 do pedido): voltando de uma
  // captação mantém; pelo menu zera tudo.
  const valorInicialFiltros = useMemo(() => ({ quartel: '', ano: 'todos', busca: '' }), []);
  const [filtros, setFiltros] = useFiltrosComOrigem(`filtros:andamentos:${esfera}`, valorInicialFiltros);
  const { quartel: filtroQuartel, ano: anoFiltro, busca } = filtros;
  function setFiltroQuartel(v) { setFiltros((f) => ({ ...f, quartel: v })); }
  function setAnoFiltro(v) { setFiltros((f) => ({ ...f, ano: v })); }
  function setBusca(v) { setFiltros((f) => ({ ...f, busca: v })); }
  function limparFiltros() { setFiltros(valorInicialFiltros); }
  const filtroAtivo = !!filtroQuartel || anoFiltro !== 'todos' || !!busca;

  useRolagemPersistente(`scroll:andamentos:${esfera}`, !loading && !loadingParlamentares);

  const anosDisponiveis = useMemo(() => anosLoaDisponiveis(captacoes), [captacoes]);

  const cadastrosFiltrados = useMemo(() => {
    const term = normalizarBusca(busca);
    return captacoes
      .filter((c) => !filtroQuartel || c.quartelId === filtroQuartel)
      .filter((c) => anoFiltro === 'todos' || String(c.anoLoa) === anoFiltro)
      .filter((c) => !term || normalizarBusca([c.parlamentarNome, c.orgao, c.municipio, c.quartelNome, c.objeto, c.processoSei].filter(Boolean).join(' ')).includes(term))
      .slice()
      .sort((a, b) => (b.criadoEm || '').localeCompare(a.criadoEm || ''));
  }, [captacoes, filtroQuartel, anoFiltro, busca]);

  if (loading || loadingParlamentares) return <div className="mx-auto max-w-6xl px-4 py-16 text-center text-sm text-slate-400">Carregando...</div>;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 pb-24 sm:px-6 lg:px-10 lg:pb-8">
      <ScrollReveal>
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Adicionar andamento</h1>
        <p className="mt-1 text-sm text-slate-400">
          Registre reuniões, visitas e atualizações de cada captação. A etapa só muda pelo botão "Mudar etapa" de cada cartão.
        </p>
      </ScrollReveal>

      <ScrollReveal delay={0.06} className="mt-5">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <p className="mr-auto text-sm font-semibold text-slate-900 dark:text-white">Captações cadastradas ({cadastrosFiltrados.length})</p>
          <select className={inputClassAuto} value={anoFiltro} onChange={(e) => setAnoFiltro(e.target.value)}>
            <option value="todos">Todos os anos</option>
            {anosDisponiveis.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
          <select className={`${inputClassAuto} min-w-0 max-w-full`} value={filtroQuartel} onChange={(e) => setFiltroQuartel(e.target.value)}>
            <option value="">Todos os quartéis</option>
            {quarteis.map((q) => <option key={q.id} value={q.id}>{q.nome}</option>)}
          </select>
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar parlamentar, município, quartel, objeto ou SEI..." className={`${inputClassAuto} min-w-0 max-w-xs flex-1`} />
          {filtroAtivo && (
            <button type="button" onClick={limparFiltros} className="rounded-full border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-500 hover:border-red-300 hover:text-red-600 dark:border-slate-700 dark:text-slate-400">Limpar filtros</button>
          )}
        </div>
        {cadastrosFiltrados.length ? (
          <div className="flex flex-col gap-2">
            {cadastrosFiltrados.map((c) => (
              <CaptacaoCard
                key={c.id}
                captacao={c}
                eventos={eventos}
                addEvento={addEvento}
                updateEvento={updateEvento}
                removeEvento={removeEvento}
                updateCaptacao={updateCaptacao}
                removeCaptacao={removeCaptacao}
                quarteis={quarteis}
                militares={militares}
                parlamentares={parlamentares}
                stakeholders={stakeholders}
                captacoes={todasCaptacoes}
                addStakeholder={addStakeholder}
                quartelFixoId={tipo === 'militar' ? quartelId : null}
                esfera={esfera}
                entregas={entregas}
                agenda={agendaDaEsfera}
              />
            ))}
          </div>
        ) : (
          <EmptyState title="Nenhuma captação cadastrada" description="Cadastre a primeira em Cadastrar primeiro contato." />
        )}
      </ScrollReveal>
    </div>
  );
}
