import { useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import {
  LuLock, LuPlus, LuChevronLeft, LuChevronRight, LuRotateCw, LuX, LuSmartphone, LuCopy, LuTriangleAlert,
} from 'react-icons/lu';
import {
  useAgenda, useAgendaLink, useCaptacoes, useEntregas, useEventos, useParlamentaresGO,
  filtrarParlamentaresPorEsfera, filtrarCaptacoesPorEsfera, compromissosUnificados,
  TIPOS_AGENDA,
} from '../lib/data.js';
import { useAuthContext } from '../lib/auth.js';
import { inputClass, btnPrimary, btnGhost } from '../components/CaptacaoForm.jsx';
import { FormularioAgenda, agendaVazia } from '../components/AgendaForm.jsx';
import CompromissoCard, { ChipCompromisso } from '../components/CompromissoCard.jsx';
import ScrollReveal from '../components/ScrollReveal.jsx';
import EmptyState from '../components/EmptyState.jsx';
import { SUPABASE_URL } from '../lib/supabase-config.js';

const DIAS_SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

function chaveDiaLocal(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// A mesma chave, mas a partir do horário real (fuso São Paulo) do compromisso — pra bater com
// chaveDiaLocal() das células da grade (que são só "dias de calendário", sem fuso).
function chaveDiaSP(iso) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
}

function inicioDoMes(d) { return new Date(d.getFullYear(), d.getMonth(), 1, 12); }

function gerarGradeMes(refMes) {
  const primeiro = inicioDoMes(refMes);
  const inicioGrade = new Date(primeiro);
  inicioGrade.setDate(primeiro.getDate() - primeiro.getDay());
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(inicioGrade);
    d.setDate(inicioGrade.getDate() + i);
    return d;
  });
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

function hojeMeiaNoite() {
  const h = new Date();
  return new Date(h.getFullYear(), h.getMonth(), h.getDate(), 12);
}

export default function Agenda() {
  const { esfera } = useParams();
  const { tipo } = useAuthContext();
  const [searchParams] = useSearchParams();

  const { loading: loadingAgenda, erro: erroAgenda, agenda, addCompromisso, updateCompromisso, removeCompromisso, tentarDeNovo } = useAgenda();
  const { loading: loadingCaptacoes, captacoes: todasCaptacoes } = useCaptacoes();
  const { loading: loadingEntregas, entregas } = useEntregas();
  const { loading: loadingParlamentares, parlamentares: todosParlamentares } = useParlamentaresGO();
  const { addEvento } = useEventos();

  const parlamentares = useMemo(() => filtrarParlamentaresPorEsfera(todosParlamentares, esfera), [todosParlamentares, esfera]);
  const captacoes = useMemo(() => filtrarCaptacoesPorEsfera(todasCaptacoes, todosParlamentares, esfera), [todasCaptacoes, todosParlamentares, esfera]);
  const agendaDaEsfera = useMemo(() => agenda.filter((c) => c.esfera === esfera), [agenda, esfera]);

  const [view, setView] = useState(() => (typeof window !== 'undefined' && window.innerWidth < 1024 ? 'lista' : 'mes'));
  const [refMes, setRefMes] = useState(() => hojeMeiaNoite());
  const [refSemana, setRefSemana] = useState(() => hojeMeiaNoite());
  const [filtroTipo, setFiltroTipo] = useState('todos');
  const [filtroParlamentar, setFiltroParlamentar] = useState('');
  const [busca, setBusca] = useState(searchParams.get('busca') || '');
  const [painel, setPainel] = useState(null); // { tipo: 'dia'|'criar', data: 'YYYY-MM-DD' } | null
  const [mostrarCelular, setMostrarCelular] = useState(false);

  // Links de "Compromissos ligados" (cartão de destinação) e "Próximos compromissos"
  // (Dashboard) chegam por ?busca=... — atualiza mesmo sem remontar a página (mesmo padrão de
  // Destinações, ver item 11 dos ajustes finais).
  useEffect(() => {
    setBusca(searchParams.get('busca') || '');
  }, [searchParams]);

  const todos = useMemo(() => compromissosUnificados(agendaDaEsfera, entregas), [agendaDaEsfera, entregas]);

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return todos
      .filter((c) => filtroTipo === 'todos' || c.tipo === filtroTipo)
      .filter((c) => !filtroParlamentar || c.parlamentaresKeys?.includes(filtroParlamentar))
      .filter((c) => !termo || [c.titulo, c.tema, c.local, c.observacoes].some((v) => (v || '').toLowerCase().includes(termo)));
  }, [todos, filtroTipo, filtroParlamentar, busca]);

  const porDia = useMemo(() => {
    const mapa = new Map();
    for (const c of filtrados) {
      const chave = chaveDiaSP(c.inicio);
      if (!mapa.has(chave)) mapa.set(chave, []);
      mapa.get(chave).push(c);
    }
    return mapa;
  }, [filtrados]);

  const loading = loadingAgenda || loadingCaptacoes || loadingEntregas || loadingParlamentares;

  if (tipo !== 'assessoria') {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center px-4 py-16 text-center">
        <LuLock className="h-8 w-8 text-slate-300" />
        <h1 className="mt-3 text-lg font-semibold text-slate-900 dark:text-white">Área restrita à assessoria parlamentar</h1>
        <p className="mt-2 text-sm text-slate-400">A agenda é administrada só pela assessoria parlamentar.</p>
      </div>
    );
  }

  if (loading) return <div className="mx-auto max-w-5xl px-4 py-16 text-center text-sm text-slate-400">Carregando...</div>;
  if (erroAgenda) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <p className="text-sm text-red-600">{erroAgenda}</p>
        <button type="button" onClick={tentarDeNovo} className={`${btnGhost} mt-3 inline-flex items-center gap-1.5`}><LuRotateCw className="h-3.5 w-3.5" /> Tentar de novo</button>
      </div>
    );
  }

  function abrirDia(chave) {
    const lista = porDia.get(chave) || [];
    setPainel(lista.length === 0 ? { tipo: 'criar', data: chave } : { tipo: 'dia', data: chave });
  }

  function abrirNovo() {
    setPainel({ tipo: 'criar', data: chaveDiaLocal(hojeMeiaNoite()) });
  }

  async function salvarNovo(payload) {
    await addCompromisso(payload);
    setPainel(null);
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 pb-24 sm:px-6 lg:px-10 lg:pb-8">
      <ScrollReveal>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Agenda</h1>
            <p className="text-sm text-slate-400">Compromissos da assessoria parlamentar, com as entregas que já têm data marcada.</p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setMostrarCelular((v) => !v)} className={btnGhost}>
              <span className="flex items-center gap-1.5"><LuSmartphone className="h-3.5 w-3.5" /> Colocar no meu celular</span>
            </button>
            <button type="button" onClick={abrirNovo} className={btnPrimary}>
              <span className="flex items-center gap-1.5"><LuPlus className="h-3.5 w-3.5" /> Novo</span>
            </button>
          </div>
        </div>
      </ScrollReveal>

      {mostrarCelular && <ScrollReveal><PainelCelular esfera={esfera} onFechar={() => setMostrarCelular(false)} /></ScrollReveal>}

      <ScrollReveal>
        <TiraSemanaAtual compromissosPorDia={porDia} onClicarDia={abrirDia} />
      </ScrollReveal>

      <ScrollReveal className="mt-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg border border-slate-200 p-0.5 dark:border-slate-800">
            {[['mes', 'Mês'], ['semana', 'Semana'], ['lista', 'Lista']].map(([v, label]) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${view === v ? 'bg-red-600 text-white' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white'}`}
              >
                {label}
              </button>
            ))}
          </div>
          <select className={`${inputClass} w-auto`} value={filtroTipo} onChange={(e) => setFiltroTipo(e.target.value)}>
            <option value="todos">Todos os tipos</option>
            {TIPOS_AGENDA.map((t) => <option key={t} value={t}>{t}</option>)}
            <option value="Entrega">Entrega</option>
          </select>
          <select className={`${inputClass} w-auto`} value={filtroParlamentar} onChange={(e) => setFiltroParlamentar(e.target.value)}>
            <option value="">Todos os parlamentares</option>
            {parlamentares.map((p) => <option key={`${p.casa}:${p.id}`} value={`${p.casa}:${p.id}`}>{p.nome}</option>)}
          </select>
          <input className={`${inputClass} w-auto flex-1`} placeholder="Buscar..." value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
      </ScrollReveal>

      <ScrollReveal className="mt-4">
        {view === 'mes' && (
          <VisaoMes refMes={refMes} setRefMes={setRefMes} porDia={porDia} parlamentares={parlamentares} onClicarDia={abrirDia} />
        )}
        {view === 'semana' && (
          <VisaoSemana refSemana={refSemana} setRefSemana={setRefSemana} porDia={porDia} parlamentares={parlamentares} onClicarDia={abrirDia} />
        )}
        {view === 'lista' && (
          <VisaoLista compromissos={filtrados} parlamentares={parlamentares} captacoes={captacoes} esfera={esfera} updateCompromisso={updateCompromisso} removeCompromisso={removeCompromisso} addEvento={addEvento} />
        )}
      </ScrollReveal>

      {painel && (
        <ScrollReveal className="mt-4">
          <PainelDia
            painel={painel}
            lista={porDia.get(painel.data) || []}
            esfera={esfera}
            parlamentares={parlamentares}
            captacoes={captacoes}
            updateCompromisso={updateCompromisso}
            removeCompromisso={removeCompromisso}
            addEvento={addEvento}
            onFechar={() => setPainel(null)}
            onNovoNesseDia={() => setPainel({ tipo: 'criar', data: painel.data })}
            onSalvarNovo={salvarNovo}
          />
        </ScrollReveal>
      )}
    </div>
  );
}

function TiraSemanaAtual({ compromissosPorDia, onClicarDia }) {
  const hoje = hojeMeiaNoite();
  const semana = gerarSemana(hoje);
  return (
    <div className="mt-4 grid grid-cols-7 gap-1.5">
      {semana.map((d) => {
        const chave = chaveDiaLocal(d);
        const ehHoje = chave === chaveDiaLocal(hoje);
        const qtd = (compromissosPorDia.get(chave) || []).length;
        return (
          <button
            key={chave}
            type="button"
            onClick={() => onClicarDia(chave)}
            className={`flex flex-col items-center rounded-lg border px-1 py-2 text-xs transition ${
              ehHoje ? 'border-red-500 bg-red-50 dark:bg-red-500/10' : 'border-slate-200 hover:border-red-300 dark:border-slate-800'
            }`}
          >
            <span className="text-[10px] text-slate-400">{DIAS_SEMANA[d.getDay()]}</span>
            <span className={`text-sm font-semibold ${ehHoje ? 'text-red-600' : 'text-slate-700 dark:text-slate-200'}`}>{d.getDate()}</span>
            {qtd > 0 && <span className="mt-0.5 h-1.5 w-1.5 rounded-full bg-red-500" />}
          </button>
        );
      })}
    </div>
  );
}

function VisaoMes({ refMes, setRefMes, porDia, parlamentares, onClicarDia }) {
  const grade = useMemo(() => gerarGradeMes(refMes), [refMes]);
  const hoje = chaveDiaLocal(hojeMeiaNoite());
  function mudarMes(delta) { setRefMes((d) => new Date(d.getFullYear(), d.getMonth() + delta, 1, 12)); }
  return (
    <div>
      <div className="flex items-center justify-between">
        <button type="button" onClick={() => mudarMes(-1)} className={btnGhost}><LuChevronLeft className="h-3.5 w-3.5" /></button>
        <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">{MESES[refMes.getMonth()]} de {refMes.getFullYear()}</p>
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => setRefMes(hojeMeiaNoite())} className={btnGhost}>Hoje</button>
          <button type="button" onClick={() => mudarMes(1)} className={btnGhost}><LuChevronRight className="h-3.5 w-3.5" /></button>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-slate-400">
        {DIAS_SEMANA.map((d) => <div key={d}>{d}</div>)}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {grade.map((d) => {
          const chave = chaveDiaLocal(d);
          const lista = porDia.get(chave) || [];
          const foraDoMes = d.getMonth() !== refMes.getMonth();
          const ehHoje = chave === hoje;
          return (
            <button
              key={chave}
              type="button"
              onClick={() => onClicarDia(chave)}
              className={`flex min-h-[72px] flex-col items-start gap-0.5 rounded-lg border p-1 text-left transition sm:min-h-[90px] ${
                ehHoje ? 'border-red-500' : 'border-slate-100 hover:border-red-300 dark:border-slate-800'
              } ${foraDoMes ? 'opacity-40' : ''}`}
            >
              <span className={`text-[11px] font-medium ${ehHoje ? 'text-red-600' : 'text-slate-500'}`}>{d.getDate()}</span>
              <div className="flex w-full flex-col gap-0.5 overflow-hidden">
                {lista.slice(0, 2).map((c) => <ChipCompromisso key={c.linkId} compromisso={c} parlamentares={parlamentares} />)}
                {lista.length > 2 && <span className="text-[10px] font-medium text-slate-400">+{lista.length - 2}</span>}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function VisaoSemana({ refSemana, setRefSemana, porDia, parlamentares, onClicarDia }) {
  const semana = useMemo(() => gerarSemana(refSemana), [refSemana]);
  const hoje = chaveDiaLocal(hojeMeiaNoite());
  function mudarSemana(delta) { setRefSemana((d) => { const n = new Date(d); n.setDate(d.getDate() + delta * 7); return n; }); }
  return (
    <div>
      <div className="flex items-center justify-between">
        <button type="button" onClick={() => mudarSemana(-1)} className={btnGhost}><LuChevronLeft className="h-3.5 w-3.5" /></button>
        <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
          {semana[0].getDate()} a {semana[6].getDate()} de {MESES[semana[6].getMonth()]}
        </p>
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => setRefSemana(hojeMeiaNoite())} className={btnGhost}>Hoje</button>
          <button type="button" onClick={() => mudarSemana(1)} className={btnGhost}><LuChevronRight className="h-3.5 w-3.5" /></button>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-7">
        {semana.map((d) => {
          const chave = chaveDiaLocal(d);
          const lista = porDia.get(chave) || [];
          const ehHoje = chave === hoje;
          return (
            <button
              key={chave}
              type="button"
              onClick={() => onClicarDia(chave)}
              className={`flex min-h-[110px] flex-col items-start gap-1 rounded-lg border p-2 text-left transition ${ehHoje ? 'border-red-500' : 'border-slate-100 hover:border-red-300 dark:border-slate-800'}`}
            >
              <span className={`text-xs font-semibold ${ehHoje ? 'text-red-600' : 'text-slate-600 dark:text-slate-300'}`}>{DIAS_SEMANA[d.getDay()]} {d.getDate()}</span>
              <div className="flex w-full flex-col gap-0.5">
                {lista.slice(0, 4).map((c) => <ChipCompromisso key={c.linkId} compromisso={c} parlamentares={parlamentares} />)}
                {lista.length > 4 && <span className="text-[10px] font-medium text-slate-400">+{lista.length - 4}</span>}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function VisaoLista({ compromissos, parlamentares, captacoes, esfera, updateCompromisso, removeCompromisso, addEvento }) {
  if (!compromissos.length) {
    return <EmptyState title="Nenhum compromisso encontrado" description="Ajuste os filtros ou cadastre um novo compromisso." />;
  }
  const grupos = [];
  let diaAtual = null;
  for (const c of compromissos) {
    const chave = chaveDiaSP(c.inicio);
    if (chave !== diaAtual) {
      grupos.push({ chave, itens: [] });
      diaAtual = chave;
    }
    grupos[grupos.length - 1].itens.push(c);
  }
  return (
    <div className="flex flex-col gap-4">
      {grupos.map((g) => (
        <div key={g.chave}>
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
            {new Date(`${g.chave}T12:00:00-03:00`).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' })}
          </p>
          <div className="flex flex-col gap-2">
            {g.itens.map((c) => (
              <CompromissoCard key={c.linkId} compromisso={c} parlamentares={parlamentares} captacoes={captacoes} esfera={esfera} updateCompromisso={updateCompromisso} removeCompromisso={removeCompromisso} addEvento={addEvento} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function PainelDia({ painel, lista, esfera, parlamentares, captacoes, updateCompromisso, removeCompromisso, addEvento, onFechar, onNovoNesseDia, onSalvarNovo }) {
  const dataLegivel = new Date(`${painel.data}T12:00:00-03:00`).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold capitalize text-slate-700 dark:text-slate-200">{dataLegivel}</p>
        <button type="button" onClick={onFechar} className="text-slate-400 hover:text-slate-700 dark:hover:text-white"><LuX className="h-4 w-4" /></button>
      </div>
      {painel.tipo === 'criar' ? (
        <div className="mt-3">
          <FormularioAgenda
            inicial={agendaVazia(esfera, painel.data)}
            parlamentares={parlamentares}
            captacoes={captacoes}
            textoBotao="Cadastrar"
            onCancelar={onFechar}
            onSalvar={onSalvarNovo}
          />
        </div>
      ) : (
        <div className="mt-3 flex flex-col gap-2">
          {lista.map((c) => (
            <CompromissoCard key={c.linkId} compromisso={c} parlamentares={parlamentares} captacoes={captacoes} esfera={esfera} updateCompromisso={updateCompromisso} removeCompromisso={removeCompromisso} addEvento={addEvento} />
          ))}
          <button type="button" onClick={onNovoNesseDia} className={`${btnGhost} mt-1 self-start`}>
            <span className="flex items-center gap-1.5"><LuPlus className="h-3.5 w-3.5" /> Novo compromisso nesse dia</span>
          </button>
        </div>
      )}
    </div>
  );
}

// "Colocar no meu celular": link de assinatura (iPhone/Google Agenda) + trocar link. Se a Edge
// Function ainda não estiver publicada, avisa sem quebrar a tela (ver item 6-d do pedido).
function PainelCelular({ esfera, onFechar }) {
  const { loading, erro, link, trocarLink, tentarDeNovo } = useAgendaLink();
  const [copiado, setCopiado] = useState(false);
  const [confirmarTroca, setConfirmarTroca] = useState(false);
  const [trocando, setTrocando] = useState(false);
  const [statusFuncao, setStatusFuncao] = useState('verificando'); // 'ok' | 'nao-configurado' | 'verificando'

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
    } catch (err) {
      alert(err.message || 'Falha ao trocar o link. Tente novamente.');
    } finally {
      setTrocando(false);
    }
  }

  return (
    <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between">
        <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-700 dark:text-slate-200"><LuSmartphone className="h-4 w-4" /> Colocar no meu celular</p>
        <button type="button" onClick={onFechar} className="text-slate-400 hover:text-slate-700 dark:hover:text-white"><LuX className="h-4 w-4" /></button>
      </div>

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
              className={btnGhost}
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
                <button type="button" disabled={trocando} onClick={confirmarTrocaLink} className={btnPrimary}>{trocando ? 'Trocando...' : 'Sim, trocar'}</button>
                <button type="button" onClick={() => setConfirmarTroca(false)} className={btnGhost}>Cancelar</button>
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
