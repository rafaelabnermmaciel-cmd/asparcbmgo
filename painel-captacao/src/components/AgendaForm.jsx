import { useMemo, useState } from 'react';
import { LuTriangleAlert, LuX } from 'react-icons/lu';
import { inputClass, labelClass, btnPrimary, btnGhost } from './CaptacaoForm.jsx';
import { TIPOS_AGENDA, TEMAS_SUGERIDOS_AGENDA } from '../lib/data.js';

function parlamentarKeyDe(p) {
  return `${p.casa}:${p.id}`;
}

export function paraCampoData(iso) {
  if (!iso) return '';
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
}

function paraCampoHora(iso) {
  if (!iso) return '';
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso));
}

function paraIsoAgenda(data, hora) {
  if (!data) return null;
  return `${data}T${hora || '00:00'}:00-03:00`;
}

export function agendaVazia(esfera, data, parlamentarKeyPadrao) {
  return {
    titulo: '', tipo: '', tema: '', data: data || '', hora: '09:00', dataFim: '', horaFim: '',
    diaInteiro: false, repeteTodoAno: false, local: '', convidados: '', observacoes: '',
    comissao: '', proposicao: '', importante: false, esfera,
    parlamentaresKeys: parlamentarKeyPadrao ? [parlamentarKeyPadrao] : [], captacoesIds: [],
  };
}

export function formDeCompromisso(c) {
  return {
    titulo: c.titulo, tipo: c.tipo, tema: c.tema,
    data: paraCampoData(c.inicio), hora: paraCampoHora(c.inicio),
    dataFim: c.fim ? paraCampoData(c.fim) : '', horaFim: c.fim ? paraCampoHora(c.fim) : '',
    diaInteiro: c.diaInteiro, repeteTodoAno: c.repeteTodoAno,
    local: c.local, convidados: c.convidados, observacoes: c.observacoes,
    comissao: c.comissao, proposicao: c.proposicao, importante: c.importante,
    esfera: c.esfera, parlamentaresKeys: c.parlamentaresKeys || [], captacoesIds: c.captacoesIds || [],
  };
}

export function validarAgenda(f) {
  if (!f.titulo.trim()) return 'Informe o título.';
  if (!f.data) return 'Informe a data.';
  if (f.dataFim) {
    const inicio = paraIsoAgenda(f.data, f.diaInteiro ? '00:00' : f.hora);
    const fim = paraIsoAgenda(f.dataFim, f.diaInteiro ? '00:00' : (f.horaFim || '23:59'));
    if (new Date(fim) < new Date(inicio)) return 'A data final não pode ser antes da data de início.';
  }
  return null;
}

export function paraPayloadAgenda(f) {
  return {
    titulo: f.titulo.trim(),
    tipo: f.tipo || '',
    tema: f.tema.trim(),
    inicio: paraIsoAgenda(f.data, f.diaInteiro ? '00:00' : f.hora),
    fim: f.dataFim ? paraIsoAgenda(f.dataFim, f.diaInteiro ? '00:00' : (f.horaFim || '23:59')) : null,
    diaInteiro: !!f.diaInteiro,
    repeteTodoAno: !!f.repeteTodoAno,
    local: f.local.trim(),
    convidados: f.convidados.trim(),
    observacoes: f.observacoes.trim(),
    comissao: f.comissao.trim(),
    proposicao: f.proposicao.trim(),
    importante: !!f.importante,
    esfera: f.esfera,
    parlamentaresKeys: f.parlamentaresKeys,
    captacoesIds: f.captacoesIds,
  };
}

// Busca por nome + etiqueta com "x" pra tirar — pode marcar mais de um parlamentar no mesmo
// compromisso (ver complemento do pedido). Mostra sugestões só enquanto digita, pra não listar
// a bancada inteira de cara.
function SeletorParlamentaresMulti({ selecionados, onChange, parlamentares }) {
  const [busca, setBusca] = useState('');
  const porChave = useMemo(() => new Map(parlamentares.map((p) => [parlamentarKeyDe(p), p])), [parlamentares]);
  const termo = busca.trim().toLowerCase();
  const sugestoes = termo
    ? parlamentares.filter((p) => !selecionados.includes(parlamentarKeyDe(p)) && p.nome.toLowerCase().includes(termo)).slice(0, 8)
    : [];

  return (
    <div>
      <div className="relative">
        <input
          className={inputClass}
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar parlamentar pelo nome..."
        />
        {sugestoes.length > 0 && (
          <div className="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
            {sugestoes.map((p) => {
              const key = parlamentarKeyDe(p);
              return (
                <button
                  type="button"
                  key={key}
                  onClick={() => { onChange([...selecionados, key]); setBusca(''); }}
                  className="block w-full px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  {p.nome} <span className="text-xs text-slate-400">· {p.cargo}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
      {selecionados.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {selecionados.map((key) => {
            const p = porChave.get(key);
            return (
              <span key={key} className="inline-flex items-center gap-1 rounded-full bg-red-50 py-1 pl-2.5 pr-1.5 text-xs font-medium text-red-700 dark:bg-red-500/10 dark:text-red-300">
                {p?.nome || key}
                <button type="button" onClick={() => onChange(selecionados.filter((k) => k !== key))} className="rounded-full p-0.5 text-red-400 hover:bg-red-100 hover:text-red-700 dark:hover:bg-red-500/20">
                  <LuX className="h-3 w-3" />
                </button>
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}

// Só aparece com pelo menos um parlamentar marcado, e só mostra destinações desses
// parlamentares (ver item 2 do complemento). Tirar um parlamentar tira as destinações dele —
// ver handleParlamentaresChange em CamposAgenda.
function SeletorDestinacoesMulti({ selecionados, onChange, opcoes }) {
  const [busca, setBusca] = useState('');
  const porId = useMemo(() => new Map(opcoes.map((c) => [c.id, c])), [opcoes]);
  const termo = busca.trim().toLowerCase();
  const disponiveis = opcoes.filter((c) => !selecionados.includes(c.id));
  const sugestoes = (termo ? disponiveis.filter((c) => (c.objeto || '').toLowerCase().includes(termo)) : disponiveis).slice(0, 8);

  function rotuloDestinacao(c) {
    return `${c.objeto} · ${c.quartelNome || c.municipio || 'sem quartel'} · LOA ${c.anoLoa || '—'}`;
  }

  return (
    <div>
      <div className="relative">
        <input
          className={inputClass}
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar destinação pelo objeto..."
        />
        {sugestoes.length > 0 && (
          <div className="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
            {sugestoes.map((c) => (
              <button
                type="button"
                key={c.id}
                onClick={() => { onChange([...selecionados, c.id]); setBusca(''); }}
                className="block w-full px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {rotuloDestinacao(c)}
              </button>
            ))}
          </div>
        )}
      </div>
      {selecionados.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {selecionados.map((id) => {
            const c = porId.get(id);
            return (
              <span key={id} className="inline-flex items-center gap-1 rounded-full bg-slate-100 py-1 pl-2.5 pr-1.5 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {c ? rotuloDestinacao(c) : `Destinação #${id}`}
                <button type="button" onClick={() => onChange(selecionados.filter((i) => i !== id))} className="rounded-full p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700">
                  <LuX className="h-3 w-3" />
                </button>
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function CamposAgenda({ valores, onChange, parlamentares, captacoes }) {
  const [maisCampos, setMaisCampos] = useState(!!(valores.comissao || valores.proposicao));
  const opcoesDestinacao = useMemo(
    () => captacoes.filter((c) => valores.parlamentaresKeys.includes(c.parlamentarKey)),
    [captacoes, valores.parlamentaresKeys]
  );

  function handleParlamentaresChange(novasKeys) {
    const captacoesValidas = new Set(captacoes.filter((c) => novasKeys.includes(c.parlamentarKey)).map((c) => c.id));
    onChange('parlamentaresKeys', novasKeys);
    onChange('captacoesIds', valores.captacoesIds.filter((id) => captacoesValidas.has(id)));
  }

  return (
    <>
      <div className="sm:col-span-2">
        <p className={labelClass}>Título *</p>
        <input className={inputClass} value={valores.titulo} onChange={(e) => onChange('titulo', e.target.value)} placeholder="Ex: Reunião com o gabinete..." />
      </div>
      <div>
        <p className={labelClass}>Tipo</p>
        <select className={inputClass} value={valores.tipo} onChange={(e) => onChange('tipo', e.target.value)}>
          <option value="">Selecione...</option>
          {TIPOS_AGENDA.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
      </div>
      <div>
        <p className={labelClass}>Tema</p>
        <input className={inputClass} list="temas-agenda-sugeridos" value={valores.tema} onChange={(e) => onChange('tema', e.target.value)} placeholder="Ex: Emendas..." />
        <datalist id="temas-agenda-sugeridos">
          {TEMAS_SUGERIDOS_AGENDA.map((t) => <option key={t} value={t} />)}
        </datalist>
      </div>

      <div>
        <p className={labelClass}>Data *</p>
        <input type="date" className={inputClass} value={valores.data} onChange={(e) => onChange('data', e.target.value)} />
      </div>
      {!valores.diaInteiro && (
        <div>
          <p className={labelClass}>Hora</p>
          <input type="time" className={inputClass} value={valores.hora} onChange={(e) => onChange('hora', e.target.value)} />
        </div>
      )}
      <div>
        <p className={labelClass}>Data final (opcional)</p>
        <input type="date" className={inputClass} value={valores.dataFim} onChange={(e) => onChange('dataFim', e.target.value)} />
      </div>
      {!valores.diaInteiro && valores.dataFim && (
        <div>
          <p className={labelClass}>Hora final</p>
          <input type="time" className={inputClass} value={valores.horaFim} onChange={(e) => onChange('horaFim', e.target.value)} />
        </div>
      )}

      <div className="flex items-center gap-4 sm:col-span-2">
        <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
          <input type="checkbox" className="h-3.5 w-3.5 accent-red-600" checked={valores.diaInteiro} onChange={(e) => onChange('diaInteiro', e.target.checked)} />
          Dia inteiro
        </label>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
          <input type="checkbox" className="h-3.5 w-3.5 accent-red-600" checked={valores.repeteTodoAno} onChange={(e) => onChange('repeteTodoAno', e.target.checked)} />
          Repete todo ano <span className="text-xs text-slate-400">(aniversário)</span>
        </label>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
          <input type="checkbox" className="h-3.5 w-3.5 accent-red-600" checked={valores.importante} onChange={(e) => onChange('importante', e.target.checked)} />
          Importante
        </label>
      </div>

      <div>
        <p className={labelClass}>Local</p>
        <input className={inputClass} value={valores.local} onChange={(e) => onChange('local', e.target.value)} />
      </div>
      <div>
        <p className={labelClass}>Convidados</p>
        <input className={inputClass} value={valores.convidados} onChange={(e) => onChange('convidados', e.target.value)} />
      </div>

      <div className="sm:col-span-2">
        <p className={labelClass}>Parlamentares <span className="font-normal normal-case text-slate-400">— opcional, pode marcar mais de um</span></p>
        <SeletorParlamentaresMulti selecionados={valores.parlamentaresKeys} onChange={handleParlamentaresChange} parlamentares={parlamentares} />
      </div>

      {valores.parlamentaresKeys.length > 0 && (
        <div className="sm:col-span-2">
          <p className={labelClass}>Destinações ligadas <span className="font-normal normal-case text-slate-400">— opcional</span></p>
          {opcoesDestinacao.length > 0 ? (
            <SeletorDestinacoesMulti selecionados={valores.captacoesIds} onChange={(v) => onChange('captacoesIds', v)} opcoes={opcoesDestinacao} />
          ) : (
            <p className="text-xs text-slate-400">Nenhuma destinação cadastrada para quem foi marcado acima.</p>
          )}
        </div>
      )}

      <div className="sm:col-span-2">
        <p className={labelClass}>Observações</p>
        <textarea rows={2} className={inputClass} value={valores.observacoes} onChange={(e) => onChange('observacoes', e.target.value)} />
      </div>

      <div className="sm:col-span-2">
        <button type="button" onClick={() => setMaisCampos((v) => !v)} className="text-xs font-medium text-red-600 hover:text-red-700">
          {maisCampos ? '− Menos campos' : '+ Mais campos'}
        </button>
      </div>
      {maisCampos && (
        <>
          <div>
            <p className={labelClass}>Comissão</p>
            <input className={inputClass} value={valores.comissao} onChange={(e) => onChange('comissao', e.target.value)} />
          </div>
          <div>
            <p className={labelClass}>Proposição</p>
            <input className={inputClass} value={valores.proposicao} onChange={(e) => onChange('proposicao', e.target.value)} />
          </div>
        </>
      )}
    </>
  );
}

export function FormularioAgenda({ inicial, parlamentares, captacoes, onSalvar, onCancelar, textoBotao = 'Salvar' }) {
  const [f, setF] = useState(inicial);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState(null);

  async function salvar() {
    setErro(null);
    const problema = validarAgenda(f);
    if (problema) { setErro(problema); return; }
    setSalvando(true);
    try {
      await onSalvar(paraPayloadAgenda(f));
    } catch (err) {
      setErro(err.message || 'Falha ao salvar. Tente novamente.');
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <CamposAgenda valores={f} onChange={(k, v) => setF((prev) => ({ ...prev, [k]: v }))} parlamentares={parlamentares} captacoes={captacoes} />
      {erro && <p className="sm:col-span-2 flex items-center gap-1.5 text-xs text-red-600"><LuTriangleAlert className="h-3.5 w-3.5" /> {erro}</p>}
      <div className="flex gap-2 sm:col-span-2">
        <button type="button" className={btnPrimary} disabled={salvando} onClick={salvar}>{salvando ? 'Salvando...' : textoBotao}</button>
        <button type="button" className={btnGhost} onClick={onCancelar}>Cancelar</button>
      </div>
    </div>
  );
}
