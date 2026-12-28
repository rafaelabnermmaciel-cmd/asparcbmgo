import { useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { LuTruck, LuPlus, LuTrash2, LuPencil } from 'react-icons/lu';
import { useEntregas, useParlamentaresGO, useQuarteis, useAssessores, useStakeholders, filtrarParlamentaresPorEsfera, SITUACOES_ENTREGA } from '../lib/data.js';
import { useAuthContext } from '../lib/auth.js';
import { inputClass, labelClass, btnPrimary, btnGhost, btnDanger, fmtR } from '../components/CaptacaoForm.jsx';
import ScrollReveal from '../components/ScrollReveal.jsx';
import EmptyState from '../components/EmptyState.jsx';
import StatCard from '../components/StatCard.jsx';

const OBJETOS_COMUNS = ['UR', 'ABTS', 'ABTF', 'ASA', 'ACF', 'ATP'];

function corSituacao(s) {
  if (s === 'Entregue em cerimônia') return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300';
  if (s === 'No quartel de destino') return 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300';
  return 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'; // Pronta
}

const VAZIO = {
  prefixo: '', objeto: '', parlamentarNome: '', quartelId: '', situacao: 'Pronta',
  dataChegada: '', dataCerimonia: '', localCerimonia: '', anoLoa: '', valor: '',
  observacoes: '', representanteTipo: '', representanteRef: '', representanteNome: '',
  comandantePresente: false, comandanteNome: '', participantes: '',
};

function EntregaForm({ valores, onChange, parlamentares, quarteis, assessores, stakeholders, quartelFixoId, onCancelar, onSalvar }) {
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState(null);
  const parlamentarSelecionado = parlamentares.find((p) => p.nome === valores.parlamentarNome);
  const parlamentarKey = parlamentarSelecionado ? `${parlamentarSelecionado.casa}:${parlamentarSelecionado.id}` : null;
  const representantesPossiveis = useMemo(() => {
    if (!parlamentarKey) return [];
    const doAssessor = assessores.filter((a) => a.parlamentar_key === parlamentarKey).map((a) => ({ ref: `assessor:${a.id}`, nome: a.nome }));
    const doStakeholder = stakeholders.filter((s) => s.parlamentares_keys?.includes(parlamentarKey)).map((s) => ({ ref: `stakeholder:${s.id}`, nome: s.nome }));
    return [...doAssessor, ...doStakeholder];
  }, [parlamentarKey, assessores, stakeholders]);

  async function salvar() {
    setErro(null);
    if (!valores.objeto.trim() || !valores.prefixo.trim() || !valores.parlamentarNome || !valores.quartelId || !valores.situacao) {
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
      <div>
        <p className={labelClass}>Parlamentar *</p>
        <input className={inputClass} list="parlamentares-entrega" value={valores.parlamentarNome} onChange={(e) => onChange('parlamentarNome', e.target.value)} placeholder="Selecione ou digite o nome" />
        <datalist id="parlamentares-entrega">{parlamentares.map((p) => <option key={`${p.casa}-${p.id}`} value={p.nome} />)}</datalist>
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
  const parlamentares = useMemo(() => filtrarParlamentaresPorEsfera(todosParlamentares, esfera), [todosParlamentares, esfera]);
  const nomePorKey = useMemo(() => new Map(parlamentares.map((p) => [`${p.casa}:${p.id}`, p])), [parlamentares]);

  const [situacaoFiltro, setSituacaoFiltro] = useState(searchParams.get('situacao') || 'todas');
  const [anoFiltro, setAnoFiltro] = useState('todos');
  const [busca, setBusca] = useState('');
  const [cadastrando, setCadastrando] = useState(false);
  const [novo, setNovo] = useState(VAZIO);
  const [editandoId, setEditandoId] = useState(null);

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

  function campoDe(valores, setValores) {
    return (campo, valor) => setValores((p) => ({ ...p, [campo]: valor }));
  }

  async function salvarNova() {
    const p = parlamentares.find((x) => x.nome === novo.parlamentarNome);
    await addEntrega({
      prefixo: novo.prefixo.trim(),
      objeto: novo.objeto.trim(),
      parlamentar_key: p ? `${p.casa}:${p.id}` : '',
      parlamentar_nome: novo.parlamentarNome,
      quartel_id: novo.quartelId,
      situacao: novo.situacao,
      data_chegada: novo.dataChegada || null,
      data_cerimonia: novo.dataCerimonia || null,
      local_cerimonia: novo.localCerimonia,
      ano_loa: novo.anoLoa ? Number(novo.anoLoa) : null,
      valor: novo.valor ? Number(novo.valor) : 0,
      observacoes: novo.observacoes,
      representante_tipo: novo.representanteTipo,
      representante_ref: novo.representanteRef,
      representante_nome: novo.representanteNome,
      comandante_presente: novo.comandantePresente,
      comandante_nome: novo.comandanteNome,
      participantes: novo.participantes,
      origem: 'manual',
    });
    setNovo(VAZIO);
    setCadastrando(false);
  }

  async function excluir(e) {
    if (!confirm(`Remover a entrega "${e.prefixo}"?`)) return;
    try { await removeEntrega(e.id); } catch (err) { alert(err.message || 'Falha ao excluir.'); }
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
            onChange={campoDe(novo, setNovo)}
            parlamentares={parlamentares}
            quarteis={quarteis}
            assessores={assessores}
            stakeholders={stakeholders}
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
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="text-[11px] text-slate-400">Mudar situação:</span>
                  {SITUACOES_ENTREGA.filter((s) => s !== e.situacao).map((s) => (
                    <button key={s} type="button" onClick={() => mudarSituacaoEntrega(e.id, s, new Date().toISOString().slice(0, 10))} className={btnGhost}>{s}</button>
                  ))}
                  <button type="button" onClick={() => excluir(e)} className={`ml-auto flex items-center gap-1 ${btnDanger}`}><LuTrash2 className="h-3 w-3" /> Excluir</button>
                </div>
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
