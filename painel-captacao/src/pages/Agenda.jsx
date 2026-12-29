import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import {
  LuLock, LuPlus, LuChevronLeft, LuChevronRight, LuRotateCw, LuX, LuSmartphone, LuCopy, LuTriangleAlert,
  LuSearch, LuFilter,
} from 'react-icons/lu';
import {
  useAgenda, useAgendaLink, useCaptacoes, useEntregas, useEventos, useParlamentaresGO,
  filtrarParlamentaresPorEsfera, filtrarCaptacoesPorEsfera, compromissosUnificados, ocorrenciasNoDia,
  separarProximosEAnteriores, nomesCompromisso, normalizarBusca, chaveDiaSP, dataLongaCapitalizada,
  TIPOS_AGENDA, rotuloTipoAgenda,
} from '../lib/data.js';
import { useAuthContext } from '../lib/auth.js';
import { inputClass, inputClassAuto, btnPrimary, btnGhost } from '../components/CaptacaoForm.jsx';
import { agendaVazia, ModalCompromisso } from '../components/AgendaForm.jsx';
import Modal from '../components/Modal.jsx';
import { mostrarToast } from '../components/Toast.jsx';
import CompromissoCard, { ChipCompromisso, corTipoAgenda } from '../components/CompromissoCard.jsx';
import ScrollReveal from '../components/ScrollReveal.jsx';
import EmptyState from '../components/EmptyState.jsx';
import { SUPABASE_URL } from '../lib/supabase-config.js';

const DIAS_SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

function chaveDiaLocal(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function dataDaChave(chave) {
  const [ano, mes, dia] = chave.split('-').map(Number);
  return new Date(ano, mes - 1, dia, 12);
}

function inicioDoMes(d) { return new Date(d.getFullYear(), d.getMonth(), 1, 12); }

// Nunca mostra a 6ª semana se o mês não precisar dela (ver item 7).
function gerarGradeMes(refMes) {
  const primeiro = inicioDoMes(refMes);
  const inicioGrade = new Date(primeiro);
  inicioGrade.setDate(primeiro.getDate() - primeiro.getDay());
  const dias = Array.from({ length: 42 }, (_, i) => {
    const d = new Date(inicioGrade);
    d.setDate(inicioGrade.getDate() + i);
    return d;
  });
  const precisaSextaSemana = dias.slice(35).some((d) => d.getMonth() === refMes.getMonth());
  return precisaSextaSemana ? dias : dias.slice(0, 35);
}

function gerarSemana(ref) {
  const domingo = new Date(ref);
  domingo.setDate(ref.getDate() - ref.getDay());
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(domingo);
    d.setDate(domingo.getDate() + i);
    return d;
  });
}

// "Hoje" sempre pelo fuso de São Paulo, nunca pelo fuso de quem está com o navegador aberto em
// outro lugar (ver item 24).
function hojeMeiaNoite() {
  const [ano, mes, dia] = chaveDiaSP(new Date().toISOString()).split('-').map(Number);
  return new Date(ano, mes - 1, dia, 12);
}

// "27 de dezembro a 2 de janeiro" — sem ano, mesmo cruzando o mês (ver item 25).
function formatarFaixaSemana(domingo, sabado) {
  const op = { day: 'numeric', month: 'long' };
  return `${domingo.toLocaleDateString('pt-BR', op)} a ${sabado.toLocaleDateString('pt-BR', op)}`;
}

function useEhMobile(breakpoint = 640) {
  const [mobile, setMobile] = useState(() => typeof window !== 'undefined' && window.innerWidth < breakpoint);
  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${breakpoint - 1}px)`);
    const handler = () => setMobile(mq.matches);
    handler();
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [breakpoint]);
  return mobile;
}

// "Gustavo Gayer" aparece duas vezes (deputado federal e senador) — distingue pelo cargo no
// filtro, senão ficariam idênticos (ver item 26).
function useParlamentaresComRotulo(parlamentares) {
  return useMemo(() => {
    const contagem = new Map();
    for (const p of parlamentares) contagem.set(p.nome, (contagem.get(p.nome) || 0) + 1);
    return parlamentares.map((p) => ({ ...p, rotulo: contagem.get(p.nome) > 1 ? `${p.nome} (${p.cargo})` : p.nome }));
  }, [parlamentares]);
}

export default function Agenda() {
  const { esfera } = useParams();
  const { tipo } = useAuthContext();
  const [searchParams] = useSearchParams();
  const ehMobile = useEhMobile();

  const { loading: loadingAgenda, erro: erroAgenda, agenda, addCompromisso, updateCompromisso, removeCompromisso, tentarDeNovo } = useAgenda();
  const { loading: loadingCaptacoes, captacoes: todasCaptacoes } = useCaptacoes();
  const { loading: loadingEntregas, entregas } = useEntregas();
  const { loading: loadingParlamentares, parlamentares: todosParlamentares } = useParlamentaresGO();
  const { eventos, addEvento } = useEventos();

  const parlamentares = useMemo(() => filtrarParlamentaresPorEsfera(todosParlamentares, esfera), [todosParlamentares, esfera]);
  const parlamentaresComRotulo = useParlamentaresComRotulo(parlamentares);
  const captacoes = useMemo(() => filtrarCaptacoesPorEsfera(todasCaptacoes, todosParlamentares, esfera), [todasCaptacoes, todosParlamentares, esfera]);
  const agendaDaEsfera = useMemo(() => agenda.filter((c) => c.esfera === esfera), [agenda, esfera]);

  // Ex-parlamentares sem ficha que têm andamento/entrega registrado — entram no filtro de
  // parlamentar mesmo sem "casa:id" (ver item 4 do complemento da Agenda).
  const exParlamentaresComRegistro = useMemo(() => {
    const nomes = new Set();
    for (const c of captacoes) {
      if (!c.parlamentarKey && c.parlamentarNome) nomes.add(c.parlamentarNome);
    }
    return [...nomes].sort().map((nome) => ({ chave: `nome:${nome}`, rotulo: `${nome} (sem ficha)` }));
  }, [captacoes]);

  const [view, setView] = useState('mes');
  const [refMes, setRefMes] = useState(() => hojeMeiaNoite());
  const [refSemana, setRefSemana] = useState(() => hojeMeiaNoite());
  const [filtroTipo, setFiltroTipo] = useState('todos');
  const [filtroParlamentar, setFiltroParlamentar] = useState('');
  const [busca, setBusca] = useState(searchParams.get('busca') || '');
  const [janela, setJanela] = useState(null); // { tipo: 'dia'|'criar', data: 'YYYY-MM-DD' } | null
  const [mostrarCelular, setMostrarCelular] = useState(false);
  const [buscaMobileAberta, setBuscaMobileAberta] = useState(false);
  const [filtroMobileAberto, setFiltroMobileAberto] = useState(false);
  const [diaMobileSelecionado, setDiaMobileSelecionado] = useState(() => chaveDiaLocal(hojeMeiaNoite()));

  // Links de "Compromissos ligados" (cartão de destinação) e "Próximos compromissos"
  // (Dashboard) chegam por ?busca=... — atualiza mesmo sem remontar a página.
  useEffect(() => {
    setBusca(searchParams.get('busca') || '');
  }, [searchParams]);

  // A Agenda é a única que lê a linha do tempo das destinações como 3ª origem (eventos +
  // captacoes) — Dashboard e o bloco "Agenda" da ficha continuam sem andamento (ver itens 9/10
  // do complemento).
  const todos = useMemo(() => compromissosUnificados(agendaDaEsfera, entregas, eventos, captacoes), [agendaDaEsfera, entregas, eventos, captacoes]);

  const filtroAtivo = filtroTipo !== 'todos' || !!filtroParlamentar;

  function compromissoEhDoParlamentar(c, filtro) {
    if (!filtro) return true;
    if (filtro.startsWith('nome:')) return (c.parlamentaresNomesBrutos || []).includes(filtro.slice(5));
    return c.parlamentaresKeys?.includes(filtro);
  }

  const filtrados = useMemo(() => {
    const termo = normalizarBusca(busca);
    return todos
      .filter((c) => filtroTipo === 'todos' || c.tipo === filtroTipo)
      .filter((c) => compromissoEhDoParlamentar(c, filtroParlamentar))
      .filter((c) => {
        if (!termo) return true;
        const nomes = nomesCompromisso(c, parlamentares);
        return normalizarBusca([c.titulo, c.tema, c.local, c.observacoes, c.buscaExtra, ...nomes].filter(Boolean).join(' ')).includes(termo);
      });
  }, [todos, filtroTipo, filtroParlamentar, busca, parlamentares]);

  // Ao escolher um parlamentar ou buscar, muda pra Lista (histórico completo, ver item 5 do
  // complemento); ao limpar os dois, volta pra visão de antes.
  const filtroOuBuscaAtivo = !!filtroParlamentar || !!busca;
  const viewAntesDoFiltroRef = useRef(null);
  useEffect(() => {
    if (filtroOuBuscaAtivo) {
      if (viewAntesDoFiltroRef.current === null) viewAntesDoFiltroRef.current = view;
      if (view !== 'lista') setView('lista');
    } else if (viewAntesDoFiltroRef.current !== null) {
      setView(viewAntesDoFiltroRef.current);
      viewAntesDoFiltroRef.current = null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtroOuBuscaAtivo]);

  // "Rubens Otoni: 3 andamentos, 1 entrega, 1 aniversário" — resumo no topo da Lista quando um
  // parlamentar ou busca está ativo (ver item 5 do complemento da Agenda).
  const resumoDoFiltro = useMemo(() => {
    const contagem = {};
    for (const c of filtrados) {
      const chave = c.tipo === 'Entrega' ? 'entrega' : c.tipo === 'Andamento' ? 'andamento' : c.tipo === 'Aniversário' ? 'aniversário' : 'compromisso';
      contagem[chave] = (contagem[chave] || 0) + 1;
    }
    const partes = Object.entries(contagem).map(([tipo, n]) => `${n} ${tipo}${n === 1 ? '' : 's'}`);
    let nome = '';
    if (filtroParlamentar) {
      const opcoes = [...parlamentaresComRotulo.map((p) => ({ chave: `${p.casa}:${p.id}`, rotulo: p.rotulo })), ...exParlamentaresComRegistro];
      nome = opcoes.find((o) => o.chave === filtroParlamentar)?.rotulo || '';
    }
    return nome ? `${nome}: ${partes.join(', ')}` : partes.join(', ');
  }, [filtrados, filtroParlamentar, parlamentaresComRotulo, exParlamentaresComRegistro]);

  const loading = loadingAgenda || loadingCaptacoes || loadingEntregas || loadingParlamentares;

  // Link direto pro dia (aviso "Já está na Agenda" ao salvar um andamento/entrega com data, ou
  // "Compromissos ligados" do cartão de destinação) — abre o painel do dia sozinho.
  useEffect(() => {
    if (loading) return;
    const dia = searchParams.get('dia');
    if (!dia) return;
    setRefMes(dataDaChave(dia));
    if (ehMobile) {
      setDiaMobileSelecionado(dia);
    } else {
      const lista = ocorrenciasNoDia(filtrados, dia);
      setJanela(lista.length === 0 ? { tipo: 'criar', data: dia } : { tipo: 'dia', data: dia });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, loading]);

  if (tipo !== 'assessoria') {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center px-4 py-16 text-center">
        <LuLock className="h-8 w-8 text-slate-300" />
        <h1 className="mt-3 text-lg font-semibold text-slate-900 dark:text-white">Área restrita à assessoria parlamentar</h1>
        <p className="mt-2 text-sm text-slate-400">A agenda é administrada só pela assessoria parlamentar.</p>
      </div>
    );
  }

  if (loading) return <div className="mx-auto max-w-6xl px-4 py-16 text-center text-sm text-slate-400">Carregando...</div>;
  if (erroAgenda) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <p className="text-sm text-red-600">{erroAgenda}</p>
        <button type="button" onClick={tentarDeNovo} className={`${btnGhost} mt-3 inline-flex items-center gap-1.5`}><LuRotateCw className="h-3.5 w-3.5" /> Tentar de novo</button>
      </div>
    );
  }

  function abrirDia(chave) {
    if (ehMobile) { setDiaMobileSelecionado(chave); return; }
    const lista = ocorrenciasNoDia(filtrados, chave);
    setJanela(lista.length === 0 ? { tipo: 'criar', data: chave } : { tipo: 'dia', data: chave });
  }

  function abrirNovo(chave) {
    setJanela({ tipo: 'criar', data: chave || chaveDiaLocal(hojeMeiaNoite()) });
  }

  function limparFiltros() {
    setFiltroTipo('todos');
    setFiltroParlamentar('');
  }

  return (
    <div className="mx-auto max-w-screen-2xl px-4 py-6 pb-24 sm:px-6 lg:px-10 lg:py-8 lg:pb-8">
      {/* Cabeçalho — computador: tudo numa linha; celular: título + busca/filtro/novo em ícone */}
      <ScrollReveal>
        <div className="hidden items-center justify-between gap-3 sm:flex">
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Agenda</h1>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setMostrarCelular((v) => !v)} className={`${btnGhost} min-h-[44px]`}>
              <span className="flex items-center gap-1.5"><LuSmartphone className="h-3.5 w-3.5" /> Colocar no celular</span>
            </button>
            <button type="button" onClick={() => abrirNovo()} className={`${btnPrimary} min-h-[44px]`}>
              <span className="flex items-center gap-1.5"><LuPlus className="h-3.5 w-3.5" /> Novo</span>
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 sm:hidden">
          <h1 className="text-xl font-semibold text-slate-900 dark:text-white">Agenda</h1>
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => setBuscaMobileAberta((v) => !v)} className="flex h-11 w-11 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
              <LuSearch className="h-5 w-5" />
            </button>
            <button type="button" onClick={() => setFiltroMobileAberto(true)} className="relative flex h-11 w-11 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
              <LuFilter className="h-5 w-5" />
              {filtroAtivo && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-red-600" />}
            </button>
            <button type="button" onClick={() => abrirNovo()} className="flex h-11 items-center justify-center gap-1 rounded-full bg-red-600 px-4 text-sm font-medium text-white">
              <LuPlus className="h-4 w-4" /> Novo
            </button>
          </div>
        </div>
        {buscaMobileAberta && (
          <input
            className={`${inputClass} mt-2 sm:hidden`}
            placeholder="Buscar..."
            autoFocus
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
        )}
      </ScrollReveal>

      {mostrarCelular && <ScrollReveal className="hidden sm:block"><PainelCelular onFechar={() => setMostrarCelular(false)} /></ScrollReveal>}

      {/* Barra única: visão + filtros — só computador (no celular os filtros ficam no painel) */}
      <ScrollReveal className="mt-4 hidden flex-wrap items-center gap-2 sm:flex">
        <SeletorVisao view={view} setView={setView} />
        <select className={inputClassAuto} value={filtroTipo} onChange={(e) => setFiltroTipo(e.target.value)}>
          <option value="todos">Todos os tipos</option>
          {TIPOS_AGENDA.map((t) => <option key={t} value={t}>{rotuloTipoAgenda(t)}</option>)}
          <option value="Entrega">Entrega</option>
          <option value="Andamento">Andamento</option>
        </select>
        <select className={inputClassAuto} value={filtroParlamentar} onChange={(e) => setFiltroParlamentar(e.target.value)}>
          <option value="">Todos os parlamentares</option>
          {parlamentaresComRotulo.map((p) => <option key={`${p.casa}:${p.id}`} value={`${p.casa}:${p.id}`}>{p.rotulo}</option>)}
          {exParlamentaresComRegistro.map((p) => <option key={p.chave} value={p.chave}>{p.rotulo}</option>)}
        </select>
        <input className={`${inputClassAuto} min-w-[180px] flex-1`} placeholder="Buscar..." value={busca} onChange={(e) => setBusca(e.target.value)} />
      </ScrollReveal>

      <div className="mt-3 sm:hidden">
        <SeletorVisao view={view} setView={setView} largura="w-full" />
      </div>

      <ScrollReveal className="mt-4">
        {view === 'mes' && (
          <VisaoMes
            refMes={refMes}
            setRefMes={setRefMes}
            compromissos={filtrados}
            parlamentares={parlamentares}
            onClicarDia={abrirDia}
            diaMobileSelecionado={ehMobile ? diaMobileSelecionado : null}
            onMudarMes={ehMobile ? (novoRefMes) => {
              const hoje = hojeMeiaNoite();
              const mesmoMesAtual = novoRefMes.getFullYear() === hoje.getFullYear() && novoRefMes.getMonth() === hoje.getMonth();
              setDiaMobileSelecionado(mesmoMesAtual ? chaveDiaLocal(hoje) : chaveDiaLocal(novoRefMes));
            } : undefined}
          />
        )}
        {view === 'semana' && (
          <VisaoSemana refSemana={refSemana} setRefSemana={setRefSemana} compromissos={filtrados} parlamentares={parlamentares} onClicarDia={abrirDia} />
        )}
        {view === 'lista' && (
          <VisaoLista
            compromissos={filtrados}
            parlamentares={parlamentares}
            captacoes={captacoes}
            esfera={esfera}
            updateCompromisso={updateCompromisso}
            removeCompromisso={removeCompromisso}
            addEvento={addEvento}
            forcarAberto={filtroOuBuscaAtivo}
            resumo={filtroOuBuscaAtivo ? resumoDoFiltro : null}
          />
        )}
      </ScrollReveal>

      {/* Celular: compromissos do dia marcado, embaixo do calendário compacto (ver item 12) */}
      {ehMobile && view === 'mes' && (
        <ScrollReveal className="mt-4 sm:hidden">
          <PainelDiaMobile
            chave={diaMobileSelecionado}
            lista={ocorrenciasNoDia(filtrados, diaMobileSelecionado)}
            esfera={esfera}
            parlamentares={parlamentares}
            captacoes={captacoes}
            updateCompromisso={updateCompromisso}
            removeCompromisso={removeCompromisso}
            addEvento={addEvento}
            onNovoNesseDia={() => abrirNovo(diaMobileSelecionado)}
          />
        </ScrollReveal>
      )}

      {/* Janela central (computador) — dia com compromissos, ou formulário de novo/editar */}
      {janela?.tipo === 'dia' && !ehMobile && (
        <Modal titulo={dataLongaCapitalizada(`${janela.data}T12:00:00-03:00`)} onFechar={() => setJanela(null)} largura="max-w-2xl" rodape={
          <button type="button" onClick={() => setJanela({ tipo: 'criar', data: janela.data })} className={`${btnGhost} min-h-[44px]`}>
            <span className="flex items-center gap-1.5"><LuPlus className="h-3.5 w-3.5" /> Novo neste dia</span>
          </button>
        }>
          <div className="flex flex-col gap-2">
            {ocorrenciasNoDia(filtrados, janela.data).map((c) => (
              <CompromissoCard key={c.linkId} compromisso={c} parlamentares={parlamentares} captacoes={captacoes} esfera={esfera} updateCompromisso={updateCompromisso} removeCompromisso={removeCompromisso} addEvento={addEvento} />
            ))}
          </div>
        </Modal>
      )}
      {janela?.tipo === 'criar' && (
        <ModalCompromisso
          titulo="Novo compromisso"
          inicial={agendaVazia(esfera, janela.data)}
          parlamentares={parlamentares}
          captacoes={captacoes}
          textoBotao="Cadastrar"
          onFechar={() => setJanela(null)}
          onSalvar={async (payload) => { await addCompromisso(payload); setJanela(null); }}
        />
      )}

      {/* Celular: painel de filtro de baixo pra cima, com "Colocar no celular" dentro */}
      {filtroMobileAberto && (
        <div className="fixed inset-0 z-50 flex items-end bg-black/40 sm:hidden" onClick={() => setFiltroMobileAberto(false)}>
          <div onClick={(e) => e.stopPropagation()} className="max-h-[85vh] w-full overflow-y-auto rounded-t-2xl bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">Filtros</p>
              <button type="button" onClick={() => setFiltroMobileAberto(false)} className="flex h-11 w-11 items-center justify-center text-slate-400"><LuX className="h-5 w-5" /></button>
            </div>
            <div className="mt-3 flex flex-col gap-3">
              <select className={inputClass} value={filtroTipo} onChange={(e) => setFiltroTipo(e.target.value)}>
                <option value="todos">Todos os tipos</option>
                {TIPOS_AGENDA.map((t) => <option key={t} value={t}>{rotuloTipoAgenda(t)}</option>)}
                <option value="Entrega">Entrega</option>
                <option value="Andamento">Andamento</option>
              </select>
              <select className={inputClass} value={filtroParlamentar} onChange={(e) => setFiltroParlamentar(e.target.value)}>
                <option value="">Todos os parlamentares</option>
                {parlamentaresComRotulo.map((p) => <option key={`${p.casa}:${p.id}`} value={`${p.casa}:${p.id}`}>{p.rotulo}</option>)}
                {exParlamentaresComRegistro.map((p) => <option key={p.chave} value={p.chave}>{p.rotulo}</option>)}
              </select>
              <button type="button" onClick={limparFiltros} className={`${btnGhost} min-h-[44px]`}>Limpar</button>
            </div>
            <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
              <PainelCelular onFechar={() => {}} semFechar />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SeletorVisao({ view, setView, largura = 'w-auto' }) {
  return (
    <div className={`flex ${largura} rounded-full border border-slate-200 p-0.5 dark:border-slate-800`}>
      {[['mes', 'Mês'], ['semana', 'Semana'], ['lista', 'Lista']].map(([v, label]) => (
        <button
          key={v}
          type="button"
          onClick={() => setView(v)}
          className={`min-h-[40px] flex-1 rounded-full px-3 py-1.5 text-xs font-medium transition ${view === v ? 'bg-red-600 text-white' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white'}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

// Ordem no dia do Mês: compromissos com hora, depois entregas, depois aniversários e por
// último andamentos — muitos andamentos no mesmo dia não podem esconder reunião nem entrega
// (ver item 7 do complemento da Agenda).
function prioridadeNoDia(c) {
  if (c.origem === 'andamento') return 3;
  if (c.tipo === 'Aniversário') return 2;
  if (c.origem === 'entrega') return 1;
  return 0;
}
function ordenarParaODia(lista) {
  return [...lista].sort((a, b) => {
    const p = prioridadeNoDia(a) - prioridadeNoDia(b);
    return p !== 0 ? p : new Date(a.inicio) - new Date(b.inicio);
  });
}

function VisaoMes({ refMes, setRefMes, compromissos, parlamentares, onClicarDia, diaMobileSelecionado, onMudarMes }) {
  const grade = useMemo(() => gerarGradeMes(refMes), [refMes]);
  const porDia = useMemo(() => {
    const mapa = new Map();
    for (const d of grade) mapa.set(chaveDiaLocal(d), ordenarParaODia(ocorrenciasNoDia(compromissos, chaveDiaLocal(d))));
    return mapa;
  }, [grade, compromissos]);
  const hoje = chaveDiaLocal(hojeMeiaNoite());
  function mudarMes(delta) {
    setRefMes((d) => {
      const n = new Date(d.getFullYear(), d.getMonth() + delta, 1, 12);
      onMudarMes?.(n);
      return n;
    });
  }
  function irParaHoje() {
    const h = hojeMeiaNoite();
    setRefMes(h);
    onMudarMes?.(h);
  }

  // "Hoje" só aparece fora do mês atual (ver item 18 do complemento) — dentro dele é óbvio.
  const estaNoMesAtual = refMes.getFullYear() === hojeMeiaNoite().getFullYear() && refMes.getMonth() === hojeMeiaNoite().getMonth();

  return (
    <div>
      <div className="flex items-center justify-center gap-2 sm:gap-3">
        <button type="button" onClick={() => mudarMes(-1)} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200 text-slate-500 hover:border-red-300 hover:text-red-600 dark:border-slate-700 dark:text-slate-300"><LuChevronLeft className="h-4 w-4" /></button>
        <p className="min-w-0 flex-1 text-center text-base font-semibold text-slate-800 dark:text-slate-100 sm:flex-none sm:text-lg">{MESES[refMes.getMonth()]} de {refMes.getFullYear()}</p>
        <button type="button" onClick={() => mudarMes(1)} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200 text-slate-500 hover:border-red-300 hover:text-red-600 dark:border-slate-700 dark:text-slate-300"><LuChevronRight className="h-4 w-4" /></button>
        {!estaNoMesAtual && (
          <button type="button" onClick={irParaHoje} className={`${btnGhost} min-h-[40px] shrink-0 rounded-full`}>Hoje</button>
        )}
      </div>

      {/* Celular: cartão arredondado, sem linha de grade nem fundo cinza — só número + pontinhos
          de 5px (ver item 16 do complemento). */}
      <div className="mt-3 sm:hidden">
        <div className="grid grid-cols-7 gap-1 overflow-hidden rounded-2xl border border-slate-200 p-1.5 dark:border-slate-800">
          {DIAS_SEMANA.map((d) => <div key={d} className="py-1 text-center text-[10px] font-medium text-slate-400">{d}</div>)}
          {grade.map((d) => {
            const chave = chaveDiaLocal(d);
            const lista = porDia.get(chave) || [];
            const foraDoMes = d.getMonth() !== refMes.getMonth();
            const ehHoje = chave === hoje;
            const ehSelecionado = chave === diaMobileSelecionado;
            return (
              <button
                key={chave}
                type="button"
                onClick={() => onClicarDia(chave)}
                className="flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-xl py-1.5"
              >
                <span className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-medium ${
                  ehHoje ? 'bg-red-600 text-white' : ehSelecionado ? 'border-2 border-red-500 text-red-600 dark:text-red-400' : foraDoMes ? 'text-slate-300 dark:text-slate-600' : 'text-slate-700 dark:text-slate-200'
                }`}>{d.getDate()}</span>
                <span className="flex h-1.5 items-center gap-0.5">
                  {lista.slice(0, 3).map((c, i) => <span key={i} className={`h-[5px] w-[5px] rounded-full ${foraDoMes ? 'opacity-30' : ''} ${c.origem === 'entrega' ? 'bg-amber-500' : c.origem === 'andamento' ? 'bg-blue-500' : c.importante ? 'bg-red-500' : 'bg-indigo-500'}`} />)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Computador: grade contínua, linhas finas, células altas (ver item 7) */}
      <div className="mt-3 hidden overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 sm:block">
        <div className="grid grid-cols-7 border-b border-slate-200 dark:border-slate-800">
          {DIAS_SEMANA.map((d) => <div key={d} className="py-2 text-center text-xs font-medium text-slate-400">{d}</div>)}
        </div>
        <div className="grid grid-cols-7">
          {grade.map((d, i) => {
            const chave = chaveDiaLocal(d);
            const lista = porDia.get(chave) || [];
            const foraDoMes = d.getMonth() !== refMes.getMonth();
            const ehHoje = chave === hoje;
            return (
              <button
                key={chave}
                type="button"
                onClick={() => onClicarDia(chave)}
                className={`flex min-h-[120px] flex-col items-start gap-1 border-slate-100 p-1.5 text-left transition hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40 ${(i + 1) % 7 !== 0 ? 'border-r' : ''} ${i < grade.length - 7 ? 'border-b' : ''} ${foraDoMes ? 'bg-slate-50/60 dark:bg-slate-900/40' : ''}`}
              >
                <span className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-medium ${ehHoje ? 'bg-red-600 text-white' : foraDoMes ? 'text-slate-300 dark:text-slate-600' : 'text-slate-600 dark:text-slate-300'}`}>{d.getDate()}</span>
                <div className="flex w-full flex-col gap-0.5 overflow-hidden">
                  {lista.slice(0, 3).map((c) => <ChipCompromisso key={c.linkId} compromisso={c} parlamentares={parlamentares} />)}
                  {lista.length > 3 && (() => {
                    const resto = lista.slice(3);
                    const soAndamento = resto.every((c) => c.origem === 'andamento');
                    return <span className="text-[11px] font-medium text-slate-400">+{resto.length} {soAndamento ? `andamento${resto.length === 1 ? '' : 's'}` : ''}</span>;
                  })()}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function VisaoSemana({ refSemana, setRefSemana, compromissos, parlamentares, onClicarDia }) {
  const semana = useMemo(() => gerarSemana(refSemana), [refSemana]);
  const porDia = useMemo(() => {
    const mapa = new Map();
    for (const d of semana) mapa.set(chaveDiaLocal(d), ocorrenciasNoDia(compromissos, chaveDiaLocal(d)));
    return mapa;
  }, [semana, compromissos]);
  const hoje = chaveDiaLocal(hojeMeiaNoite());
  function mudarSemana(delta) { setRefSemana((d) => { const n = new Date(d); n.setDate(d.getDate() + delta * 7); return n; }); }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setRefSemana(hojeMeiaNoite())} className={`${btnGhost} min-h-[40px]`}>Hoje</button>
        <button type="button" onClick={() => mudarSemana(-1)} className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:border-red-300 hover:text-red-600 dark:border-slate-700 dark:text-slate-300"><LuChevronLeft className="h-4 w-4" /></button>
        <button type="button" onClick={() => mudarSemana(1)} className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:border-red-300 hover:text-red-600 dark:border-slate-700 dark:text-slate-300"><LuChevronRight className="h-4 w-4" /></button>
        <p className="text-base font-semibold text-slate-800 dark:text-slate-100 sm:text-lg">{formatarFaixaSemana(semana[0], semana[6])}</p>
      </div>
      {/* Celular: um dia embaixo do outro (ver item 13) */}
      <div className="mt-3 flex flex-col gap-2 sm:hidden">
        {semana.map((d) => {
          const chave = chaveDiaLocal(d);
          const lista = porDia.get(chave) || [];
          const ehHoje = chave === hoje;
          return (
            <button key={chave} type="button" onClick={() => onClicarDia(chave)} className={`w-full rounded-lg border p-2 text-left ${ehHoje ? 'border-red-500' : 'border-slate-100 dark:border-slate-800'}`}>
              <p className={`text-xs font-semibold ${ehHoje ? 'text-red-600' : 'text-slate-600 dark:text-slate-300'}`}>{DIAS_SEMANA[d.getDay()]}, {d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })}</p>
              <div className="mt-1 flex flex-col gap-1">
                {lista.length === 0 && <p className="text-xs text-slate-400">Nenhum compromisso</p>}
                {lista.map((c) => <CartaoCompactoSemana key={c.linkId} compromisso={c} parlamentares={parlamentares} />)}
              </div>
            </button>
          );
        })}
      </div>
      {/* Computador: sete colunas altas (ver item 9) */}
      <div className="mt-3 hidden grid-cols-7 gap-2 sm:grid">
        {semana.map((d) => {
          const chave = chaveDiaLocal(d);
          const lista = porDia.get(chave) || [];
          const ehHoje = chave === hoje;
          return (
            <button
              key={chave}
              type="button"
              onClick={() => onClicarDia(chave)}
              className={`flex min-h-[420px] flex-col items-stretch gap-1.5 rounded-lg border p-2 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/40 ${ehHoje ? 'border-red-500' : 'border-slate-100 dark:border-slate-800'}`}
            >
              <span className={`text-xs font-semibold ${ehHoje ? 'text-red-600' : 'text-slate-600 dark:text-slate-300'}`}>{DIAS_SEMANA[d.getDay()]} {d.getDate()}</span>
              <div className="flex flex-col gap-1.5 overflow-y-auto">
                {lista.map((c) => <CartaoCompactoSemana key={c.linkId} compromisso={c} parlamentares={parlamentares} />)}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// Cartão da visão Semana — hora, título, parlamentar e local (ver item 9), mais detalhado que a
// bolinha do Mês.
function CartaoCompactoSemana({ compromisso: c, parlamentares }) {
  const nomes = nomesCompromisso(c, parlamentares);
  return (
    <div className={`rounded px-1.5 py-1 text-xs leading-tight ${corTipoAgenda(c)}`}>
      <p className="font-medium">
        {!c.diaInteiro && <span className="mr-1 opacity-70">{new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }).format(new Date(c.inicio))}</span>}
        {c.titulo}
      </p>
      {nomes.length > 0 && <p className="truncate opacity-80">{nomes.join(', ')}</p>}
      {c.local && <p className="truncate opacity-70">{c.local}</p>}
    </div>
  );
}

function VisaoLista({ compromissos, parlamentares, captacoes, esfera, updateCompromisso, removeCompromisso, addEvento, forcarAberto = false, resumo = null }) {
  const { proximos, anteriores } = useMemo(() => separarProximosEAnteriores(compromissos), [compromissos]);
  const [mostrarAnteriores, setMostrarAnteriores] = useState(forcarAberto);

  // Com parlamentar/busca ativos, o histórico completo já abre direto — "Ver anteriores"
  // escondendo tudo passava a impressão de que não havia nada (ver item 5 do complemento).
  useEffect(() => {
    if (forcarAberto) setMostrarAnteriores(true);
  }, [forcarAberto]);

  function agruparPorDia(lista) {
    const grupos = [];
    let diaAtual = null;
    for (const c of lista) {
      const chave = chaveDiaSP(c.inicio);
      if (chave !== diaAtual) { grupos.push({ chave, itens: [] }); diaAtual = chave; }
      grupos[grupos.length - 1].itens.push(c);
    }
    return grupos;
  }

  const gruposProximos = agruparPorDia(proximos);
  const gruposAnteriores = agruparPorDia(anteriores);

  if (!compromissos.length) {
    return <EmptyState title="Nenhum compromisso encontrado" description="Ajuste os filtros ou cadastre um novo compromisso." />;
  }

  return (
    <div className="flex flex-col gap-4">
      {resumo && (
        <p className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-200">{resumo}</p>
      )}
      {gruposProximos.map((g) => (
        <div key={g.chave}>
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">{dataLongaCapitalizada(`${g.chave}T12:00:00-03:00`)}</p>
          <div className="flex flex-col gap-2">
            {g.itens.map((c) => (
              <CompromissoCard key={c.linkId} compromisso={c} parlamentares={parlamentares} captacoes={captacoes} esfera={esfera} updateCompromisso={updateCompromisso} removeCompromisso={removeCompromisso} addEvento={addEvento} />
            ))}
          </div>
        </div>
      ))}
      {gruposProximos.length === 0 && <EmptyState title="Nenhum compromisso à frente" description="Os compromissos passados estão em 'Ver anteriores'." />}

      {anteriores.length > 0 && (
        <div>
          <button type="button" onClick={() => setMostrarAnteriores((v) => !v)} className="text-xs font-medium text-slate-400 hover:text-red-600">
            {mostrarAnteriores ? '− Esconder anteriores' : `+ Ver ${anteriores.length} anterior(es)`}
          </button>
          {mostrarAnteriores && (
            <div className="mt-3 flex flex-col gap-4">
              {gruposAnteriores.map((g) => (
                <div key={g.chave}>
                  <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">{dataLongaCapitalizada(`${g.chave}T12:00:00-03:00`)}</p>
                  <div className="flex flex-col gap-2">
                    {g.itens.map((c) => (
                      <CompromissoCard key={c.linkId} compromisso={c} parlamentares={parlamentares} captacoes={captacoes} esfera={esfera} updateCompromisso={updateCompromisso} removeCompromisso={removeCompromisso} addEvento={addEvento} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// Celular: compromissos do dia tocado, em cartões embaixo do calendário compacto (ver item 12).
function PainelDiaMobile({ chave, lista, esfera, parlamentares, captacoes, updateCompromisso, removeCompromisso, addEvento, onNovoNesseDia }) {
  const dataLegivel = dataLongaCapitalizada(`${chave}T12:00:00-03:00`);
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{dataLegivel}</p>
      {lista.length === 0 ? (
        <div className="mt-2">
          <p className="text-sm text-slate-400">Nenhum compromisso</p>
          <button type="button" onClick={onNovoNesseDia} className={`${btnGhost} mt-2 min-h-[44px]`}>
            <span className="flex items-center gap-1.5"><LuPlus className="h-3.5 w-3.5" /> Novo neste dia</span>
          </button>
        </div>
      ) : (
        <div className="mt-2 flex flex-col gap-2">
          {lista.map((c) => (
            <CompromissoCard key={c.linkId} compromisso={c} parlamentares={parlamentares} captacoes={captacoes} esfera={esfera} updateCompromisso={updateCompromisso} removeCompromisso={removeCompromisso} addEvento={addEvento} />
          ))}
          <button type="button" onClick={onNovoNesseDia} className={`${btnGhost} min-h-[44px] self-start`}>
            <span className="flex items-center gap-1.5"><LuPlus className="h-3.5 w-3.5" /> Novo neste dia</span>
          </button>
        </div>
      )}
    </div>
  );
}

// "Colocar no meu celular": link de assinatura (iPhone/Google Agenda) + trocar link. Se a Edge
// Function ainda não estiver publicada, avisa sem quebrar a tela (ver item 6-d do pedido
// original). `semFechar` é usado dentro do painel de filtro do celular, que já tem seu próprio X.
function PainelCelular({ onFechar, semFechar = false }) {
  const { loading, erro, link, trocarLink, tentarDeNovo } = useAgendaLink();
  const [copiado, setCopiado] = useState(false);
  const [confirmarTroca, setConfirmarTroca] = useState(false);
  const [trocando, setTrocando] = useState(false);
  const [statusFuncao, setStatusFuncao] = useState('verificando');

  const url = link ? `${SUPABASE_URL}/functions/v1/agenda-ics?codigo=${link.codigo}` : null;
  const urlWebcal = url ? url.replace(/^https?:\/\//, 'webcal://') : null;

  useEffect(() => {
    if (!url) return;
    let cancelado = false;
    fetch(url, { method: 'GET' })
      .then((r) => { if (!cancelado) setStatusFuncao(r.ok && (r.headers.get('content-type') || '').includes('text/calendar') ? 'ok' : 'nao-configurado'); })
      .catch(() => { if (!cancelado) setStatusFuncao('nao-configurado'); });
    return () => { cancelado = true; };
  }, [url]);

  async function confirmarTrocaLink() {
    setTrocando(true);
    try {
      await trocarLink();
      setConfirmarTroca(false);
      mostrarToast('Salvo');
    } catch (err) {
      mostrarToast(err.message || 'Falha ao trocar o link. Tente novamente.', 'erro');
    } finally {
      setTrocando(false);
    }
  }

  return (
    <div className={semFechar ? '' : 'mt-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900'}>
      {!semFechar && (
        <div className="flex items-center justify-between">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-700 dark:text-slate-200"><LuSmartphone className="h-4 w-4" /> Colocar no meu celular</p>
          <button type="button" onClick={onFechar} className="flex h-11 w-11 items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white"><LuX className="h-4 w-4" /></button>
        </div>
      )}
      {semFechar && <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-700 dark:text-slate-200"><LuSmartphone className="h-4 w-4" /> Colocar no meu celular</p>}

      {loading ? (
        <p className="mt-2 text-xs text-slate-400">Carregando link...</p>
      ) : erro || !link ? (
        <div className="mt-2 flex items-center gap-2 text-xs text-amber-600">
          <LuTriangleAlert className="h-3.5 w-3.5 shrink-0" />
          Ainda não configurado.
          {erro && <button type="button" onClick={tentarDeNovo} className="underline">Tentar de novo</button>}
        </div>
      ) : (
        <>
          {statusFuncao === 'nao-configurado' && (
            <div className="mt-2 flex items-center gap-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-700 dark:bg-amber-500/10 dark:text-amber-400">
              <LuTriangleAlert className="h-3.5 w-3.5 shrink-0" />
              Ainda não configurado — a função "agenda-ics" precisa ser publicada no Supabase.
            </div>
          )}
          <div className="mt-3 flex items-center gap-2">
            <input readOnly className={inputClass} value={url} onClick={(e) => e.target.select()} />
            <button
              type="button"
              onClick={() => { navigator.clipboard?.writeText(url); setCopiado(true); setTimeout(() => setCopiado(false), 1500); }}
              className={`${btnGhost} min-h-[44px] shrink-0`}
            >
              <span className="flex items-center gap-1"><LuCopy className="h-3.5 w-3.5" /> {copiado ? 'Copiado!' : 'Copiar'}</span>
            </button>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
              <p className="font-semibold text-slate-700 dark:text-slate-200">iPhone</p>
              <p className="mt-1">Ajustes → Calendário → Contas → Adicionar conta → Outra → Adicionar assinatura de calendário. Cole o link: <br /><code className="break-all">{urlWebcal}</code></p>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
              <p className="font-semibold text-slate-700 dark:text-slate-200">Google Agenda</p>
              <p className="mt-1">No computador: Outros calendários (+) → Por URL → cole o link acima → Adicionar calendário.</p>
            </div>
          </div>

          <div className="mt-3">
            {confirmarTroca ? (
              <span className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                O link antigo vai parar de funcionar. Trocar mesmo?
                <button type="button" disabled={trocando} onClick={confirmarTrocaLink} className={`${btnPrimary} min-h-[40px]`}>{trocando ? 'Trocando...' : 'Sim, trocar'}</button>
                <button type="button" onClick={() => setConfirmarTroca(false)} className={`${btnGhost} min-h-[40px]`}>Cancelar</button>
              </span>
            ) : (
              <button type="button" onClick={() => setConfirmarTroca(true)} className="text-xs font-medium text-red-600 hover:text-red-700 dark:text-red-400">Trocar link</button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
