import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { LuBanknote, LuUserRound, LuPencil, LuTrash2, LuInstagram, LuTriangleAlert, LuArrowUpRight, LuLandmark, LuCalendarDays, LuPlus, LuCake } from 'react-icons/lu';
import {
  useParlamentaresGO, useResultadosEleitorais, useComissoesGO, useStakeholders, useAssessores, useQuarteis, useMilitares, useCaptacoes, useEventos, useEntregas, useAgenda,
  compromissosUnificados, separarProximosEAnteriores, aniversarioDoParlamentar, useAniversariosParlamentares, aniversarioViaRpc, diaEMesPorExtenso, diasAteProximoAniversario, chaveDiaSP, tituloEntrega, initials, esferaDoCasa, STATUS_CAPTACAO, ehAssessorDeGoiania,
} from '../lib/data.js';
import { useAuthContext } from '../lib/auth.js';
import ScrollReveal from '../components/ScrollReveal.jsx';
import EmptyState from '../components/EmptyState.jsx';
import { inputClass, labelClass, btnPrimary, btnGhost, btnDanger, CopyButton, SeiBadge } from '../components/CaptacaoForm.jsx';
import { formatarTelefone, BotoesTelefone } from '../components/Telefone.jsx';
import { FormularioStakeholder } from '../components/StakeholderForm.jsx';
import { agendaVazia, ModalCompromisso } from '../components/AgendaForm.jsx';
import CaptacaoCard from '../components/CaptacaoCard.jsx';
import CompromissoCard from '../components/CompromissoCard.jsx';
import { mostrarToast } from '../components/Toast.jsx';
import { confirmar } from '../components/ConfirmDialog.jsx';
import CampoTextoBase from '../components/CampoTextoBase.jsx';
import { avisarColchetes } from '../components/AvisoColchetes.jsx';
import { TEMPLATE_ASSESSOR, verificarAntesDeSalvar } from '../lib/textoBase.js';

function InfoRow({ label, value, copyable }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">{label}</p>
      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
        <p className="break-words text-sm font-medium text-slate-700 dark:text-slate-200">{value || '—'}</p>
        {copyable && value && <CopyButton value={value} />}
      </div>
    </div>
  );
}

// "Aniversário: 26 de abril" — só dia/mês, sem ano nem idade (ver item 27). Destaca no dia e
// avisa a contagem regressiva nos 7 dias antes (item 29), lido do compromisso tipo
// "Aniversário" ligado na Agenda (item 28 — nunca uma data fixa no código).
function AniversarioLinha({ compromisso }) {
  const dias = diasAteProximoAniversario(compromisso.inicio);
  return (
    <p className="mt-1.5 flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400">
      <LuCake className="h-4 w-4 shrink-0 text-red-500" />
      Aniversário: {diaEMesPorExtenso(compromisso.inicio)}
      {dias === 0 && <span className="rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-semibold text-white">Hoje é aniversário</span>}
      {dias !== null && dias > 0 && dias <= 7 && <span className="text-xs text-red-500">faltam {dias} dia{dias > 1 ? 's' : ''}</span>}
    </p>
  );
}

function TopMunicipios({ lista }) {
  if (!lista?.length) return null;
  const max = lista[0].votos || 1;
  return (
    <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
      <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Top 10 municípios em votos</p>
      <div className="mt-3 grid grid-cols-1 gap-x-6 gap-y-2.5 sm:grid-cols-2">
        {lista.map((m, i) => {
          const pct = Math.max(6, (m.votos / max) * 100);
          return (
            <div key={m.municipio} className="flex items-center gap-3">
              <span className="w-4 shrink-0 text-right text-xs font-semibold text-slate-400">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-xs font-medium text-slate-700 dark:text-slate-200">{m.municipio}</span>
                  <span className="shrink-0 text-xs text-slate-400">{m.votos.toLocaleString('pt-BR')}</span>
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800">
                  <div className="h-1.5 rounded-full bg-red-500" style={{ width: `${pct}%` }} />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// Cargo "Presidente"/"Vice-Presidente" ganha um badge diferente (vermelho cheio) — "Titular"/
// "Suplente" ficam num badge neutro. Comissões já vêm ordenadas com presidências primeiro (ver
// scripts/gerar-comissoes.js).
function badgeCargoComissao(cargo) {
  if (/presidente/i.test(cargo || '')) return 'bg-red-600 text-white';
  return 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300';
}

// "Coordenadora" + "Titular" na mesma comissão viram uma linha só, "Coordenadora e titular"
// (ver item 17 do pedido) — nunca duas linhas repetindo nome/sigla.
function juntarCargos(cargos) {
  const unicos = [...new Set(cargos)];
  if (unicos.length <= 1) return unicos[0] || '';
  return `${unicos.slice(0, -1).join(', ')} e ${unicos[unicos.length - 1].toLowerCase()}`;
}

function Comissoes({ lista }) {
  const [mostrarTodas, setMostrarTodas] = useState(false);
  if (!lista?.length) return null;

  const agrupadas = [];
  const porChave = new Map();
  for (const c of lista) {
    const chave = `${c.nome}|${c.sigla || ''}`;
    const grupo = porChave.get(chave);
    if (grupo) grupo.cargos.push(c.cargo);
    else {
      const novo = { nome: c.nome, sigla: c.sigla, cargos: [c.cargo] };
      porChave.set(chave, novo);
      agrupadas.push(novo);
    }
  }
  const visiveis = mostrarTodas ? agrupadas : agrupadas.slice(0, 5);

  return (
    <ScrollReveal delay={0.07} className="mt-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <p className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
        <LuLandmark className="h-4 w-4 text-red-500" /> Comissões
      </p>
      <div className="mt-3 flex flex-col gap-2">
        {visiveis.map((c, i) => (
          <div key={`${c.sigla}-${c.nome}-${i}`} className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 p-3 dark:border-slate-800">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">{c.nome}</p>
              {c.sigla && <p className="text-xs text-slate-400">{c.sigla}</p>}
            </div>
            <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium ${badgeCargoComissao(c.cargos[0])}`}>{juntarCargos(c.cargos)}</span>
          </div>
        ))}
      </div>
      {agrupadas.length > 5 && (
        <button type="button" onClick={() => setMostrarTodas((v) => !v)} className="mt-3 text-xs font-medium text-red-600 hover:underline">
          {mostrarTodas ? '− Mostrar menos' : `Ver todas (${agrupadas.length})`}
        </button>
      )}
    </ScrollReveal>
  );
}

const ASSESSOR_VAZIO = { nome: '', cargo: '', telefone: '', observacoes: '', observacoesTocada: false };

function CamposAssessor({ valores, onChange }) {
  return (
    <>
      <div>
        <p className={labelClass}>Nome *</p>
        <input className={inputClass} value={valores.nome} onChange={(e) => onChange('nome', e.target.value)} />
      </div>
      <div>
        <p className={labelClass}>Cargo</p>
        <input className={inputClass} value={valores.cargo} onChange={(e) => onChange('cargo', e.target.value)} placeholder="Ex: chefe de gabinete, assessor parlamentar..." />
      </div>
      <div>
        <p className={labelClass}>Telefone / WhatsApp</p>
        <input className={inputClass} value={valores.telefone} onChange={(e) => onChange('telefone', e.target.value)} />
      </div>
      <div className="sm:col-span-2">
        <CampoTextoBase
          label="Observações"
          rows={2}
          valor={valores.observacoes}
          tocado={valores.observacoesTocada}
          template={TEMPLATE_ASSESSOR}
          onMudar={(v, t) => { onChange('observacoes', v); onChange('observacoesTocada', t); }}
        />
      </div>
    </>
  );
}

function FormularioAssessor({ inicial, onSalvar, onCancelar, textoBotao = 'Salvar' }) {
  const [f, setF] = useState(inicial || ASSESSOR_VAZIO);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState(null);

  async function salvar() {
    setErro(null);
    if (!f.nome.trim()) { setErro('Informe o nome.'); return; }
    const checkObs = verificarAntesDeSalvar(f.observacoes, f.observacoesTocada, false);
    let observacoesFinal = f.observacoes;
    if (checkObs.acao === 'perguntar') {
      const resultado = await avisarColchetes({ texto: f.observacoes, rotulos: checkObs.rotulos });
      if (resultado === null) return;
      observacoesFinal = resultado;
    } else {
      observacoesFinal = checkObs.valor;
    }
    setSalvando(true);
    try {
      await onSalvar({ nome: f.nome.trim(), cargo: f.cargo.trim(), telefone: f.telefone.trim(), observacoes: observacoesFinal.trim() });
    } catch (err) {
      setErro(err.message || 'Falha ao salvar. Tente novamente.');
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <CamposAssessor valores={f} onChange={(k, v) => setF((prev) => ({ ...prev, [k]: v }))} />
      {erro && <p className="sm:col-span-2 flex items-center gap-1.5 text-xs text-red-600"><LuTriangleAlert className="h-3.5 w-3.5" /> {erro}</p>}
      <div className="flex gap-2 sm:col-span-2">
        <button type="button" className={btnPrimary} disabled={salvando} onClick={salvar}>{salvando ? 'Salvando...' : textoBotao}</button>
        <button type="button" className={btnGhost} onClick={onCancelar}>Cancelar</button>
      </div>
    </div>
  );
}

// Nome/cargo/telefone de quem trabalha no gabinete do parlamentar — só assessoria parlamentar
// vê (RLS bloqueia militar até de ler, ver supabase/schema.sql); não vem de nenhuma fonte
// oficial, é digitado/importado manualmente aqui mesmo.
// Um cartão de assessor (visualização ou edição) — reaproveitado nos dois grupos (ver item 3
// da correção: "Gabinete em Brasília" e "Escritório em Goiânia"). Nunca muda o cargo de
// ninguém: o agrupamento é só de exibição, lido direto do cargo que já está gravado.
function CartaoAssessor({ a, editando, onComecarEdicao, onSalvarEdicao, onCancelarEdicao, onExcluir }) {
  if (editando) {
    return (
      <div className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
        <FormularioAssessor
          inicial={{ nome: a.nome, cargo: a.cargo, telefone: a.telefone, observacoes: a.observacoes, observacoesTocada: !!a.observacoes }}
          onCancelar={onCancelarEdicao}
          onSalvar={onSalvarEdicao}
        />
      </div>
    );
  }
  return (
    <div className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:gap-6">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">{a.nome}</p>
            {a.cargo && <p className="text-xs text-slate-400">{a.cargo}</p>}
          </div>
          {a.telefone && (
            <div className="flex items-center gap-2">
              <span className="text-sm text-slate-600 dark:text-slate-300">{formatarTelefone(a.telefone)}</span>
              <BotoesTelefone telefone={a.telefone} />
            </div>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button type="button" onClick={onComecarEdicao} title="Editar" aria-label="Editar" className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-red-600 dark:hover:bg-slate-800">
            <LuPencil className="h-4 w-4" />
          </button>
          <button type="button" onClick={onExcluir} title="Excluir" aria-label="Excluir" className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30">
            <LuTrash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
      {a.observacoes && <p className="mt-2 text-xs text-slate-400">{a.observacoes}</p>}
    </div>
  );
}

function Assessores({ lista, onAdicionar, onEditar, onExcluir, id }) {
  const [criando, setCriando] = useState(false);
  const [editandoId, setEditandoId] = useState(null);

  // Todo assessor é do gabinete em Brasília — só vira "Escritório em Goiânia" quando o cargo
  // cita Goiânia/Goiás como lugar de trabalho (ver REGRA da correção). Título do grupo só
  // aparece quando os dois grupos têm gente — um grupo só não precisa de título.
  const gabinete = lista.filter((a) => !ehAssessorDeGoiania(a.cargo));
  const goiania = lista.filter((a) => ehAssessorDeGoiania(a.cargo));
  const osDoisGrupos = gabinete.length > 0 && goiania.length > 0;

  function grupo(titulo, assessoresDoGrupo) {
    if (!assessoresDoGrupo.length) return null;
    return (
      <div className="flex flex-col gap-2">
        {osDoisGrupos && <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{titulo}</p>}
        {assessoresDoGrupo.map((a) => (
          <CartaoAssessor
            key={a.id}
            a={a}
            editando={editandoId === a.id}
            onComecarEdicao={() => setEditandoId(a.id)}
            onCancelarEdicao={() => setEditandoId(null)}
            onSalvarEdicao={async (payload) => { await onEditar(a.id, payload); setEditandoId(null); }}
            onExcluir={() => onExcluir(a)}
          />
        ))}
      </div>
    );
  }

  return (
    <ScrollReveal id={id} delay={0.06} className="mt-4 scroll-mt-20 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
          <LuUserRound className="h-4 w-4 text-red-500" /> Assessores de gabinete
        </p>
        {!criando && (
          <button type="button" onClick={() => setCriando(true)} className="text-xs font-medium text-red-600 hover:underline">+ Adicionar</button>
        )}
      </div>

      {criando && (
        <div className="mt-3 rounded-xl border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/40">
          <FormularioAssessor textoBotao="Cadastrar" onCancelar={() => setCriando(false)} onSalvar={async (payload) => { await onAdicionar(payload); setCriando(false); }} />
        </div>
      )}

      <div className="mt-3 flex flex-col gap-3">
        {grupo('Gabinete em Brasília', gabinete)}
        {grupo('Escritório em Goiânia', goiania)}
        {lista.length === 0 && !criando && (
          <p className="text-xs text-slate-400">Nenhum assessor cadastrado pra este parlamentar ainda.</p>
        )}
      </div>
    </ScrollReveal>
  );
}

const NOME_CASA = {
  senado: 'Senado Federal (Brasília/DF)',
  camara: 'Câmara dos Deputados (Brasília/DF)',
  alego: 'Assembleia Legislativa (Goiânia/GO)',
};

function formatGabinete(g) {
  if (!g) return null;
  const partes = [];
  if (g.numero) partes.push(`Gabinete ${g.numero}`);
  if (g.predio) partes.push(`Anexo ${g.predio}`);
  if (g.sala) partes.push(`Sala ${g.sala}`);
  if (g.andar) partes.push(`${g.andar}º andar`);
  return partes.length ? partes.join(' · ') : null;
}

export default function ParlamentarPerfil() {
  const { esfera, casa, id } = useParams();
  const [searchParams] = useSearchParams();
  // "cap-<id>" — a captação a abrir e rolar até o cartão certo (ver CaptacaoCard.jsx).
  const linkIdNaUrl = searchParams.get('destinacao');
  const capIdNaUrl = linkIdNaUrl?.startsWith('cap-') ? Number(linkIdNaUrl.slice(4)) : null;
  const { tipo, quartelId } = useAuthContext();
  const ehAssessoria = tipo === 'assessoria';
  const { loading, parlamentares } = useParlamentaresGO();
  const { resultados } = useResultadosEleitorais(2022);
  const { resultados: resultados2026 } = useResultadosEleitorais(2026);
  const { comissoes } = useComissoesGO();
  const { stakeholders, addStakeholder, updateStakeholder, removeStakeholder } = useStakeholders();
  const { assessores, addAssessor, updateAssessor, removeAssessor } = useAssessores();
  const { entregas } = useEntregas();
  const { quarteis } = useQuarteis();
  const { militares } = useMilitares();
  const { captacoes, updateCaptacao, removeCaptacao } = useCaptacoes();
  const { eventos, addEvento, updateEvento, removeEvento } = useEventos();

  const [editandoStakeholderId, setEditandoStakeholderId] = useState(null);
  const [destaqueLinkId, setDestaqueLinkId] = useState(linkIdNaUrl);
  const jaRolou = useRef(false);

  const encontrado = parlamentares.find((x) => x.casa === casa && String(x.id) === String(id));
  // Impede abrir, por exemplo, um deputado estadual pela URL de /federal/... — ele só existe
  // dentro da esfera que corresponde à sua casa.
  const p = encontrado && esferaDoCasa(encontrado.casa) === esfera ? encontrado : null;
  const parlamentarKey = `${casa}:${id}`;
  const eleicao = resultados[parlamentarKey] || null;
  const eleicao2026 = resultados2026[parlamentarKey] || null;
  const comissoesDoParlamentar = comissoes[parlamentarKey] || [];
  const stakeholdersDoParlamentar = useMemo(
    () => stakeholders.filter((s) => s.parlamentares_keys?.includes(parlamentarKey)),
    [stakeholders, parlamentarKey]
  );
  const assessoresDoParlamentar = useMemo(
    () => assessores.filter((a) => a.parlamentar_key === parlamentarKey),
    [assessores, parlamentarKey]
  );
  const captacoesDoParlamentar = useMemo(
    () => (p ? captacoes.filter((c) => (c.parlamentarKey ? c.parlamentarKey === parlamentarKey : c.parlamentarNome === p.nome)).sort((a, b) => STATUS_CAPTACAO.indexOf(b.status) - STATUS_CAPTACAO.indexOf(a.status)) : []),
    [captacoes, p, parlamentarKey]
  );
  const entregasDoParlamentar = useMemo(
    () => entregas.filter((e) => e.parlamentar_key === parlamentarKey).sort((a, b) => (b.criado_em || '').localeCompare(a.criado_em || '')),
    [entregas, parlamentarKey]
  );
  const { agenda, addCompromisso, updateCompromisso, removeCompromisso } = useAgenda();
  const agendaDaEsfera = useMemo(() => (ehAssessoria ? agenda.filter((a) => a.esfera === esfera) : []), [agenda, esfera, ehAssessoria]);
  const compromissosDoParlamentar = useMemo(
    () => compromissosUnificados(agendaDaEsfera, entregasDoParlamentar).filter((c) => c.parlamentaresKeys?.includes(parlamentarKey)),
    [agendaDaEsfera, entregasDoParlamentar, parlamentarKey]
  );
  const { proximos: proximosCompromissos, anteriores: anterioresCompromissos } = useMemo(
    () => separarProximosEAnteriores(compromissosDoParlamentar),
    [compromissosDoParlamentar]
  );
  // Militar não tem acesso à Agenda — o aniversário dele vem pela função
  // aniversarios_parlamentares() (só dia/mês, ver item 6 do pedido).
  const aniversariosRpc = useAniversariosParlamentares();
  const aniversario = useMemo(
    () => (ehAssessoria ? aniversarioDoParlamentar(agendaDaEsfera, parlamentarKey) : aniversarioViaRpc(aniversariosRpc, parlamentarKey)),
    [ehAssessoria, agendaDaEsfera, aniversariosRpc, parlamentarKey]
  );
  const [mostrarNovoCompromisso, setMostrarNovoCompromisso] = useState(false);
  const [mostrarAnteriores, setMostrarAnteriores] = useState(false);

  // Veio de um link de destinação (Dashboard/Destinações) — rola até o cartão certo assim que
  // ele existir na página (dados e fotos carregados), com um destaque temporário, e só uma vez
  // por visita (nunca atrapalha quem já está navegando na página manualmente).
  useEffect(() => {
    if (!linkIdNaUrl || jaRolou.current) return;
    const el = document.getElementById(linkIdNaUrl);
    if (!el) return; // tenta de novo quando captacoesDoParlamentar mudar
    jaRolou.current = true;
    const rolar = () => el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    // Dupla espera (frame + um tiquinho a mais) pra fotos/imagens ainda carregando não empurrarem
    // o layout e deixar o cartão escondido atrás do cabeçalho fixo.
    requestAnimationFrame(() => requestAnimationFrame(rolar));
    const retry = setTimeout(rolar, 400);
    setTimeout(() => setDestaqueLinkId(null), 2500);
    return () => clearTimeout(retry);
  }, [linkIdNaUrl, captacoesDoParlamentar]);

  async function excluirStakeholder(s) {
    if (!(await confirmar({ titulo: 'Excluir stakeholder', mensagem: `Excluir o stakeholder "${s.nome}"?`, textoConfirmar: 'Excluir', perigo: true }))) return;
    try {
      await removeStakeholder(s.id);
      mostrarToast('Excluído');
    } catch (err) {
      mostrarToast(err.message || 'Falha ao excluir. Tente novamente.', 'erro');
    }
  }

  async function excluirAssessor(a) {
    if (!(await confirmar({ titulo: 'Excluir assessor', mensagem: `Excluir o assessor "${a.nome}"?`, textoConfirmar: 'Excluir', perigo: true }))) return;
    try {
      await removeAssessor(a.id);
      mostrarToast('Excluído');
    } catch (err) {
      mostrarToast(err.message || 'Falha ao excluir. Tente novamente.', 'erro');
    }
  }

  // Rola até a seção pelo id, sem tocar na URL/hash (ver item 1 "quebrou" do pedido) — o
  // próprio scroll-mt-20 de cada seção já desconta o cabeçalho fixo.
  function rolarAte(id) {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  if (loading) return null;

  if (!p) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <EmptyState title="Parlamentar não encontrado" description="Os dados ainda não foram carregados, ou este parlamentar não faz parte da bancada de Goiás." />
        <Link to={`/${esfera}/parlamentares`} className="mt-4 inline-block text-sm text-red-600 hover:underline">← Voltar para Parlamentares</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 pb-24 sm:px-6 lg:px-10 lg:pb-8">
      <Link to={`/${esfera}/parlamentares`} className="text-xs text-slate-400 hover:text-red-600">← Parlamentares</Link>

      {p.aviso2026 && (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
          <LuTriangleAlert className="h-4 w-4 shrink-0" /> {p.aviso2026}
        </div>
      )}
      {p.notaEleicao2026 && (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
          <LuArrowUpRight className="h-4 w-4 shrink-0" /> {p.notaEleicao2026}
        </div>
      )}

      <ScrollReveal className="mt-4 flex flex-col items-start gap-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-900">
        {p.foto ? (
          <img src={p.foto} alt={p.nome} className="h-24 w-24 shrink-0 rounded-2xl object-cover" />
        ) : (
          <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl bg-red-50 text-2xl font-semibold text-red-600 dark:bg-red-500/10 dark:text-red-300">
            {initials(p.nome)}
          </div>
        )}
        <div className="min-w-0">
          <h1 className="text-xl font-semibold text-slate-900 dark:text-white">{p.nome}</h1>
          <p className="mt-1 text-sm text-slate-400">
            {p.cargo} · {p.partido || '—'} · {NOME_CASA[p.casa] || p.casa}
          </p>
          {aniversario && <AniversarioLinha compromisso={aniversario} />}
          {ehAssessoria && (
            <div className="mt-3 flex flex-wrap gap-2">
              {(p.urlCamara || p.urlSenado || p.urlAlego) && (
                <a href={p.urlCamara || p.urlSenado || p.urlAlego} target="_blank" rel="noopener noreferrer" className="inline-block rounded-full border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600 hover:border-red-300 hover:text-red-600 dark:border-slate-700 dark:text-slate-300">
                  Perfil oficial ↗
                </a>
              )}
              {p.instagram && (
                <a href={p.instagram} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600 hover:border-red-300 hover:text-red-600 dark:border-slate-700 dark:text-slate-300">
                  <LuInstagram className="h-3.5 w-3.5" /> Instagram ↗
                </a>
              )}
            </div>
          )}
          {/* Atalhos que rolam até a seção sem mexer na URL (um <a href="#..."> trocaria o hash
              da rota do HashRouter e jogaria pra tela de escolher esfera — ver item 1 "quebrou"). */}
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => rolarAte('destinacoes')} className="min-h-[32px] rounded-full border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600 hover:border-red-300 hover:text-red-600 dark:border-slate-700 dark:text-slate-300">Destinações</button>
            {ehAssessoria && entregasDoParlamentar.length > 0 && (
              <button type="button" onClick={() => rolarAte('entregas')} className="min-h-[32px] rounded-full border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600 hover:border-red-300 hover:text-red-600 dark:border-slate-700 dark:text-slate-300">Entregas</button>
            )}
            {ehAssessoria && (
              <button type="button" onClick={() => rolarAte('agenda')} className="min-h-[32px] rounded-full border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600 hover:border-red-300 hover:text-red-600 dark:border-slate-700 dark:text-slate-300">Agenda</button>
            )}
            {ehAssessoria && (
              <button type="button" onClick={() => rolarAte('assessores')} className="min-h-[32px] rounded-full border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600 hover:border-red-300 hover:text-red-600 dark:border-slate-700 dark:text-slate-300">Assessores</button>
            )}
          </div>
        </div>
      </ScrollReveal>

      {/* Gabinete é algo que o militar também precisa ver (ver item 6 do pedido) — não gated
          por ehAssessoria. */}
      <ScrollReveal delay={0.05} className="mt-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <p className="text-sm font-semibold text-slate-900 dark:text-white">Contato e localização do gabinete</p>
        <div className="mt-4 flex flex-col gap-5">
          <InfoRow label="E-mail" value={p.email} copyable />
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
            <InfoRow label="Telefone" value={p.telefone} copyable />
            {formatGabinete(p.gabinete) && <InfoRow label="Gabinete" value={formatGabinete(p.gabinete)} />}
            <InfoRow label="Situação" value={p.situacao} />
          </div>
        </div>
        {formatGabinete(p.proximoGabinete) && (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900 dark:bg-amber-500/5">
            <p className="text-xs font-semibold text-amber-800 dark:text-amber-400">
              Novo gabinete a partir de 01/02/2027: {formatGabinete(p.proximoGabinete)}
            </p>
            <p className="mt-1 text-xs text-amber-700/80 dark:text-amber-400/70">
              Telefone e e-mail ainda não divulgados — a Câmara/Senado só publica depois da posse.
            </p>
          </div>
        )}
      </ScrollReveal>

      <ScrollReveal id="destinacoes" delay={0.08} className="mt-4 scroll-mt-20 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <LuBanknote className="h-4 w-4 text-red-500" /> Destinações
          </p>
          <Link to={`/${esfera}/cadastro`} className="text-xs font-medium text-red-600 hover:underline">+ Cadastrar</Link>
        </div>
        {captacoesDoParlamentar.length ? (
          <div className="mt-3 flex flex-col gap-2">
            {captacoesDoParlamentar.map((c) => (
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
                captacoes={captacoes}
                addStakeholder={ehAssessoria ? addStakeholder : undefined}
                quartelFixoId={ehAssessoria ? null : quartelId}
                mostrarParlamentar={false}
                domId={`cap-${c.id}`}
                destaque={destaqueLinkId === `cap-${c.id}`}
                abertaInicial={capIdNaUrl === c.id}
                esfera={esfera}
                entregas={entregas}
                agenda={agendaDaEsfera}
                assessores={assessores}
              />
            ))}
          </div>
        ) : (
          <p className="mt-2 text-xs text-slate-400">Nenhuma captação cadastrada com este parlamentar ainda.</p>
        )}
      </ScrollReveal>

      {ehAssessoria && entregasDoParlamentar.length > 0 && (
        <ScrollReveal id="entregas" delay={0.1} className="mt-4 scroll-mt-20 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <p className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <LuLandmark className="h-4 w-4 text-red-500" /> Entregas
          </p>
          <div className="mt-3 flex flex-col gap-2">
            {entregasDoParlamentar.map((e) => (
              <div key={e.id} className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{tituloEntrega(e)}</p>
                  <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">{e.situacao}</span>
                </div>
                {e.data_cerimonia && <p className="mt-0.5 text-xs text-slate-500">Realizada em {new Date(`${e.data_cerimonia}T00:00:00`).toLocaleDateString('pt-BR')}</p>}
                <SeiBadge processoSei={e.processo_sei} />
                {e.captacao_id && <Link to={`/${esfera}/parlamentares/${casa}/${id}?destinacao=cap-${e.captacao_id}`} className="mt-1 block text-xs font-medium text-red-600 hover:underline">Ver destinação →</Link>}
              </div>
            ))}
          </div>
        </ScrollReveal>
      )}

      {ehAssessoria && (
        <ScrollReveal id="agenda" delay={0.12} className="mt-4 scroll-mt-20 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <LuCalendarDays className="h-4 w-4 text-red-500" /> Agenda
            </p>
            <button type="button" onClick={() => setMostrarNovoCompromisso((v) => !v)} className="flex items-center gap-1 text-xs font-medium text-red-600 hover:underline">
              <LuPlus className="h-3.5 w-3.5" /> Novo compromisso
            </button>
          </div>

          {mostrarNovoCompromisso && (
            <ModalCompromisso
              titulo="Novo compromisso"
              inicial={agendaVazia(esfera, chaveDiaSP(new Date().toISOString()), parlamentarKey)}
              parlamentares={parlamentares}
              captacoes={captacoes}
              textoBotao="Cadastrar"
              onFechar={() => setMostrarNovoCompromisso(false)}
              onSalvar={async (payload) => { await addCompromisso(payload); setMostrarNovoCompromisso(false); }}
            />
          )}

          {proximosCompromissos.length > 0 && (
            <div className="mt-3 flex flex-col gap-2">
              {proximosCompromissos.map((c) => (
                <CompromissoCard key={c.linkId} compromisso={c} parlamentares={parlamentares} captacoes={captacoes} esfera={esfera} updateCompromisso={updateCompromisso} removeCompromisso={removeCompromisso} addEvento={addEvento} />
              ))}
            </div>
          )}

          {anterioresCompromissos.length > 0 && (
            <div className="mt-3">
              <button type="button" onClick={() => setMostrarAnteriores((v) => !v)} className="text-xs font-medium text-slate-400 hover:text-red-600">
                {mostrarAnteriores ? '− Esconder' : `+ Ver ${anterioresCompromissos.length} anterior(es)`}
              </button>
              {mostrarAnteriores && (
                <div className="mt-2 flex flex-col gap-2">
                  {anterioresCompromissos.map((c) => (
                    <CompromissoCard key={c.linkId} compromisso={c} parlamentares={parlamentares} captacoes={captacoes} esfera={esfera} updateCompromisso={updateCompromisso} removeCompromisso={removeCompromisso} addEvento={addEvento} />
                  ))}
                </div>
              )}
            </div>
          )}
        </ScrollReveal>
      )}

      {ehAssessoria && (
        <Assessores
          id="assessores"
          lista={assessoresDoParlamentar}
          onAdicionar={(payload) => addAssessor({ ...payload, parlamentar_key: parlamentarKey })}
          onEditar={updateAssessor}
          onExcluir={excluirAssessor}
        />
      )}

      <ScrollReveal delay={0.17} className="mt-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <LuUserRound className="h-4 w-4 text-red-500" /> Stakeholders
          </p>
          <Link to={`/${esfera}/stakeholders`} className="text-xs font-medium text-red-600 hover:underline">+ Cadastrar</Link>
        </div>

        <div className="mt-4 flex flex-col gap-3">
          {stakeholdersDoParlamentar.map((s) =>
            editandoStakeholderId === s.id ? (
              <div key={s.id} className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
                <FormularioStakeholder
                  parlamentares={parlamentares}
                  inicial={{ nome: s.nome, cargo: s.cargo, telefone: s.telefone, projeto: s.projeto || '', observacoes: s.observacoes, observacoesTocada: !!s.observacoes, parlamentaresKeys: s.parlamentares_keys || [] }}
                  onCancelar={() => setEditandoStakeholderId(null)}
                  onSalvar={async (payload) => { await updateStakeholder(s.id, payload); setEditandoStakeholderId(null); }}
                />
              </div>
            ) : (
              <div key={s.id} className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
                <div className="flex items-start justify-between gap-2">
                  <div className="grid min-w-0 flex-1 grid-cols-1 gap-3 sm:grid-cols-3">
                    <InfoRow label="Nome" value={s.nome} />
                    <InfoRow label="Cargo / função" value={s.cargo} />
                    <InfoRow label="Telefone" value={s.telefone} copyable />
                    {s.projeto && <InfoRow label="Projeto / atuação" value={s.projeto} />}
                    {s.observacoes && <InfoRow label="Observações" value={s.observacoes} />}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button type="button" onClick={() => setEditandoStakeholderId(s.id)} className="flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-500 hover:border-red-300 hover:text-red-600 dark:border-slate-700 dark:text-slate-400">
                      <LuPencil className="h-3 w-3" /> Editar
                    </button>
                    <button type="button" onClick={() => excluirStakeholder(s)} className={`flex items-center gap-1 ${btnDanger}`}>
                      <LuTrash2 className="h-3 w-3" /> Excluir
                    </button>
                  </div>
                </div>
              </div>
            )
          )}

          {stakeholdersDoParlamentar.length === 0 && (
            <p className="text-xs text-slate-400">Ainda não há stakeholder vinculado a este parlamentar. Cadastre pela aba "Stakeholders" e marque este parlamentar na lista.</p>
          )}
        </div>
      </ScrollReveal>

      {ehAssessoria && <Comissoes lista={comissoesDoParlamentar} />}

      <ScrollReveal delay={0.2} className="mt-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <p className="text-sm font-semibold text-slate-900 dark:text-white">Votos recebidos na eleição de {eleicao?.ano || 2022}</p>
        {eleicao ? (
          <>
            <div className="mt-3 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              <InfoRow label="Ano" value={eleicao.ano} />
              <InfoRow label="Partido" value={eleicao.partido} />
              <InfoRow label="Votos nominais" value={eleicao.votosNominais?.toLocaleString('pt-BR')} />
              <InfoRow label="Cargo" value={eleicao.cargo} />
            </div>
            <TopMunicipios lista={eleicao.topMunicipios} />
          </>
        ) : (
          <p className="mt-2 text-xs text-slate-400">Sem dado eleitoral carregado ainda.</p>
        )}
      </ScrollReveal>

      {eleicao2026 && (
        <ScrollReveal delay={0.23} className="mt-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <p className="text-sm font-semibold text-slate-900 dark:text-white">Votos recebidos na eleição de 2026</p>
          <div className="mt-3 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <InfoRow label="Ano" value={eleicao2026.ano} />
            <InfoRow label="Partido" value={eleicao2026.partido} />
            <InfoRow label="Votos nominais" value={eleicao2026.votosNominais?.toLocaleString('pt-BR')} />
            <InfoRow label="Cargo" value={eleicao2026.cargo} />
          </div>
          <p className="mt-3 text-xs text-slate-400">
            {eleicao2026.eleito ? 'Eleito(a) em 2026.' : 'Concorreu em 2026, mas não foi eleito(a).'}
          </p>
          <TopMunicipios lista={eleicao2026.topMunicipios} />
        </ScrollReveal>
      )}
    </div>
  );
}
