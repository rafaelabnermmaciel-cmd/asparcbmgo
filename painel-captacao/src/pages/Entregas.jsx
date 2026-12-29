import { useEffect, useMemo, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { LuTruck, LuPlus, LuTrash2, LuPencil, LuX, LuLock } from 'react-icons/lu';
import {
  useEntregas, useParlamentaresGO, useQuarteis, useCaptacoes,
  filtrarParlamentaresPorEsfera, fichasComEsseNome, resolverFichaPorAno, pessoasPresentes, SITUACOES_ENTREGA,
  tituloEntrega, cidadeEntrega, juntarPartes, normalizarBusca, chaveDiaSP, fmtDataBR,
} from '../lib/data.js';
import { useAuthContext } from '../lib/auth.js';
import { useFiltrosComOrigem, useRolagemPersistente } from '../lib/persistencia.js';
import { inputClass, labelClass, btnPrimary, btnGhost, fmtR, SeiBadge } from '../components/CaptacaoForm.jsx';
import FileField from '../components/FileField.jsx';
import ScrollReveal from '../components/ScrollReveal.jsx';
import EmptyState from '../components/EmptyState.jsx';
import StatCard from '../components/StatCard.jsx';
import { mostrarToast, avisoSalvoNaAgenda } from '../components/Toast.jsx';
import InfoDica from '../components/InfoDica.jsx';
import OndeConferir from '../components/OndeConferir.jsx';
import { confirmar } from '../components/ConfirmDialog.jsx';
import CampoTextoBase from '../components/CampoTextoBase.jsx';
import { avisarColchetes } from '../components/AvisoColchetes.jsx';
import { templateBrutoEntrega, preencherTemplate, verificarAntesDeSalvar } from '../lib/textoBase.js';

// Mesma ideia de valoresDaFicha (lib/textoBase.js), mas a partir do estado bruto do formulário
// de entrega, cujos nomes de campo são próprios (cidade, valor, sem contrato).
function valoresDaFichaEntrega(valores, quarteis) {
  const quartel = quarteis.find((q) => q.id === valores.quartelId);
  return {
    parlamentar: valores.parlamentarNome || '',
    objeto: valores.objeto || '',
    quartel: quartel?.nome || '',
    cidade: valores.cidade || '',
    valor: valores.valor ? fmtR(Number(valores.valor)) : '',
    sei: valores.processoSei || '',
    contrato: '',
    ano: valores.anoLoa ? String(valores.anoLoa) : '',
  };
}

const OBJETOS_COMUNS = ['Viatura', 'UR', 'ABTS', 'ABTF', 'ASA', 'ACF', 'ATP', 'Equipamento', 'Obra'];
const OUTRO = '__outro__';

function corSituacao(s) {
  if (s === 'Realizada') return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300';
  if (s === 'Planejada') return 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300';
  return 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'; // Pendente
}

const VAZIO = {
  prefixo: '', objeto: '', parlamentarNome: '', parlamentarKey: '', quartelId: '', situacao: 'Pendente',
  dia: '', cidade: '', anoLoa: String(new Date().getFullYear()), valor: '', observacoes: '', observacoesTocada: false, processoSei: '', presentes: [], anexos: [],
  captacaoId: '',
};

function entregaParaForm(e) {
  const situacao = e.situacao || 'Pendente';
  return {
    prefixo: e.prefixo || '', objeto: e.objeto || '', parlamentarNome: e.parlamentar_nome || '', parlamentarKey: e.parlamentar_key || '',
    quartelId: e.quartel_id || '', situacao,
    dia: (situacao === 'Realizada' ? e.data_cerimonia : e.data_chegada) || '',
    cidade: e.local_cerimonia || '', anoLoa: e.ano_loa || '', valor: e.valor || '', observacoes: e.observacoes || '', observacoesTocada: !!e.observacoes,
    processoSei: e.processo_sei || '', presentes: pessoasPresentes(e), anexos: e.anexos || [],
    captacaoId: e.captacao_id ? String(e.captacao_id) : '',
  };
}

function formParaLinha(f) {
  const linha = {
    prefixo: f.prefixo.trim(),
    objeto: f.objeto.trim(),
    parlamentar_key: f.parlamentarKey,
    parlamentar_nome: f.parlamentarNome,
    quartel_id: f.quartelId || null,
    situacao: f.situacao,
    local_cerimonia: f.cidade,
    ano_loa: f.anoLoa ? Number(f.anoLoa) : null,
    valor: f.valor ? Number(f.valor) : 0,
    observacoes: f.observacoes,
    processo_sei: f.processoSei.trim(),
    // Lista de presentes (nome+função) vai como JSON dentro da própria coluna "participantes"
    // que já existia — não precisa de coluna nova no banco (ver pessoasPresentes em lib/data.js).
    participantes: JSON.stringify(f.presentes.filter((p) => p.nome.trim())),
    anexos: f.anexos,
    captacao_id: f.captacaoId || null,
  };
  if (f.situacao === 'Realizada') linha.data_cerimonia = f.dia || null;
  else if (f.situacao === 'Planejada') linha.data_chegada = f.dia || null;
  return linha;
}

function EditorPresentes({ lista, onChange }) {
  function add() { onChange([...lista, { nome: '', funcao: '' }]); }
  function set(i, campo, valor) { onChange(lista.map((p, idx) => (idx === i ? { ...p, [campo]: valor } : p))); }
  function remover(i) { onChange(lista.filter((_, idx) => idx !== i)); }
  return (
    <div className="flex flex-col gap-2">
      {lista.map((p, i) => (
        <div key={i} className="flex gap-2">
          <input className={inputClass} value={p.nome} onChange={(e) => set(i, 'nome', e.target.value)} placeholder="Nome" />
          <input className={inputClass} value={p.funcao} onChange={(e) => set(i, 'funcao', e.target.value)} placeholder="Função (ex: comandante, parlamentar...)" />
          <button type="button" onClick={() => remover(i)} className="shrink-0 text-slate-400 hover:text-red-600"><LuX className="h-4 w-4" /></button>
        </div>
      ))}
      <button type="button" onClick={add} className={`self-start flex items-center gap-1 ${btnGhost}`}><LuPlus className="h-3 w-3" /> Adicionar pessoa</button>
    </div>
  );
}

function EntregaForm({ valores, onChange, parlamentares, quarteis, captacoes, quartelFixoId, onCancelar, onSalvar }) {
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState(null);
  const [parlamentarManual, setParlamentarManual] = useState(!valores.parlamentarKey && !!valores.parlamentarNome);

  // Rótulo com cargo quando duas fichas dividem o mesmo nome (ex: Gustavo Gayer deputado e
  // senador) — grava sempre pela chave, nunca só pelo nome.
  const opcoesParlamentares = useMemo(() => {
    const porNome = new Map();
    parlamentares.forEach((p) => porNome.set(p.nome, (porNome.get(p.nome) || 0) + 1));
    return parlamentares
      .map((p) => ({ key: `${p.casa}:${p.id}`, label: porNome.get(p.nome) > 1 ? `${p.nome} (${p.cargo})` : p.nome }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [parlamentares]);

  function selecionarParlamentar(e) {
    const valor = e.target.value;
    if (valor === OUTRO) {
      setParlamentarManual(true);
      onChange('parlamentarKey', '');
      return;
    }
    setParlamentarManual(false);
    const p = parlamentares.find((x) => `${x.casa}:${x.id}` === valor);
    onChange('parlamentarKey', valor);
    onChange('parlamentarNome', p?.nome || '');
  }

  // Até a LOA 2027 (mandato atual), grava na ficha de deputado; a partir de 2028 (próxima
  // legislatura), na de senador — só quando o nome tem mais de uma ficha (ex: Gustavo Gayer).
  useEffect(() => {
    if (!valores.parlamentarNome) return;
    const fichas = fichasComEsseNome(parlamentares, valores.parlamentarNome);
    if (fichas.length <= 1) return;
    const certa = resolverFichaPorAno(fichas, valores.anoLoa);
    const chaveCerta = `${certa.casa}:${certa.id}`;
    if (chaveCerta !== valores.parlamentarKey) onChange('parlamentarKey', chaveCerta);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valores.anoLoa, valores.parlamentarNome]);

  const captacoesPossiveis = useMemo(
    () => (valores.parlamentarKey ? captacoes.filter((c) => c.parlamentarKey === valores.parlamentarKey) : []),
    [valores.parlamentarKey, captacoes]
  );

  async function salvar() {
    setErro(null);
    if (!valores.objeto.trim() || !(valores.parlamentarKey || valores.parlamentarNome.trim()) || !valores.situacao) {
      setErro('Preencha objeto, parlamentar e situação.');
      return;
    }
    if (!valores.anoLoa) {
      setErro('Selecione o ano da LOA.');
      return;
    }
    setSalvando(true);
    try {
      await onSalvar();
    } catch (err) {
      setErro(err.message || 'Falha ao salvar. Tente novamente.');
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="mt-3 grid grid-cols-1 gap-3 rounded-xl border border-slate-100 p-3 dark:border-slate-800 sm:grid-cols-2">
      <div>
        <p className={labelClass}>Objeto *</p>
        <input className={inputClass} list="objetos-comuns" value={valores.objeto} onChange={(e) => onChange('objeto', e.target.value)} placeholder="Ex: viatura, UR, ABTS..." />
        <datalist id="objetos-comuns">{OBJETOS_COMUNS.map((o) => <option key={o} value={o} />)}</datalist>
      </div>
      <div>
        <p className={labelClass}>Prefixo / identificação</p>
        <input className={inputClass} value={valores.prefixo} onChange={(e) => onChange('prefixo', e.target.value)} placeholder="Ex: ASA-303 (opcional)" />
      </div>
      <div className="sm:col-span-2">
        <p className={labelClass}>Parlamentar *</p>
        {!parlamentarManual ? (
          <select className={inputClass} value={valores.parlamentarKey} onChange={selecionarParlamentar}>
            <option value="">Selecione...</option>
            {opcoesParlamentares.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
            <option value={OUTRO}>Outro (digitar nome)</option>
          </select>
        ) : (
          <div className="flex gap-2">
            <input className={inputClass} value={valores.parlamentarNome} onChange={(e) => onChange('parlamentarNome', e.target.value)} placeholder="Nome do parlamentar" />
            <button type="button" onClick={() => setParlamentarManual(false)} className="shrink-0 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-500 hover:border-red-300 hover:text-red-600 dark:border-slate-700 dark:text-slate-400">
              Escolher da lista
            </button>
          </div>
        )}
      </div>
      <div>
        <p className={labelClass}>Quartel</p>
        <select className={inputClass} value={valores.quartelId} onChange={(e) => onChange('quartelId', e.target.value)} disabled={!!quartelFixoId}>
          <option value="">Nenhum</option>
          {quarteis.map((q) => <option key={q.id} value={q.id}>{q.nome} — {q.municipio}</option>)}
        </select>
      </div>
      <div>
        <p className={labelClass}>Cidade</p>
        <input className={inputClass} value={valores.cidade} onChange={(e) => onChange('cidade', e.target.value)} placeholder="Vem do quartel, mas pode editar" />
      </div>
      <div>
        <p className={labelClass}>Ano da LOA *</p>
        <input type="number" className={inputClass} value={valores.anoLoa} onChange={(e) => onChange('anoLoa', e.target.value)} placeholder="2027" />
      </div>
      <div>
        <p className={labelClass}>Situação *</p>
        <select className={inputClass} value={valores.situacao} onChange={(e) => onChange('situacao', e.target.value)}>
          {SITUACOES_ENTREGA.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>
      {valores.situacao !== 'Pendente' && (
        <div>
          <p className={labelClass}>Dia {valores.situacao === 'Realizada' && '*'}</p>
          <input type="date" className={inputClass} value={valores.dia} onChange={(e) => onChange('dia', e.target.value)} />
        </div>
      )}
      <div>
        <p className={labelClass}>Valor</p>
        <input type="number" className={inputClass} value={valores.valor} onChange={(e) => onChange('valor', e.target.value)} />
      </div>
      <div>
        <p className={labelClass}>Nº do processo SEI</p>
        <input className={inputClass} value={valores.processoSei} onChange={(e) => onChange('processoSei', e.target.value)} />
      </div>
      {captacoesPossiveis.length > 0 && (
        <div>
          <p className={labelClass}>Ligar a uma captação</p>
          <select className={inputClass} value={valores.captacaoId} onChange={(e) => onChange('captacaoId', e.target.value)}>
            <option value="">Nenhuma</option>
            {captacoesPossiveis.map((c) => <option key={c.id} value={c.id}>{c.objeto} · {c.municipio || c.quartelNome}</option>)}
          </select>
        </div>
      )}
      <div className="sm:col-span-2">
        <p className={labelClass}>Presentes</p>
        <EditorPresentes lista={valores.presentes} onChange={(p) => onChange('presentes', p)} />
      </div>
      <div className="sm:col-span-2">
        <p className={labelClass}>Foto ou documento</p>
        <div className="mt-1">
          <FileField anexos={valores.anexos} onChange={(a) => onChange('anexos', a)} />
        </div>
      </div>
      <div className="sm:col-span-2">
        <CampoTextoBase
          label="Observações"
          rows={2}
          valor={valores.observacoes}
          tocado={valores.observacoesTocada}
          template={preencherTemplate(templateBrutoEntrega(valores.situacao), valoresDaFichaEntrega(valores, quarteis))}
          onMudar={(v, t) => { onChange('observacoes', v); onChange('observacoesTocada', t); }}
        />
      </div>
      <div className="flex gap-2 sm:col-span-2">
        <button type="button" disabled={salvando} onClick={salvar} className={btnPrimary}>{salvando ? 'Salvando...' : 'Salvar'}</button>
        <button type="button" onClick={onCancelar} className={btnGhost}>Cancelar</button>
      </div>
      {erro && <p className="text-xs text-red-600 sm:col-span-2">{erro}</p>}
    </div>
  );
}

export default function Entregas() {
  const { esfera } = useParams();
  const { tipo, quartelId: quartelDoMilitar } = useAuthContext();
  const { loading, entregas, addEntrega, updateEntrega, mudarSituacaoEntrega, removeEntrega } = useEntregas();
  const { parlamentares: todosParlamentares } = useParlamentaresGO();
  const { quarteis } = useQuarteis();
  const { captacoes } = useCaptacoes();
  const parlamentares = useMemo(() => filtrarParlamentaresPorEsfera(todosParlamentares, esfera), [todosParlamentares, esfera]);
  const nomePorKey = useMemo(() => new Map(parlamentares.map((p) => [`${p.casa}:${p.id}`, p])), [parlamentares]);

  // Filtros respeitam a origem da navegação (ver "quebrou" #2 do pedido): voltando de uma
  // ficha/destinação mantém; pelo menu zera tudo; por um link com filtro (ex: "Ver entregas"
  // com situação/busca) aplica só o que veio no link.
  const valorInicialFiltros = useMemo(() => ({ situacao: 'todas', ano: 'todos', busca: '' }), []);
  const [filtros, setFiltros] = useFiltrosComOrigem(`filtros:entregas:${esfera}`, valorInicialFiltros, {
    situacao: 'situacao', busca: 'busca',
  });
  const { situacao: situacaoFiltro, ano: anoFiltro, busca } = filtros;
  function setSituacaoFiltro(v) { setFiltros((f) => ({ ...f, situacao: v })); }
  function setAnoFiltro(v) { setFiltros((f) => ({ ...f, ano: v })); }
  function setBusca(v) { setFiltros((f) => ({ ...f, busca: v })); }
  function limparFiltros() { setFiltros(valorInicialFiltros); }
  const filtroAtivo = situacaoFiltro !== 'todas' || anoFiltro !== 'todos' || !!busca;

  useRolagemPersistente(`scroll:entregas:${esfera}`, !loading);

  const [cadastrando, setCadastrando] = useState(false);
  const [novo, setNovo] = useState(VAZIO);
  const [editandoId, setEditandoId] = useState(null);
  const [edicao, setEdicao] = useState(VAZIO);
  const [trocaSituacao, setTrocaSituacao] = useState(null); // { id, alvo, dia, presentes } — pedindo dia/presentes antes de confirmar

  const anosDisponiveis = useMemo(() => [...new Set(entregas.map((e) => e.ano_loa).filter(Boolean))].sort((a, b) => a - b), [entregas]);

  const ORDEM_SITUACAO = SITUACOES_ENTREGA; // Pendente, Planejada, Realizada
  // Dentro de cada situação, a ordem certa não é "criado em" (isso jogava entrega de 11/2026
  // depois da de 05/2025): realizada pela data da cerimônia, mais recente primeiro; planejada
  // pela data prevista, mais próxima primeiro; pendente por ano da LOA e depois pelo nome do
  // parlamentar. Sem data, vai pro fim do grupo.
  function compararEntregas(a, b) {
    const porSituacao = ORDEM_SITUACAO.indexOf(a.situacao) - ORDEM_SITUACAO.indexOf(b.situacao);
    if (porSituacao !== 0) return porSituacao;
    if (a.situacao === 'Realizada') {
      if (!a.data_cerimonia || !b.data_cerimonia) return (!a.data_cerimonia ? 1 : 0) - (!b.data_cerimonia ? 1 : 0);
      return b.data_cerimonia.localeCompare(a.data_cerimonia);
    }
    if (a.situacao === 'Planejada') {
      if (!a.data_chegada || !b.data_chegada) return (!a.data_chegada ? 1 : 0) - (!b.data_chegada ? 1 : 0);
      return a.data_chegada.localeCompare(b.data_chegada);
    }
    const porAno = (a.ano_loa || 0) - (b.ano_loa || 0);
    if (porAno !== 0) return porAno;
    return (a.parlamentar_nome || '').localeCompare(b.parlamentar_nome || '');
  }

  const filtradas = useMemo(() => {
    const term = normalizarBusca(busca);
    return entregas
      .filter((e) => anoFiltro === 'todos' || String(e.ano_loa) === anoFiltro)
      .filter((e) => situacaoFiltro === 'todas' || e.situacao === situacaoFiltro)
      .filter((e) => {
        if (!term) return true;
        const q = quarteis.find((x) => x.id === e.quartel_id);
        return normalizarBusca([e.parlamentar_nome, e.objeto, e.prefixo, e.local_cerimonia, q?.nome, q?.municipio, e.processo_sei].filter(Boolean).join(' ')).includes(term);
      })
      .sort(compararEntregas);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entregas, anoFiltro, situacaoFiltro, busca, quarteis]);

  const contadores = useMemo(() => {
    const m = Object.fromEntries(SITUACOES_ENTREGA.map((s) => [s, 0]));
    entregas.forEach((e) => { if (m[e.situacao] !== undefined) m[e.situacao] += 1; });
    return m;
  }, [entregas]);

  function campoDe(setValores) {
    return (campo, valor) => setValores((p) => ({ ...p, [campo]: valor }));
  }

  // Ver item 5 da correção da Agenda: entrega só entra lá com data_cerimonia (situação
  // Realizada com dia preenchido) — qualquer outro caso avisa que ainda não aparece. Link na
  // tela mais tempo (5s), pra dar de clicar.
  function avisarEntrega(dataCerimonia) {
    if (dataCerimonia) mostrarToast(avisoSalvoNaAgenda(esfera, dataCerimonia), 'sucesso', 5000);
    else mostrarToast('Sem data, ela não aparece na Agenda');
  }

  async function resolverObservacoes(valores) {
    const check = verificarAntesDeSalvar(valores.observacoes, valores.observacoesTocada, false);
    if (check.acao !== 'perguntar') return check.valor;
    const resultado = await avisarColchetes({ texto: valores.observacoes, rotulos: check.rotulos });
    return resultado;
  }

  async function salvarNova() {
    const observacoes = await resolverObservacoes(novo);
    if (observacoes === null) return;
    const linha = formParaLinha({ ...novo, observacoes });
    await addEntrega({ ...linha, origem: 'manual' });
    setNovo(VAZIO);
    setCadastrando(false);
    avisarEntrega(linha.data_cerimonia);
  }

  async function salvarEdicao() {
    const observacoes = await resolverObservacoes(edicao);
    if (observacoes === null) return;
    const linha = formParaLinha({ ...edicao, observacoes });
    await updateEntrega(editandoId, linha);
    setEditandoId(null);
    avisarEntrega(linha.data_cerimonia);
  }

  async function excluir(e) {
    if (!(await confirmar({ titulo: 'Excluir entrega', mensagem: `Remover a entrega "${e.objeto}"${e.prefixo ? ` (${e.prefixo})` : ''}?`, textoConfirmar: 'Excluir', perigo: true }))) return;
    try {
      await removeEntrega(e.id);
      mostrarToast('Excluído');
    } catch (err) {
      mostrarToast(err.message || 'Falha ao excluir.', 'erro');
    }
  }

  // Dia de hoje no fuso de São Paulo, não em UTC — à noite já virava o dia seguinte (ver item
  // 25 do pedido).
  function hojeSP() { return chaveDiaSP(new Date().toISOString()); }

  async function mudarSituacao(e, alvo) {
    if (alvo === 'Planejada' && !e.data_chegada) {
      setTrocaSituacao({ id: e.id, alvo, dia: hojeSP(), presentes: pessoasPresentes(e) });
      return;
    }
    if (alvo === 'Realizada' && (!e.data_cerimonia || pessoasPresentes(e).length === 0)) {
      setTrocaSituacao({ id: e.id, alvo, dia: e.data_cerimonia || hojeSP(), presentes: pessoasPresentes(e) });
      return;
    }
    await mudarSituacaoEntrega(e.id, alvo, hojeSP());
    avisarEntrega(e.data_cerimonia);
  }

  async function confirmarTroca() {
    const { id, alvo, dia, presentes } = trocaSituacao;
    if (alvo === 'Realizada' && presentes.length === 0) { mostrarToast('Informe ao menos uma pessoa presente.', 'erro'); return; }
    if (!dia) { mostrarToast('Informe o dia.', 'erro'); return; }
    const patch = { participantes: JSON.stringify(presentes.filter((p) => p.nome.trim())) };
    if (alvo === 'Planejada') patch.data_chegada = dia;
    if (alvo === 'Realizada') patch.data_cerimonia = dia;
    await updateEntrega(id, patch);
    await mudarSituacaoEntrega(id, alvo, dia);
    setTrocaSituacao(null);
    avisarEntrega(patch.data_cerimonia);
  }

  if (tipo === null) return null;
  // Entregas é administrada só pela assessoria parlamentar — militar não vê, nem pelo menu
  // nem digitando o endereço direto (ver item 6 do pedido).
  if (tipo !== 'assessoria') {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center px-4 py-16 text-center">
        <LuLock className="h-8 w-8 text-slate-300" />
        <h1 className="mt-3 text-lg font-semibold text-slate-900 dark:text-white">Área restrita à assessoria parlamentar</h1>
        <p className="mt-2 text-sm text-slate-400">As entregas são administradas só pela assessoria parlamentar.</p>
      </div>
    );
  }
  if (loading) return <div className="mx-auto max-w-6xl px-4 py-16 text-center text-sm text-slate-400">Carregando...</div>;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 pb-24 sm:px-6 lg:px-10 lg:pb-8">
      <ScrollReveal className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="flex items-center gap-2 text-2xl font-semibold text-slate-900 dark:text-white">
            <LuTruck className="h-5 w-5 shrink-0 text-red-500" /> Entregas
          </h1>
          <p className="mt-1 flex items-center gap-1 text-sm text-slate-400">
            Registro de entregas físicas.
            <InfoDica>
              Quando o bem (viatura, obra ou equipamento) chega de fato na unidade — separado da captação, não muda etapa nem soma no Dashboard de captação.
            </InfoDica>
          </p>
        </div>
        <button type="button" onClick={() => setCadastrando((v) => !v)} className={`${btnPrimary} min-h-[44px] shrink-0 whitespace-nowrap`}>
          <LuPlus className="mr-1 inline h-4 w-4" /> Cadastrar
        </button>
      </ScrollReveal>

      {cadastrando && (
        <ScrollReveal delay={0.02} className="mt-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <EntregaForm
            valores={novo}
            onChange={campoDe(setNovo)}
            parlamentares={parlamentares}
            quarteis={quarteis}
            captacoes={captacoes}
            quartelFixoId={tipo === 'militar' ? quartelDoMilitar : null}
            onCancelar={() => { setCadastrando(false); setNovo(VAZIO); }}
            onSalvar={salvarNova}
          />
        </ScrollReveal>
      )}

      <ScrollReveal delay={0.04} className="mt-5 grid grid-cols-3 gap-3">
        {SITUACOES_ENTREGA.map((s) => (
          <StatCard key={s} onClick={() => setSituacaoFiltro(situacaoFiltro === s ? 'todas' : s)} active={situacaoFiltro === s} dense valueSize="text-2xl" label={s} value={contadores[s]} />
        ))}
      </ScrollReveal>

      <ScrollReveal delay={0.06} className="mt-4 flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-medium uppercase tracking-wide text-slate-400">LOA</span>
        <button type="button" onClick={() => setAnoFiltro('todos')} className={`rounded-full px-3 py-1 text-xs font-medium ${anoFiltro === 'todos' ? 'bg-red-600 text-white' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>Todos</button>
        {anosDisponiveis.map((a) => (
          <button key={a} type="button" onClick={() => setAnoFiltro(String(a))} className={`rounded-full px-3 py-1 text-xs font-medium ${anoFiltro === String(a) ? 'bg-red-600 text-white' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>{a}</button>
        ))}
        <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar parlamentar, objeto, cidade, quartel ou SEI..." className="ml-auto min-w-[180px] flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 leading-5 text-sm text-slate-700 outline-none transition focus:border-red-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 sm:flex-none sm:max-w-xs" />
        {filtroAtivo && (
          <button type="button" onClick={limparFiltros} className="rounded-full border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-500 hover:border-red-300 hover:text-red-600 dark:border-slate-700 dark:text-slate-400">Limpar filtros</button>
        )}
      </ScrollReveal>

      <ScrollReveal delay={0.1} className="mt-6 flex flex-col gap-2">
        {filtradas.length ? (
          filtradas.map((e) => {
            const p = nomePorKey.get(e.parlamentar_key);
            const q = quarteis.find((x) => x.id === e.quartel_id);
            const destacar = e.situacao === 'Planejada';
            const captacaoLigada = e.captacao_id ? captacoes.find((c) => c.id === e.captacao_id) : null;
            const linkDestinacao = captacaoLigada
              ? (p ? `/${esfera}/parlamentares/${p.casa}/${p.id}?destinacao=cap-${captacaoLigada.id}` : `/${esfera}/destinacoes?busca=${encodeURIComponent(captacaoLigada.objeto)}`)
              : null;
            if (editandoId === e.id) {
              return (
                <div key={e.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                  <EntregaForm
                    valores={edicao}
                    onChange={campoDe(setEdicao)}
                    parlamentares={parlamentares}
                    quarteis={quarteis}
                    captacoes={captacoes}
                    quartelFixoId={tipo === 'militar' ? quartelDoMilitar : null}
                    onCancelar={() => setEditandoId(null)}
                    onSalvar={salvarEdicao}
                  />
                </div>
              );
            }
            const presentes = pessoasPresentes(e);
            return (
              <div key={e.id} className={`rounded-xl border p-4 shadow-sm dark:bg-slate-900 ${destacar ? 'border-amber-300 bg-amber-50/40 dark:border-amber-800 dark:bg-amber-500/5' : 'border-slate-200 bg-white dark:border-slate-800'}`}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{tituloEntrega(e)}</p>
                    {/* Quem destinou, quartel e valor — cada um com um "Não informado" próprio,
                        pra o cartão sempre responder quem destinou e pra qual quartel (ver item
                        5 do complemento), mesmo quando a entrega não está ligada a uma captação. */}
                    <p className="mt-0.5 text-xs text-slate-500">
                      {juntarPartes([
                        p?.nome || e.parlamentar_nome || captacaoLigada?.orgao || 'Quem destinou não informado',
                        q?.nome || 'Quartel não informado',
                        cidadeEntrega(e, q),
                        e.valor ? fmtR(e.valor) : null,
                      ])}
                    </p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium ${corSituacao(e.situacao)}`}>{e.situacao}</span>
                </div>
                {/* Data sempre aparece, mesmo sem valor — "Data não informada" pras 3 situações
                    (ver item 5 do complemento). */}
                <p className="mt-1 text-xs text-slate-400">
                  {e.situacao === 'Realizada' && (e.data_cerimonia ? `Realizada em ${fmtDataBR(e.data_cerimonia)}` : 'Data não informada')}
                  {e.situacao === 'Planejada' && (e.data_chegada ? `Planejada para ${fmtDataBR(e.data_chegada)}` : 'Data não informada')}
                  {e.situacao === 'Pendente' && 'Data não informada'}
                </p>
                {presentes.length > 0 && <p className="mt-0.5 text-xs text-slate-400">Presentes: {presentes.map((pp) => pp.funcao ? `${pp.nome} (${pp.funcao})` : pp.nome).join(', ')}</p>}
                {/* Sem destinação ligada, o SEI da própria entrega é a única fonte. Ligada, o
                    mesmo SEI já aparece em "Onde conferir" — não repete aqui (ver item 4 da
                    correção do Resumo). */}
                {!captacaoLigada && <SeiBadge processoSei={e.processo_sei} />}
                {e.observacoes && (
                  e.situacao === 'Pendente' ? (
                    <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">{e.observacoes}</p>
                  ) : (
                    <p className="mt-1 text-xs text-slate-500">{e.observacoes}</p>
                  )
                )}
                {linkDestinacao && <Link to={linkDestinacao} className="mt-1 inline-block text-xs font-medium text-red-600 hover:underline">Ver destinação →</Link>}
                {captacaoLigada && <OndeConferir captacao={captacaoLigada} />}
                {trocaSituacao?.id === e.id ? (
                  <div className="mt-2 flex flex-col gap-2 rounded-lg bg-slate-50 p-2 dark:bg-slate-800/60">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs text-slate-600 dark:text-slate-300">Dia:</span>
                      <input type="date" className={inputClass + ' max-w-[160px]'} value={trocaSituacao.dia} onChange={(ev) => setTrocaSituacao((p) => ({ ...p, dia: ev.target.value }))} />
                    </div>
                    {trocaSituacao.alvo === 'Realizada' && (
                      <div>
                        <p className="text-xs text-slate-600 dark:text-slate-300">Presentes:</p>
                        <EditorPresentes lista={trocaSituacao.presentes} onChange={(lista) => setTrocaSituacao((p) => ({ ...p, presentes: lista }))} />
                      </div>
                    )}
                    <div className="flex gap-2">
                      <button type="button" onClick={confirmarTroca} className={btnPrimary}>Confirmar</button>
                      <button type="button" onClick={() => setTrocaSituacao(null)} className="text-xs font-medium text-slate-400 hover:text-slate-600">Cancelar</button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className="text-[11px] text-slate-400">Mudar situação:</span>
                    {SITUACOES_ENTREGA.filter((s) => s !== e.situacao).map((s) => (
                      <button key={s} type="button" onClick={() => mudarSituacao(e, s)} className={btnGhost}>{s}</button>
                    ))}
                    <button type="button" onClick={() => { setEditandoId(e.id); setEdicao(entregaParaForm(e)); }} className={`flex items-center gap-1 ${btnGhost}`}><LuPencil className="h-3 w-3" /> Editar</button>
                    <button type="button" onClick={() => excluir(e)} title="Excluir" aria-label="Excluir" className="ml-auto flex h-11 w-11 items-center justify-center rounded-lg text-slate-400 transition hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10">
                      <LuTrash2 className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            );
          })
        ) : (
          <EmptyState title="Nenhuma entrega cadastrada" description="Cadastre a primeira com o botão acima." />
        )}
      </ScrollReveal>
    </div>
  );
}
