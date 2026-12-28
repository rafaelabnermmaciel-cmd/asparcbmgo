import { useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { LuTruck, LuPlus, LuTrash2, LuPencil } from 'react-icons/lu';
import { useEntregas, useParlamentaresGO, useQuarteis, useAssessores, useStakeholders, useCaptacoes, useDestinacoesLoa, filtrarParlamentaresPorEsfera, fichasComEsseNome, resolverFichaPorAno, SITUACOES_ENTREGA } from '../lib/data.js';
import { useAuthContext } from '../lib/auth.js';
import { inputClass, labelClass, btnPrimary, btnGhost, btnDanger, fmtR } from '../components/CaptacaoForm.jsx';
import FileField from '../components/FileField.jsx';
import ScrollReveal from '../components/ScrollReveal.jsx';
import EmptyState from '../components/EmptyState.jsx';
import StatCard from '../components/StatCard.jsx';

const OBJETOS_COMUNS = ['UR', 'ABTS', 'ABTF', 'ASA', 'ACF', 'ATP'];
const OUTRO = '__outro__';

function corSituacao(s) {
  if (s === 'Entregue em cerimônia') return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300';
  if (s === 'No quartel de destino') return 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300';
  return 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'; // Pronta
}

const VAZIO = {
  prefixo: '', objeto: '', parlamentarNome: '', parlamentarKey: '', quartelId: '', situacao: 'Pronta',
  dataChegada: '', dataCerimonia: '', localCerimonia: '', anoLoa: '', valor: '',
  observacoes: '', representanteTipo: '', representanteRef: '', representanteNome: '',
  comandantePresente: false, comandanteNome: '', participantes: '', anexos: [],
  captacaoId: '', destinacaoLoaId: '',
};

function entregaParaForm(e) {
  return {
    prefixo: e.prefixo || '', objeto: e.objeto || '', parlamentarNome: e.parlamentar_nome || '', parlamentarKey: e.parlamentar_key || '',
    quartelId: e.quartel_id || '', situacao: e.situacao || 'Pronta',
    dataChegada: e.data_chegada || '', dataCerimonia: e.data_cerimonia || '', localCerimonia: e.local_cerimonia || '',
    anoLoa: e.ano_loa || '', valor: e.valor || '', observacoes: e.observacoes || '',
    representanteTipo: e.representante_tipo || '', representanteRef: e.representante_ref || '', representanteNome: e.representante_nome || '',
    comandantePresente: e.comandante_presente || false, comandanteNome: e.comandante_nome || '', participantes: e.participantes || '',
    anexos: e.anexos || [], captacaoId: e.captacao_id ? String(e.captacao_id) : '', destinacaoLoaId: e.destinacao_loa_id ? String(e.destinacao_loa_id) : '',
  };
}

function formParaLinha(f) {
  return {
    prefixo: f.prefixo.trim(),
    objeto: f.objeto.trim(),
    parlamentar_key: f.parlamentarKey,
    parlamentar_nome: f.parlamentarNome,
    quartel_id: f.quartelId,
    situacao: f.situacao,
    data_chegada: f.dataChegada || null,
    data_cerimonia: f.dataCerimonia || null,
    local_cerimonia: f.localCerimonia,
    ano_loa: f.anoLoa ? Number(f.anoLoa) : null,
    valor: f.valor ? Number(f.valor) : 0,
    observacoes: f.observacoes,
    representante_tipo: f.representanteTipo,
    representante_ref: f.representanteRef,
    representante_nome: f.representanteNome,
    comandante_presente: f.comandantePresente,
    comandante_nome: f.comandanteNome,
    participantes: f.participantes,
    anexos: f.anexos,
    captacao_id: f.captacaoId || null,
    destinacao_loa_id: f.destinacaoLoaId || null,
  };
}

function EntregaForm({ valores, onChange, parlamentares, quarteis, assessores, stakeholders, captacoes, destinacoesLoa, quartelFixoId, onCancelar, onSalvar }) {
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

  const representantesPossiveis = useMemo(() => {
    if (!valores.parlamentarKey) return [];
    const doAssessor = assessores.filter((a) => a.parlamentar_key === valores.parlamentarKey).map((a) => ({ ref: `assessor:${a.id}`, nome: a.nome }));
    const doStakeholder = stakeholders.filter((s) => s.parlamentares_keys?.includes(valores.parlamentarKey)).map((s) => ({ ref: `stakeholder:${s.id}`, nome: s.nome }));
    return [...doAssessor, ...doStakeholder];
  }, [valores.parlamentarKey, assessores, stakeholders]);

  const captacoesPossiveis = useMemo(
    () => (valores.parlamentarKey ? captacoes.filter((c) => c.parlamentarKey === valores.parlamentarKey) : []),
    [valores.parlamentarKey, captacoes]
  );
  const destinacoesPossiveis = useMemo(
    () => (valores.parlamentarKey ? destinacoesLoa.filter((d) => d.parlamentar_key === valores.parlamentarKey) : []),
    [valores.parlamentarKey, destinacoesLoa]
  );

  async function salvar() {
    setErro(null);
    if (!valores.objeto.trim() || !valores.prefixo.trim() || !(valores.parlamentarKey || valores.parlamentarNome.trim()) || !valores.quartelId || !valores.situacao) {
      setErro('Preencha objeto, prefixo, parlamentar, unidade e situação.');
      return;
    }
    if (valores.situacao === 'Entregue em cerimônia' && !valores.dataCerimonia) {
      setErro('Informe a data da cerimônia.');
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
        <input className={inputClass} list="objetos-comuns" value={valores.objeto} onChange={(e) => onChange('objeto', e.target.value)} placeholder="Ex: UR, ABTS, ASA..." />
        <datalist id="objetos-comuns">{OBJETOS_COMUNS.map((o) => <option key={o} value={o} />)}</datalist>
      </div>
      <div>
        <p className={labelClass}>Prefixo / identificação *</p>
        <input className={inputClass} value={valores.prefixo} onChange={(e) => onChange('prefixo', e.target.value)} placeholder="Ex: ASA-303" />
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
        <p className={labelClass}>Unidade (o município vem junto) *</p>
        <select className={inputClass} value={valores.quartelId} onChange={(e) => onChange('quartelId', e.target.value)} disabled={!!quartelFixoId}>
          <option value="">Selecione...</option>
          {quarteis.map((q) => <option key={q.id} value={q.id}>{q.nome} — {q.municipio}</option>)}
        </select>
      </div>
      <div>
        <p className={labelClass}>Situação *</p>
        <select className={inputClass} value={valores.situacao} onChange={(e) => onChange('situacao', e.target.value)}>
          {SITUACOES_ENTREGA.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>
      <div>
        <p className={labelClass}>Ano da LOA</p>
        <input type="number" className={inputClass} value={valores.anoLoa} onChange={(e) => onChange('anoLoa', e.target.value)} placeholder="2027" />
      </div>
      <div>
        <p className={labelClass}>Data de chegada na unidade</p>
        <input type="date" className={inputClass} value={valores.dataChegada} onChange={(e) => onChange('dataChegada', e.target.value)} />
      </div>
      <div>
        <p className={labelClass}>Data da cerimônia {valores.situacao === 'Entregue em cerimônia' && '*'}</p>
        <input type="date" className={inputClass} value={valores.dataCerimonia} onChange={(e) => onChange('dataCerimonia', e.target.value)} />
      </div>
      <div>
        <p className={labelClass}>Local da cerimônia</p>
        <input className={inputClass} value={valores.localCerimonia} onChange={(e) => onChange('localCerimonia', e.target.value)} />
      </div>
      <div>
        <p className={labelClass}>Valor</p>
        <input type="number" className={inputClass} value={valores.valor} onChange={(e) => onChange('valor', e.target.value)} />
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
      {destinacoesPossiveis.length > 0 && (
        <div>
          <p className={labelClass}>Ligar a uma destinação da LOA</p>
          <select className={inputClass} value={valores.destinacaoLoaId} onChange={(e) => onChange('destinacaoLoaId', e.target.value)}>
            <option value="">Nenhuma</option>
            {destinacoesPossiveis.map((d) => <option key={d.id} value={d.id}>{d.objeto} · {d.municipio} (LOA {d.ano_loa})</option>)}
          </select>
        </div>
      )}
      <div className="sm:col-span-2">
        <p className={labelClass}>Quem representou o parlamentar</p>
        <div className="mt-1 flex flex-wrap gap-2">
          {['parlamentar', 'gabinete', 'ninguem'].map((tipo) => (
            <button key={tipo} type="button" onClick={() => onChange('representanteTipo', tipo)} className={`rounded-full border px-3 py-1 text-xs font-medium ${valores.representanteTipo === tipo ? 'border-red-400 bg-red-50 text-red-700 dark:border-red-700 dark:bg-red-500/10 dark:text-red-300' : 'border-slate-200 text-slate-500 dark:border-slate-700'}`}>
              {tipo === 'parlamentar' ? 'O próprio parlamentar' : tipo === 'gabinete' ? 'Representante do gabinete' : 'Ninguém do gabinete'}
            </button>
          ))}
        </div>
        {valores.representanteTipo === 'gabinete' && (
          representantesPossiveis.length > 0 ? (
            <select className={`${inputClass} mt-2`} value={valores.representanteRef} onChange={(e) => {
              const r = representantesPossiveis.find((x) => x.ref === e.target.value);
              onChange('representanteRef', e.target.value);
              onChange('representanteNome', r?.nome || '');
            }}>
              <option value="">Selecione...</option>
              {representantesPossiveis.map((r) => <option key={r.ref} value={r.ref}>{r.nome}</option>)}
            </select>
          ) : (
            <p className="mt-1 text-[11px] text-slate-400">Nenhum assessor/stakeholder cadastrado pra este parlamentar ainda.</p>
          )
        )}
      </div>
      <div className="flex items-center gap-2 sm:col-span-2">
        <input type="checkbox" id="comandante-presente" checked={valores.comandantePresente} onChange={(e) => onChange('comandantePresente', e.target.checked)} />
        <label htmlFor="comandante-presente" className="text-sm text-slate-600 dark:text-slate-300">Comandante da unidade presente</label>
      </div>
      {valores.comandantePresente && (
        <div className="sm:col-span-2">
          <p className={labelClass}>Nome de quem comandava na data</p>
          <input className={inputClass} value={valores.comandanteNome} onChange={(e) => onChange('comandanteNome', e.target.value)} placeholder="Ex: Cap Fulano de Tal" />
        </div>
      )}
      <div className="sm:col-span-2">
        <p className={labelClass}>Outros participantes</p>
        <input className={inputClass} value={valores.participantes} onChange={(e) => onChange('participantes', e.target.value)} />
      </div>
      <div className="sm:col-span-2">
        <p className={labelClass}>Foto ou documento</p>
        <div className="mt-1">
          <FileField anexos={valores.anexos} onChange={(a) => onChange('anexos', a)} />
        </div>
      </div>
      <div className="sm:col-span-2">
        <p className={labelClass}>Observações</p>
        <textarea rows={2} className={inputClass} value={valores.observacoes} onChange={(e) => onChange('observacoes', e.target.value)} />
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
  const [searchParams] = useSearchParams();
  const { tipo, quartelId: quartelDoMilitar } = useAuthContext();
  const { loading, entregas, addEntrega, updateEntrega, mudarSituacaoEntrega, removeEntrega } = useEntregas();
  const { parlamentares: todosParlamentares } = useParlamentaresGO();
  const { quarteis } = useQuarteis();
  const { assessores } = useAssessores();
  const { stakeholders } = useStakeholders();
  const { captacoes } = useCaptacoes();
  const { destinacoes } = useDestinacoesLoa();
  const parlamentares = useMemo(() => filtrarParlamentaresPorEsfera(todosParlamentares, esfera), [todosParlamentares, esfera]);
  const nomePorKey = useMemo(() => new Map(parlamentares.map((p) => [`${p.casa}:${p.id}`, p])), [parlamentares]);

  const [situacaoFiltro, setSituacaoFiltro] = useState(searchParams.get('situacao') || 'todas');
  const [anoFiltro, setAnoFiltro] = useState('todos');
  const [busca, setBusca] = useState('');
  const [cadastrando, setCadastrando] = useState(false);
  const [novo, setNovo] = useState(VAZIO);
  const [editandoId, setEditandoId] = useState(null);
  const [edicao, setEdicao] = useState(VAZIO);
  const [trocaCerimonia, setTrocaCerimonia] = useState(null); // { id, data } — pedindo a data ao marcar "Entregue em cerimônia"

  const anosDisponiveis = useMemo(() => [...new Set(entregas.map((e) => e.ano_loa).filter(Boolean))].sort((a, b) => b - a), [entregas]);

  const filtradas = useMemo(() => {
    const term = busca.trim().toLowerCase();
    return entregas
      .filter((e) => anoFiltro === 'todos' || String(e.ano_loa) === anoFiltro)
      .filter((e) => situacaoFiltro === 'todas' || e.situacao === situacaoFiltro)
      .filter((e) => !term || (e.parlamentar_nome || '').toLowerCase().includes(term) || (e.objeto || '').toLowerCase().includes(term) || (e.prefixo || '').toLowerCase().includes(term))
      .sort((a, b) => (b.criado_em || '').localeCompare(a.criado_em || ''));
  }, [entregas, anoFiltro, situacaoFiltro, busca]);

  const contadores = useMemo(() => {
    const m = Object.fromEntries(SITUACOES_ENTREGA.map((s) => [s, 0]));
    entregas.forEach((e) => { if (m[e.situacao] !== undefined) m[e.situacao] += 1; });
    return m;
  }, [entregas]);

  function campoDe(setValores) {
    return (campo, valor) => setValores((p) => ({ ...p, [campo]: valor }));
  }

  async function salvarNova() {
    await addEntrega({ ...formParaLinha(novo), origem: 'manual' });
    setNovo(VAZIO);
    setCadastrando(false);
  }

  async function salvarEdicao() {
    await updateEntrega(editandoId, formParaLinha(edicao));
    setEditandoId(null);
  }

  async function excluir(e) {
    if (!confirm(`Remover a entrega "${e.prefixo}"?`)) return;
    try { await removeEntrega(e.id); } catch (err) { alert(err.message || 'Falha ao excluir.'); }
  }

  async function mudarSituacao(e, s) {
    if (s === 'Entregue em cerimônia') {
      setTrocaCerimonia({ id: e.id, data: e.data_cerimonia || new Date().toISOString().slice(0, 10) });
      return;
    }
    await mudarSituacaoEntrega(e.id, s, new Date().toISOString().slice(0, 10));
  }

  async function confirmarCerimonia() {
    if (!trocaCerimonia.data) return;
    await updateEntrega(trocaCerimonia.id, { data_cerimonia: trocaCerimonia.data });
    await mudarSituacaoEntrega(trocaCerimonia.id, 'Entregue em cerimônia', trocaCerimonia.data);
    setTrocaCerimonia(null);
  }

  if (tipo === null) return null;
  if (loading) return null;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 pb-24 sm:px-6 lg:px-10 lg:pb-8">
      <ScrollReveal className="flex items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold text-slate-900 dark:text-white">
            <LuTruck className="h-5 w-5 text-red-500" /> Entregas
          </h1>
          <p className="mt-1 text-sm text-slate-400">Quando o bem chega de fato na unidade — separado da captação, não muda etapa nem soma no Dashboard de captação.</p>
        </div>
        <button type="button" onClick={() => setCadastrando((v) => !v)} className={btnPrimary}>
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
            assessores={assessores}
            stakeholders={stakeholders}
            captacoes={captacoes}
            destinacoesLoa={destinacoes}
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
        <span className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Ano</span>
        <button type="button" onClick={() => setAnoFiltro('todos')} className={`rounded-full px-3 py-1 text-xs font-medium ${anoFiltro === 'todos' ? 'bg-red-600 text-white' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>Todos</button>
        {anosDisponiveis.map((a) => (
          <button key={a} type="button" onClick={() => setAnoFiltro(String(a))} className={`rounded-full px-3 py-1 text-xs font-medium ${anoFiltro === String(a) ? 'bg-red-600 text-white' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>{a}</button>
        ))}
        <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar parlamentar, objeto ou prefixo..." className="ml-auto min-w-[180px] flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700 outline-none transition focus:border-red-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 sm:flex-none sm:max-w-xs" />
      </ScrollReveal>

      <ScrollReveal delay={0.1} className="mt-6 flex flex-col gap-2">
        {filtradas.length ? (
          filtradas.map((e) => {
            const p = nomePorKey.get(e.parlamentar_key);
            const q = quarteis.find((x) => x.id === e.quartel_id);
            const destacar = e.situacao === 'No quartel de destino';
            if (editandoId === e.id) {
              return (
                <div key={e.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                  <EntregaForm
                    valores={edicao}
                    onChange={campoDe(setEdicao)}
                    parlamentares={parlamentares}
                    quarteis={quarteis}
                    assessores={assessores}
                    stakeholders={stakeholders}
                    captacoes={captacoes}
                    destinacoesLoa={destinacoes}
                    quartelFixoId={tipo === 'militar' ? quartelDoMilitar : null}
                    onCancelar={() => setEditandoId(null)}
                    onSalvar={salvarEdicao}
                  />
                </div>
              );
            }
            return (
              <div key={e.id} className={`rounded-xl border p-4 shadow-sm dark:bg-slate-900 ${destacar ? 'border-amber-300 bg-amber-50/40 dark:border-amber-800 dark:bg-amber-500/5' : 'border-slate-200 bg-white dark:border-slate-800'}`}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{e.objeto} <span className="font-normal text-slate-400">· {e.prefixo}</span></p>
                    <p className="mt-0.5 text-xs text-slate-500">{p?.nome || e.parlamentar_nome} · {q ? `${q.nome} — ${q.municipio}` : '—'}{e.valor ? ` · ${fmtR(e.valor)}` : ''}</p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium ${corSituacao(e.situacao)}`}>{e.situacao}</span>
                </div>
                {e.data_cerimonia && <p className="mt-1 text-xs text-slate-400">Cerimônia em {new Date(`${e.data_cerimonia}T00:00:00`).toLocaleDateString('pt-BR')}{e.local_cerimonia ? ` — ${e.local_cerimonia}` : ''}</p>}
                {e.representante_nome && <p className="mt-0.5 text-xs text-slate-400">Representado por: {e.representante_nome}</p>}
                {e.comandante_presente && e.comandante_nome && <p className="mt-0.5 text-xs text-slate-400">Comandante presente: {e.comandante_nome}</p>}
                {e.observacoes && <p className="mt-1 text-xs text-slate-500">{e.observacoes}</p>}
                {trocaCerimonia?.id === e.id ? (
                  <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 p-2 dark:bg-slate-800/60">
                    <span className="text-xs text-slate-600 dark:text-slate-300">Data da cerimônia:</span>
                    <input type="date" className={inputClass + ' max-w-[160px]'} value={trocaCerimonia.data} onChange={(ev) => setTrocaCerimonia((p) => ({ ...p, data: ev.target.value }))} />
                    <button type="button" onClick={confirmarCerimonia} className={btnPrimary}>Confirmar</button>
                    <button type="button" onClick={() => setTrocaCerimonia(null)} className="text-xs font-medium text-slate-400 hover:text-slate-600">Cancelar</button>
                  </div>
                ) : (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className="text-[11px] text-slate-400">Mudar situação:</span>
                    {SITUACOES_ENTREGA.filter((s) => s !== e.situacao).map((s) => (
                      <button key={s} type="button" onClick={() => mudarSituacao(e, s)} className={btnGhost}>{s}</button>
                    ))}
                    <button type="button" onClick={() => { setEditandoId(e.id); setEdicao(entregaParaForm(e)); }} className={`flex items-center gap-1 ${btnGhost}`}><LuPencil className="h-3 w-3" /> Editar</button>
                    <button type="button" onClick={() => excluir(e)} className={`ml-auto flex items-center gap-1 ${btnDanger}`}><LuTrash2 className="h-3 w-3" /> Excluir</button>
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
