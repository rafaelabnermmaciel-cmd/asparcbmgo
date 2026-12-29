import { useEffect, useMemo, useState } from 'react';
import { LuTriangleAlert, LuX } from 'react-icons/lu';
import { inputClass, labelClass, btnPrimary, btnGhost } from './CaptacaoForm.jsx';
import Modal from './Modal.jsx';
import { mostrarToast } from './Toast.jsx';
import { confirmar } from './ConfirmDialog.jsx';
import CampoTextoBase from './CampoTextoBase.jsx';
import { avisarColchetes } from './AvisoColchetes.jsx';
import { TIPOS_AGENDA, TEMAS_SUGERIDOS_AGENDA, normalizarBusca, rotuloTipoAgenda } from '../lib/data.js';
import { TEMPLATE_AGENDA_BASE, TEMPLATE_AGENDA_DESTINACAO_PREFIXO, preencherTemplate, valoresDaFicha, verificarAntesDeSalvar } from '../lib/textoBase.js';

// Letra de 16px no celular (senão o iPhone dá zoom sozinho ao focar o campo — ver item 15),
// voltando a 14px a partir do breakpoint sm (computador).
const inputClassAgenda = inputClass.replace('text-sm', 'text-base sm:text-sm');

function parlamentarKeyDe(p) {
  return `${p.casa}:${p.id}`;
}

// "Gustavo Gayer" aparece duas vezes (deputado federal e senador) — sem isso, os dois ficariam
// idênticos na lista (ver item 26).
function rotulosParlamentares(parlamentares) {
  const contagem = new Map();
  for (const p of parlamentares) contagem.set(p.nome, (contagem.get(p.nome) || 0) + 1);
  return new Map(parlamentares.map((p) => [parlamentarKeyDe(p), contagem.get(p.nome) > 1 ? `${p.nome} (${p.cargo})` : p.nome]));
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
    diaInteiro: false, repeteTodoAno: false, local: '', convidados: '', observacoes: '', observacoesTocada: false,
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
    local: c.local, convidados: c.convidados, observacoes: c.observacoes, observacoesTocada: !!c.observacoes,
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
  const rotulos = useMemo(() => rotulosParlamentares(parlamentares), [parlamentares]);
  const termo = normalizarBusca(busca);
  const sugestoes = termo
    ? parlamentares.filter((p) => !selecionados.includes(parlamentarKeyDe(p)) && normalizarBusca(p.nome).includes(termo)).slice(0, 8)
    : [];

  return (
    <div>
      <div className="relative">
        <input
          className={inputClassAgenda}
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
                  {rotulos.get(key)}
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
                {p ? rotulos.get(key) : key}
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
function rotuloDestinacao(c) {
  return `${c.objeto} · ${c.quartelNome || c.municipio || 'sem quartel'} · LOA ${c.anoLoa || '—'} · ${c.parlamentarNome || c.orgao || 'sem parlamentar'}`;
}

// Lista completa com rolagem (nunca corta em 8) — busca por objeto, cidade, quartel, LOA e
// parlamentar, sem acento (ver item 18/22).
function SeletorDestinacoesMulti({ selecionados, onChange, opcoes }) {
  const [busca, setBusca] = useState('');
  const porId = useMemo(() => new Map(opcoes.map((c) => [c.id, c])), [opcoes]);
  const termo = normalizarBusca(busca);
  const disponiveis = opcoes.filter((c) => !selecionados.includes(c.id));
  const sugestoes = termo
    ? disponiveis.filter((c) => normalizarBusca([c.objeto, c.quartelNome, c.municipio, c.anoLoa, c.parlamentarNome].filter(Boolean).join(' ')).includes(termo))
    : disponiveis;

  return (
    <div>
      <div className="relative">
        <input
          className={inputClassAgenda}
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar por objeto, cidade, quartel, LOA ou parlamentar..."
        />
        {sugestoes.length > 0 && (
          <div className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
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

  // Com destinação ligada, o texto-base começa identificando ela (ver item 7 do pedido) — usa
  // a primeira marcada quando há mais de uma.
  const templateAgenda = useMemo(() => {
    const ligada = valores.captacoesIds.length > 0 ? captacoes.find((c) => c.id === valores.captacoesIds[0]) : null;
    if (!ligada) return TEMPLATE_AGENDA_BASE;
    return preencherTemplate(`${TEMPLATE_AGENDA_DESTINACAO_PREFIXO} ${TEMPLATE_AGENDA_BASE}`, valoresDaFicha(ligada));
  }, [valores.captacoesIds, captacoes]);

  function handleParlamentaresChange(novasKeys) {
    const captacoesValidas = new Set(captacoes.filter((c) => novasKeys.includes(c.parlamentarKey)).map((c) => c.id));
    onChange('parlamentaresKeys', novasKeys);
    onChange('captacoesIds', valores.captacoesIds.filter((id) => captacoesValidas.has(id)));
  }

  return (
    <>
      <div className="sm:col-span-2">
        <p className={labelClass}>Título *</p>
        <input autoFocus className={inputClassAgenda} value={valores.titulo} onChange={(e) => onChange('titulo', e.target.value)} placeholder="Ex: Reunião com o gabinete..." />
      </div>
      <div>
        <p className={labelClass}>Tipo</p>
        <select className={inputClassAgenda} value={valores.tipo} onChange={(e) => onChange('tipo', e.target.value)}>
          <option value="">Selecione...</option>
          {TIPOS_AGENDA.map((t) => <option key={t} value={t}>{rotuloTipoAgenda(t)}</option>)}
        </select>
      </div>
      <div>
        <p className={labelClass}>Tema</p>
        <input className={inputClassAgenda} list="temas-agenda-sugeridos" value={valores.tema} onChange={(e) => onChange('tema', e.target.value)} placeholder="Ex: Emendas..." />
        <datalist id="temas-agenda-sugeridos">
          {TEMAS_SUGERIDOS_AGENDA.map((t) => <option key={t} value={t} />)}
        </datalist>
      </div>

      <div>
        <p className={labelClass}>Data *</p>
        <input type="date" className={inputClassAgenda} value={valores.data} onChange={(e) => onChange('data', e.target.value)} />
      </div>
      {!valores.diaInteiro && (
        <div>
          <p className={labelClass}>Hora</p>
          <input type="time" className={inputClassAgenda} value={valores.hora} onChange={(e) => onChange('hora', e.target.value)} />
        </div>
      )}
      <div>
        <p className={labelClass}>Data final (opcional)</p>
        <input type="date" className={inputClassAgenda} value={valores.dataFim} onChange={(e) => onChange('dataFim', e.target.value)} />
      </div>
      {!valores.diaInteiro && valores.dataFim && (
        <div>
          <p className={labelClass}>Hora final</p>
          <input type="time" className={inputClassAgenda} value={valores.horaFim} onChange={(e) => onChange('horaFim', e.target.value)} />
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 sm:col-span-2">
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
        <input className={inputClassAgenda} value={valores.local} onChange={(e) => onChange('local', e.target.value)} />
      </div>
      <div>
        <p className={labelClass}>Convidados</p>
        <input className={inputClassAgenda} value={valores.convidados} onChange={(e) => onChange('convidados', e.target.value)} />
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
        <CampoTextoBase
          label="Observações"
          rows={2}
          className={inputClassAgenda}
          valor={valores.observacoes}
          tocado={valores.observacoesTocada}
          template={templateAgenda}
          onMudar={(v, t) => { onChange('observacoes', v); onChange('observacoesTocada', t); }}
        />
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
            <input className={inputClassAgenda} value={valores.comissao} onChange={(e) => onChange('comissao', e.target.value)} />
          </div>
          <div>
            <p className={labelClass}>Proposição</p>
            <input className={inputClassAgenda} value={valores.proposicao} onChange={(e) => onChange('proposicao', e.target.value)} />
          </div>
        </>
      )}
    </>
  );
}

// `aoMudarEstaSujo` avisa o chamador se o formulário tem algo digitado diferente do valor
// inicial — usado pelo Modal pra confirmar antes de fechar no X/Esc/clique fora (ver item 16).
// `rodapeFixo` deixa o botão de salvar grudado embaixo da área que rola (dentro do Modal) — sem
// isso, o botão rola junto com os campos (uso normal, fora de modal).
export function FormularioAgenda({ inicial, parlamentares, captacoes, onSalvar, onCancelar, textoBotao = 'Salvar', aoMudarEstaSujo, rodapeFixo = false }) {
  const [f, setF] = useState(inicial);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState(null);

  useEffect(() => {
    aoMudarEstaSujo?.(JSON.stringify(f) !== JSON.stringify(inicial));
  }, [f]); // eslint-disable-line react-hooks/exhaustive-deps

  async function salvar() {
    setErro(null);
    const problema = validarAgenda(f);
    if (problema) { setErro(problema); return; }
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
      await onSalvar(paraPayloadAgenda({ ...f, observacoes: observacoesFinal }));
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
      <div className={`flex gap-2 sm:col-span-2 ${rodapeFixo ? 'sticky bottom-0 -mx-4 -mb-4 border-t border-slate-100 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900' : ''}`}>
        <button type="button" className={`${btnPrimary} min-h-[44px]`} disabled={salvando} onClick={salvar}>{salvando ? 'Salvando...' : textoBotao}</button>
        <button type="button" className={`${btnGhost} min-h-[44px]`} onClick={onCancelar}>Cancelar</button>
      </div>
    </div>
  );
}

// Janela central (computador) / tela cheia (celular) com o formulário de compromisso — a MESMA
// pros dois fluxos, criar e editar (ver item 16). Fecha no X/Esc/clique fora, confirmando antes
// se houver algo digitado diferente do valor inicial. O botão de salvar fica no rodapé do
// Modal (fora da área que rola) — ver item 4 do pedido.
export function ModalCompromisso({ titulo, inicial, parlamentares, captacoes, onSalvar, onFechar, textoBotao = 'Cadastrar' }) {
  const [f, setF] = useState(inicial);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState(null);
  const sujo = JSON.stringify(f) !== JSON.stringify(inicial);

  async function tentarFechar() {
    if (sujo && !(await confirmar({ titulo: 'Fechar sem salvar?', mensagem: 'O que foi digitado será perdido.', textoConfirmar: 'Fechar', perigo: true }))) return;
    onFechar();
  }

  async function salvar() {
    setErro(null);
    const problema = validarAgenda(f);
    if (problema) { setErro(problema); return; }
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
      await onSalvar(paraPayloadAgenda({ ...f, observacoes: observacoesFinal }));
      mostrarToast('Salvo');
    } catch (err) {
      setErro(err.message || 'Falha ao salvar. Tente novamente.');
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Modal
      titulo={titulo}
      onFechar={tentarFechar}
      largura="max-w-2xl"
      rodape={
        <div className="flex flex-col gap-2">
          {erro && <p className="flex items-center gap-1.5 text-xs text-red-600"><LuTriangleAlert className="h-3.5 w-3.5 shrink-0" /> {erro}</p>}
          <div className="flex gap-2">
            <button type="button" className={`${btnPrimary} min-h-[44px]`} disabled={salvando} onClick={salvar}>{salvando ? 'Salvando...' : textoBotao}</button>
            <button type="button" className={`${btnGhost} min-h-[44px]`} onClick={tentarFechar}>Cancelar</button>
          </div>
        </div>
      }
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <CamposAgenda valores={f} onChange={(k, v) => setF((prev) => ({ ...prev, [k]: v }))} parlamentares={parlamentares} captacoes={captacoes} />
      </div>
    </Modal>
  );
}
