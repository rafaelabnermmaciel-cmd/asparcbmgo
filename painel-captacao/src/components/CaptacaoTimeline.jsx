import { useMemo, useState } from 'react';
import { LuClock, LuPlus, LuTrash2, LuTriangleAlert, LuFileText, LuImage, LuArrowRightLeft, LuPencil } from 'react-icons/lu';
import { STATUS_TERMINAL, ETAPAS_CAPTACAO, ETAPA_ARQUIVADO, TIPOS_ANDAMENTO, chaveDiaSP, normalizarTipoAndamento, normalizarBusca, apareceNaAgenda } from '../lib/data.js';
import { inputClass, labelClass, btnGhost, statusBadgeClass, CopyButton } from './CaptacaoForm.jsx';
import { CriarStakeholderInline } from './StakeholderForm.jsx';
import FileField from './FileField.jsx';
import CampoTextoBase from './CampoTextoBase.jsx';
import { mostrarToast, avisoSalvoNaAgenda } from './Toast.jsx';
import { confirmar } from './ConfirmDialog.jsx';
import { avisarColchetes } from './AvisoColchetes.jsx';
import { useAuthContext } from '../lib/auth.js';
import {
  templateBrutoAndamento, templateBrutoMudancaEtapa, TEMPLATE_FONTE, preencherTemplate, valoresDaFicha, verificarAntesDeSalvar,
} from '../lib/textoBase.js';

// Dia de hoje no fuso de São Paulo, não em UTC — à noite (21h+ em Brasília), UTC já virou o
// dia seguinte e a data padrão do andamento/entrega vinha errada (ver item 25 do pedido).
export function hoje() {
  return chaveDiaSP(new Date().toISOString());
}

function diasDesde(dataStr) {
  const ms = Date.now() - new Date(`${dataStr}T00:00:00`).getTime();
  return Math.max(0, Math.floor(ms / 86400000));
}

function ultimaData(captacao, eventosDaCaptacao) {
  if (eventosDaCaptacao.length === 0) return (captacao.criadoEm || '').slice(0, 10) || null;
  return eventosDaCaptacao.reduce((max, e) => (e.data > max ? e.data : max), eventosDaCaptacao[0].data);
}

// Dias desde o último andamento registrado (ou desde a criação, se ainda não tem nenhum) —
// usado tanto pelo badge de alerta abaixo quanto pela lista de "contatos esfriando" no
// Dashboard. Retorna null se não há nem data de criação (não deveria acontecer).
export function diasSemAndamento(captacao, eventos) {
  const doCaptacao = eventos.filter((e) => e.captacao_id === captacao.id);
  const data = ultimaData(captacao, doCaptacao);
  return data ? diasDesde(data) : null;
}

// O último andamento de verdade (data + texto) — usado na lista "Precisam de atenção, ver
// todos" do Dashboard (ver item 9 do pedido). null quando a captação ainda não tem nenhum.
export function ultimoAndamento(captacao, eventos) {
  const doCaptacao = eventos.filter((e) => e.captacao_id === captacao.id);
  if (doCaptacao.length === 0) return null;
  const maisRecente = doCaptacao.reduce((max, e) => (e.data > max.data ? e : max), doCaptacao[0]);
  return { data: maisRecente.data, descricao: maisRecente.descricao || maisRecente.etapa || '' };
}

// "Esfriando"/"Parado" só faz sentido pra quem ainda está nas duas primeiras etapas (Em
// articulação, Confirmado verbalmente) — quem já foi Indicado pelo parlamentar, Efetivamente
// captado, contingenciado ou Arquivado já teve o desfecho que importava, não precisa de alerta
// (ver item 3 do pedido).
export function elegivelParaEsfriar(captacao) {
  return ['Em articulação', 'Confirmado verbalmente'].includes(captacao.status) && !captacao.contingenciado;
}

// Badge de alerta quando uma captação em andamento fica muito tempo sem nenhum andamento novo
// registrado na linha do tempo.
export function AlertaParado({ captacao, eventos }) {
  if (!elegivelParaEsfriar(captacao)) return null;
  const dias = diasSemAndamento(captacao, eventos);
  if (dias === null) return null;
  if (dias >= 30) {
    return <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700 dark:bg-red-500/10 dark:text-red-300">🔴 Parado há {dias} dias</span>;
  }
  if (dias >= 15) {
    return <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">🟡 Esfriando · {dias} dias sem novidade</span>;
  }
  return null;
}

const ANDAMENTO_VAZIO = { data: hoje(), descricao: '', descricaoTocada: false, presentes: '', tipo: '', fonte: '', fonteTocada: false, anexos: [] };

// Acha número de SEI dentro de um texto livre ("SEI nº 23456.123456/2025-11", "SEI: 123456"...)
// pra dar botão de copiar em cima dele, onde quer que apareça — no texto do andamento ou na
// fonte (ver item 3 do complemento).
const SEI_REGEX_G = /SEI\s*n?[ºo°]?\.?\s*[:-]?\s*([\d][\d./-]{3,})/gi;
const SEI_REGEX_TESTE = /SEI\s*n?[ºo°]?\.?\s*[:-]?\s*[\d][\d./-]{3,}/i;

export function TextoComCopiarSei({ texto, claro }) {
  if (!texto) return null;
  const partes = [];
  let ultimo = 0;
  let m;
  const regex = new RegExp(SEI_REGEX_G);
  while ((m = regex.exec(texto))) {
    partes.push(texto.slice(ultimo, m.index + m[0].length));
    partes.push(<CopyButton key={m.index} value={m[1]} claro={claro} />);
    ultimo = m.index + m[0].length;
  }
  partes.push(texto.slice(ultimo));
  return <>{partes}</>;
}

// "Fonte: ..." de cada andamento — se não tiver fonte gravada e não houver nenhum número de
// SEI visível no próprio texto, mostra o aviso padrão (ver item 3 do complemento).
export function mostrarFonteSemNumero(e) {
  if (e.fonte) return false;
  return !SEI_REGEX_TESTE.test(e.descricao || '');
}

// Classificação do "tipo" de um andamento, por palavra-chave — funciona tanto pro texto
// numerado de planilhas antigas ("1. Contato com a ASPAR") quanto pro valor puro escolhido no
// formulário hoje ("Contato com a ASPAR"), sem precisar bater o texto exato. A ORDEM da lista
// é a ordem certa de acontecer no mesmo dia (ver item 9 do pedido: contato → articulação do
// comandante/tratativa → ofício → resposta → pendente → solenidade).
const ORDEM_TIPOS_ANDAMENTO = [
  { re: /contato.*aspar/i, ponto: 'bg-blue-500', texto: 'text-blue-700 dark:text-blue-400', fundo: 'bg-blue-50 dark:bg-blue-500/10' },
  { re: /articula.*comandante/i, ponto: 'bg-slate-400', texto: 'text-slate-500 dark:text-slate-400', fundo: 'bg-slate-50 dark:bg-slate-800/60' },
  { re: /tratativa.*(gabinete|parlamentar)/i, ponto: 'bg-slate-400', texto: 'text-slate-500 dark:text-slate-400', fundo: 'bg-slate-50 dark:bg-slate-800/60' },
  { re: /of[íi]cio/i, ponto: 'bg-teal-500', texto: 'text-teal-700 dark:text-teal-400', fundo: 'bg-teal-50 dark:bg-teal-500/10' },
  { re: /resposta/i, ponto: 'bg-emerald-500', texto: 'text-emerald-700 dark:text-emerald-400', fundo: 'bg-emerald-50 dark:bg-emerald-500/10' },
  { re: /indica[çc][ãa]o.*parlamentar/i, ponto: 'bg-indigo-500', texto: 'text-indigo-700 dark:text-indigo-400', fundo: 'bg-indigo-50 dark:bg-indigo-500/10' },
  { re: /pedido.*oficial/i, ponto: 'bg-sky-500', texto: 'text-sky-700 dark:text-sky-400', fundo: 'bg-sky-50 dark:bg-sky-500/10' },
  { re: /empenho/i, ponto: 'bg-cyan-600', texto: 'text-cyan-700 dark:text-cyan-400', fundo: 'bg-cyan-50 dark:bg-cyan-500/10' },
  { re: /pendente/i, ponto: 'bg-amber-500', texto: 'text-amber-700 dark:text-amber-400', fundo: 'bg-amber-50 dark:bg-amber-500/10' },
  { re: /andamento.*compra/i, ponto: 'bg-amber-700', texto: 'text-amber-800 dark:text-amber-400', fundo: 'bg-amber-50 dark:bg-amber-500/10' },
  { re: /andamento.*obra/i, ponto: 'bg-orange-600', texto: 'text-orange-700 dark:text-orange-400', fundo: 'bg-orange-50 dark:bg-orange-500/10' },
  { re: /solenidade|^entrega$/i, ponto: 'bg-rose-500', texto: 'text-rose-700 dark:text-rose-400', fundo: 'bg-rose-50 dark:bg-rose-500/10' },
];
const SEM_TIPO = { ponto: 'bg-slate-400', texto: 'text-slate-500 dark:text-slate-400', fundo: 'bg-slate-50 dark:bg-slate-800/60' };

// Lista de opções do <select> de tipo, incluindo o valor atual mesmo quando ele é um texto
// antigo (ex: "1. Contato com a ASPAR", de planilha importada) que não bate com nenhuma opção
// de TIPOS_ANDAMENTO — assim editar e salvar sem mexer no tipo nunca apaga o texto original.
function opcoesTipoCom(valorAtual) {
  if (!valorAtual || TIPOS_ANDAMENTO.includes(valorAtual)) return TIPOS_ANDAMENTO;
  return [valorAtual, ...TIPOS_ANDAMENTO];
}

function corEtapa(etapa) {
  if (!etapa) return null;
  return ORDEM_TIPOS_ANDAMENTO.find((t) => t.re.test(etapa)) || SEM_TIPO;
}

// Posição na ordem (0, 1, 2...) pra desempatar andamentos do mesmo dia — sem tipo reconhecido
// fica bem no meio (nem antes do contato, nem depois da resposta).
function rankEtapa(etapa) {
  if (!etapa) return (ORDEM_TIPOS_ANDAMENTO.length - 1) / 2;
  const i = ORDEM_TIPOS_ANDAMENTO.findIndex((t) => t.re.test(etapa));
  return i === -1 ? (ORDEM_TIPOS_ANDAMENTO.length - 1) / 2 : i;
}

const COR_REGUA = {
  slate: { ativo: 'bg-slate-500 text-white', trilho: 'bg-slate-300 dark:bg-slate-700' },
  orange: { ativo: 'bg-orange-500 text-white', trilho: 'bg-orange-300 dark:bg-orange-800' },
  purple: { ativo: 'bg-purple-500 text-white', trilho: 'bg-purple-300 dark:bg-purple-800' },
  emerald: { ativo: 'bg-emerald-500 text-white', trilho: 'bg-emerald-300 dark:bg-emerald-800' },
};

// Régua com as 4 etapas — a atual destacada, as outras apagadas. Arquivado fica fora da régua
// (é um desfecho, não um degrau do funil).
function ReguaEtapas({ status, claro }) {
  if (status === ETAPA_ARQUIVADO) {
    return <p className={`text-xs font-medium ${claro ? 'text-blue-200' : 'text-slate-400'}`}>Arquivado — não vai destinar.</p>;
  }
  const indiceAtual = ETAPAS_CAPTACAO.findIndex((e) => e.valor === status);
  return (
    <div className="flex items-center gap-1">
      {ETAPAS_CAPTACAO.map((e, i) => {
        const ativo = i === indiceAtual;
        const passado = i < indiceAtual;
        const cor = COR_REGUA[e.cor];
        return (
          <div key={e.valor} className="flex min-w-0 flex-1 items-center gap-1">
            <span
              title={e.valor}
              className={`h-2 flex-1 rounded-full ${ativo || passado ? cor.ativo : cor.trilho} ${ativo ? 'opacity-100' : passado ? 'opacity-60' : 'opacity-30'}`}
            />
          </div>
        );
      })}
      <span className={`ml-2 shrink-0 text-[11px] font-medium ${claro ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'}`}>{status}</span>
    </div>
  );
}

function AnexosEvento({ anexos }) {
  if (!anexos?.length) return null;
  return (
    <div className="mt-1.5 flex flex-wrap gap-2">
      {anexos.map((a, i) => (
        <a key={`${a.nome}-${i}`} href={a.url} target="_blank" rel="noreferrer" className="flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] text-slate-600 hover:border-red-300 dark:border-slate-700 dark:text-slate-300">
          {a.tipo?.startsWith('image/') ? <LuImage className="h-3 w-3" /> : <LuFileText className="h-3 w-3" />} {a.nome}
        </a>
      ))}
    </div>
  );
}

// Botão "Mudar etapa" compacto, reaproveitado no topo de todo cartão de captação (lista de
// destinações, ficha do parlamentar, Adicionar andamento) e dentro da própria linha do tempo —
// sempre a mesma lógica: escolhe a etapa nova, confirma data/descrição, grava a etapa E um
// andamento registrando a mudança (nunca uma sem a outra).
export function MudarEtapaBotao({ captacao, onMudarStatus, addEvento, compact, claro, onAlternarContingenciado }) {
  const { tipo } = useAuthContext();
  const [trocaEtapa, setTrocaEtapa] = useState(null);
  const [mudandoEtapa, setMudandoEtapa] = useState(false);

  // Militar não muda etapa nem marca contingenciado/desfecho — o banco já recusa a escrita, o
  // botão nem aparece (ver item 6 do pedido).
  if (tipo !== 'assessoria') return null;

  function abrirTrocaEtapa(etapa) {
    setTrocaEtapa({ etapa, data: hoje(), descricao: '', descricaoTocada: false });
  }

  // Texto-base da mudança de etapa (ver item 4 do pedido) — sem template reconhecido (ex:
  // Arquivado), cai no texto antigo "Mudou para X." de sempre.
  const templateMudanca = trocaEtapa?.etapa
    ? (preencherTemplate(templateBrutoMudancaEtapa(trocaEtapa.etapa), valoresDaFicha(captacao)) || `Mudou para "${trocaEtapa.etapa}".`)
    : '';

  async function confirmarTrocaEtapa() {
    if (!trocaEtapa) return;
    const verificacao = verificarAntesDeSalvar(trocaEtapa.descricao, trocaEtapa.descricaoTocada, false);
    let descricaoFinal;
    if (verificacao.acao === 'perguntar') {
      const resultado = await avisarColchetes({ texto: trocaEtapa.descricao, rotulos: verificacao.rotulos });
      if (resultado === null) return;
      descricaoFinal = resultado;
    } else {
      descricaoFinal = verificacao.valor;
    }
    descricaoFinal = descricaoFinal.trim() || `Mudou para "${trocaEtapa.etapa}".`;
    setMudandoEtapa(true);
    try {
      await onMudarStatus(trocaEtapa.etapa);
    } catch (err) {
      mostrarToast(err.message || 'Falha ao mudar a etapa. Tente novamente.', 'erro');
      setMudandoEtapa(false);
      return;
    }
    try {
      // Tagueia o andamento com o nome da etapa alvo — é assim que a Agenda reconhece e exclui
      // mudança de etapa (ver item 2 da correção da Agenda: "Em articulação", "Confirmado
      // verbalmente", "Indicado pelo parlamentar", "Efetivamente captado", "Arquivado").
      await addEvento({ captacao_id: captacao.id, data: trocaEtapa.data, descricao: descricaoFinal, etapa: trocaEtapa.etapa, presentes: '', anexos: [] });
      mostrarToast('Salvo');
    } catch (err) {
      mostrarToast(`A etapa foi mudada, mas não deu pra registrar isso na linha do tempo: ${err.message || 'tente adicionar um andamento manualmente.'}`, 'erro');
    } finally {
      setTrocaEtapa(null);
      setMudandoEtapa(false);
    }
  }

  const btnGhostClaro = 'rounded-full border border-blue-300/60 px-3 py-1.5 text-xs font-medium text-blue-100 transition hover:border-cyan-300 hover:text-cyan-300';
  const opcoesEtapa = [...ETAPAS_CAPTACAO.map((e) => e.valor), ETAPA_ARQUIVADO].filter((v) => v !== captacao.status);
  const popoverAberto = compact && trocaEtapa && !trocaEtapa.etapa;

  function botaoContingenciado(className) {
    if (!onAlternarContingenciado) return null;
    return (
      <button
        type="button"
        onClick={() => { onAlternarContingenciado(); setTrocaEtapa(null); }}
        className={className}
      >
        {captacao.contingenciado ? 'Desmarcar contingenciado' : 'Marcar contingenciado'}
      </button>
    );
  }

  return (
    <div className={compact ? '' : `mt-3 rounded-xl border p-3 ${claro ? 'border-blue-800' : 'border-slate-100 dark:border-slate-800'}`}>
      {!compact && (
        <>
          <p className={`text-xs font-semibold ${claro ? 'text-blue-100' : 'text-slate-600 dark:text-slate-300'}`}>Mudar etapa</p>
          <p className={`mt-0.5 text-[11px] ${claro ? 'text-blue-300' : 'text-slate-400'}`}>Só muda manualmente, aqui — nenhuma importação ou ofício muda sozinho. Dá pra voltar etapa também.</p>
        </>
      )}
      <div className={compact ? 'flex flex-wrap items-center gap-1.5' : 'mt-2 flex flex-wrap gap-1.5'}>
        {compact && (
          <button type="button" onClick={() => setTrocaEtapa((t) => (t ? null : { etapa: '', data: hoje(), descricao: '' }))} className={`flex items-center gap-1 ${claro ? btnGhostClaro : btnGhost}`}>
            <LuArrowRightLeft className="h-3 w-3" /> Mudar etapa
          </button>
        )}
        {!compact && opcoesEtapa.map((v) => (
          <button key={v} type="button" onClick={() => abrirTrocaEtapa(v)} className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition hover:opacity-80 ${statusBadgeClass(v)} border-transparent`}>
            {v}
          </button>
        ))}
        {/* Popover do "Mudar etapa" compacto — computador: pílulas lado a lado, do jeito que já
            era; celular: painel que sobe de baixo, uma opção embaixo da outra, com "Marcar
            contingenciado" separado por uma linha (ver item 23 do acabamento). */}
        {popoverAberto && (
          <div className="hidden flex-wrap gap-1.5 sm:flex">
            {opcoesEtapa.map((v) => (
              <button key={v} type="button" onClick={() => abrirTrocaEtapa(v)} className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition hover:opacity-80 ${statusBadgeClass(v)} border-transparent`}>
                {v}
              </button>
            ))}
            {botaoContingenciado(`rounded-full border px-2.5 py-1 text-[11px] font-medium transition hover:opacity-80 ${captacao.contingenciado ? 'border-transparent bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400' : 'border-slate-200 text-slate-500 dark:border-slate-700 dark:text-slate-300'}`)}
          </div>
        )}
      </div>
      {popoverAberto && (
        <div className="fixed inset-0 z-50 flex items-end bg-black/40 sm:hidden" onClick={() => setTrocaEtapa(null)}>
          <div onClick={(e) => e.stopPropagation()} className="w-full rounded-t-2xl bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] dark:bg-slate-900">
            <p className="mb-2 text-sm font-semibold text-slate-900 dark:text-white">Mudar etapa</p>
            <div className="flex flex-col gap-2">
              {opcoesEtapa.map((v) => (
                <button key={v} type="button" onClick={() => abrirTrocaEtapa(v)} className={`min-h-[44px] rounded-full border px-4 text-left text-sm font-medium transition ${statusBadgeClass(v)} border-transparent`}>
                  {v}
                </button>
              ))}
            </div>
            {onAlternarContingenciado && <div className="my-3 border-t border-slate-100 dark:border-slate-800" />}
            {botaoContingenciado(`min-h-[44px] w-full rounded-full border px-4 text-left text-sm font-medium ${captacao.contingenciado ? 'border-transparent bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400' : 'border-slate-200 text-slate-500 dark:border-slate-700 dark:text-slate-300'}`)}
            <button type="button" onClick={() => setTrocaEtapa(null)} className="mt-3 min-h-[44px] w-full rounded-full border border-slate-200 text-sm font-medium text-slate-500 dark:border-slate-700 dark:text-slate-300">
              Cancelar
            </button>
          </div>
        </div>
      )}
      {trocaEtapa?.etapa && (
        <div className={`mt-3 rounded-lg p-3 ${claro ? 'bg-blue-950/40' : 'bg-slate-50 dark:bg-slate-800/60'}`}>
          <p className={`text-xs ${claro ? 'text-blue-100' : 'text-slate-600 dark:text-slate-300'}`}>Mudar para <span className="font-semibold">"{trocaEtapa.etapa}"</span>:</p>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div>
              <p className={claro ? 'text-[11px] font-medium uppercase tracking-wide text-blue-200' : labelClass}>Data</p>
              <input type="date" className={inputClass} value={trocaEtapa.data} onChange={(e) => setTrocaEtapa((p) => ({ ...p, data: e.target.value }))} />
            </div>
            <div className="sm:col-span-2">
              <CampoTextoBase
                label="Descrição"
                claro={claro}
                rows={2}
                valor={trocaEtapa.descricao}
                tocado={trocaEtapa.descricaoTocada}
                template={templateMudanca}
                onMudar={(v, t) => setTrocaEtapa((p) => ({ ...p, descricao: v, descricaoTocada: t }))}
              />
            </div>
          </div>
          <div className="mt-2 flex gap-2">
            <button type="button" disabled={mudandoEtapa} onClick={confirmarTrocaEtapa} className={`flex items-center gap-1 ${claro ? btnGhostClaro : btnGhost}`}>
              <LuArrowRightLeft className="h-3.5 w-3.5" /> {mudandoEtapa ? 'Mudando...' : 'Confirmar mudança'}
            </button>
            <button type="button" onClick={() => setTrocaEtapa(null)} className={`text-xs font-medium ${claro ? 'text-blue-300 hover:text-blue-100' : 'text-slate-400 hover:text-slate-600'}`}>Cancelar</button>
          </div>
        </div>
      )}
    </div>
  );
}

// Linha do tempo de uma captação: a régua com a etapa atual, o histórico de andamentos (data,
// descrição, quem esteve presente, foto/documento) + formulário "Adicionar andamento" pra
// registrar um novo, e "Mudar etapa" pra avançar (ou voltar) na régua — as duas coisas são
// independentes: lançar um andamento nunca muda a etapa sozinho, e mudar de etapa sempre
// lança um andamento registrando isso. Toda captação nasce "Em articulação".
export function LinhaDoTempo({ captacao, eventos, addEvento, updateEvento, removeEvento, onMudarStatus, parlamentares, addStakeholder, claro, entregasLigadas, esfera }) {
  const { tipo } = useAuthContext();
  const ehAssessoria = tipo === 'assessoria';
  const doCaptacao = useMemo(() => {
    const eventosReais = eventos.filter((e) => e.captacao_id === captacao.id);
    // Entrega ligada entra na própria linha do tempo ("Entregue em cerimônia") — mas não quando
    // já existe um andamento "Solenidade" no mesmo dia, senão o mesmo evento apareceria 2 vezes
    // (ver item 3 do complemento).
    const diasComSolenidade = new Set(
      eventosReais.filter((e) => normalizarTipoAndamento(e.etapa) === normalizarBusca('Solenidade')).map((e) => e.data)
    );
    const entregasComoItens = (entregasLigadas || [])
      .filter((e) => e.situacao === 'Realizada' && e.data_cerimonia && !diasComSolenidade.has(e.data_cerimonia))
      .map((e) => ({ id: `entrega-${e.id}`, data: e.data_cerimonia, etapa: 'Entrega', descricao: 'Entregue em cerimônia', presentes: '', anexos: [], _entrega: true }));
    return [...eventosReais, ...entregasComoItens].slice().sort((a, b) => {
      const porData = a.data.localeCompare(b.data);
      if (porData !== 0) return porData;
      // No mesmo dia: contato com a ASPAR → articulação do comandante/tratativa com o
      // gabinete → ofício → resposta — não depende da ordem em que foi inserido no banco
      // (ver ORDEM_TIPOS_ANDAMENTO acima e item 9 do pedido).
      return rankEtapa(a.etapa) - rankEtapa(b.etapa);
    });
  }, [eventos, captacao.id, entregasLigadas]);
  // Mesma data, mesmo parlamentar e mesma destinação é uma reunião só — agrupa os andamentos
  // do mesmo dia num cartão só, listando a etapa e o texto de cada um (ver item 4 do
  // complemento). Nunca apaga nada: editar/excluir continuam por andamento, dentro do grupo.
  const gruposPorDia = useMemo(() => {
    const grupos = [];
    for (const e of doCaptacao) {
      const ultimo = grupos[grupos.length - 1];
      if (ultimo && ultimo.data === e.data) ultimo.itens.push(e);
      else grupos.push({ data: e.data, itens: [e] });
    }
    return grupos;
  }, [doCaptacao]);
  const parlamentarKey = useMemo(() => {
    const p = parlamentares?.find((x) => x.nome === captacao.parlamentarNome);
    return p ? `${p.casa}:${p.id}` : null;
  }, [parlamentares, captacao.parlamentarNome]);
  const [novo, setNovo] = useState(ANDAMENTO_VAZIO);
  const [anexos, setAnexos] = useState([]);
  const [etapaJunto, setEtapaJunto] = useState(''); // "Mudar etapa para..." opcional, junto com o andamento
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState(null);
  const [editandoId, setEditandoId] = useState(null);
  const [edicao, setEdicao] = useState(null);

  const terminal = STATUS_TERMINAL.includes(captacao.status);

  async function registrar() {
    setErro(null);
    // Ver "ao salvar" do pedido do texto-base: colchete sobrando e nunca mexeu, em campo
    // obrigatório, pede pra preencher; já mexeu, pergunta (ver AvisoColchetes.jsx).
    const checkDescricao = verificarAntesDeSalvar(novo.descricao, novo.descricaoTocada, true);
    if (checkDescricao.acao === 'bloquear') { setErro('Descreva o que aconteceu nesse andamento.'); return; }
    let descricaoFinal = checkDescricao.valor;
    if (checkDescricao.acao === 'perguntar') {
      const resultado = await avisarColchetes({ texto: novo.descricao, rotulos: checkDescricao.rotulos });
      if (resultado === null) return;
      descricaoFinal = resultado;
    }
    if (!descricaoFinal.trim()) { setErro('Descreva o que aconteceu nesse andamento.'); return; }

    const checkFonte = verificarAntesDeSalvar(novo.fonte, novo.fonteTocada, false);
    let fonteFinal = checkFonte.valor;
    if (checkFonte.acao === 'perguntar') {
      const resultado = await avisarColchetes({ texto: novo.fonte, rotulos: checkFonte.rotulos });
      if (resultado === null) return;
      fonteFinal = resultado;
    }

    setSalvando(true);
    try {
      await addEvento({ captacao_id: captacao.id, data: novo.data, descricao: descricaoFinal.trim(), presentes: novo.presentes.trim(), etapa: novo.tipo, fonte: fonteFinal.trim(), anexos });
    } catch (err) {
      setErro(err.message || 'Falha ao registrar o andamento. Tente novamente.');
      setSalvando(false);
      return;
    }
    if (etapaJunto) {
      try {
        await onMudarStatus(etapaJunto);
      } catch (err) {
        setErro(`O andamento foi registrado, mas a etapa não mudou: ${err.message || 'tente de novo em "Mudar etapa".'}`);
        setSalvando(false);
        setNovo({ ...ANDAMENTO_VAZIO, data: hoje() });
        setAnexos([]);
        setEtapaJunto('');
        return;
      }
    }
    // Ver item 5 da correção da Agenda: avisa que já está na Agenda (com link pro dia, tempo
    // maior na tela pra dar de clicar) quando o tipo escolhido entra lá; senão, só "Salvo" —
    // nunca promete um link que não existe.
    const entrouNaAgenda = apareceNaAgenda(novo.tipo);
    mostrarToast(entrouNaAgenda ? avisoSalvoNaAgenda(esfera, novo.data) : 'Salvo', 'sucesso', entrouNaAgenda ? 5000 : 3200);
    setNovo({ ...ANDAMENTO_VAZIO, data: hoje() });
    setAnexos([]);
    setEtapaJunto('');
    setSalvando(false);
  }

  async function excluir(id) {
    if (!(await confirmar({ titulo: 'Excluir andamento', mensagem: 'Remover este andamento da linha do tempo?', textoConfirmar: 'Excluir', perigo: true }))) return;
    try {
      await removeEvento(id);
      mostrarToast('Excluído');
    } catch (err) {
      mostrarToast(err.message || 'Falha ao excluir. Tente novamente.', 'erro');
    }
  }

  function abrirEdicao(e) {
    setEditandoId(e.id);
    // Texto já gravado conta como "tocado" — nunca mexe no que já está salvo (ver "ao salvar"
    // do pedido do texto-base).
    setEdicao({
      data: e.data, descricao: e.descricao || '', descricaoTocada: !!e.descricao,
      presentes: e.presentes || '', tipo: e.etapa || '', fonte: e.fonte || '', fonteTocada: !!e.fonte, anexos: e.anexos || [],
    });
  }

  async function salvarEdicao() {
    const checkDescricao = verificarAntesDeSalvar(edicao.descricao, edicao.descricaoTocada, true);
    if (checkDescricao.acao === 'bloquear') { mostrarToast('Descreva o que aconteceu nesse andamento.', 'erro'); return; }
    let descricaoFinal = checkDescricao.valor;
    if (checkDescricao.acao === 'perguntar') {
      const resultado = await avisarColchetes({ texto: edicao.descricao, rotulos: checkDescricao.rotulos });
      if (resultado === null) return;
      descricaoFinal = resultado;
    }
    if (!descricaoFinal.trim()) { mostrarToast('Descreva o que aconteceu nesse andamento.', 'erro'); return; }

    const checkFonte = verificarAntesDeSalvar(edicao.fonte, edicao.fonteTocada, false);
    let fonteFinal = checkFonte.valor;
    if (checkFonte.acao === 'perguntar') {
      const resultado = await avisarColchetes({ texto: edicao.fonte, rotulos: checkFonte.rotulos });
      if (resultado === null) return;
      fonteFinal = resultado;
    }

    try {
      await updateEvento(editandoId, { data: edicao.data, descricao: descricaoFinal.trim(), presentes: edicao.presentes.trim(), etapa: edicao.tipo, fonte: fonteFinal.trim(), anexos: edicao.anexos });
      const { data: dataSalva, tipo: tipoSalvo } = edicao;
      setEditandoId(null);
      setEdicao(null);
      const entrouNaAgenda = apareceNaAgenda(tipoSalvo);
      mostrarToast(entrouNaAgenda ? avisoSalvoNaAgenda(esfera, dataSalva) : 'Salvo', 'sucesso', entrouNaAgenda ? 5000 : 3200);
    } catch (err) {
      mostrarToast(err.message || 'Falha ao salvar a edição. Tente novamente.', 'erro');
    }
  }

  return (
    <div className={`mt-3 border-t pt-3 ${claro ? 'border-blue-800' : 'border-slate-100 dark:border-slate-800'}`}>
      <ReguaEtapas status={captacao.status} claro={claro} />

      <p className={`mt-3 flex items-center gap-1.5 text-xs font-semibold ${claro ? 'text-blue-100' : 'text-slate-600 dark:text-slate-300'}`}>
        <LuClock className="h-3.5 w-3.5" /> Linha do tempo
      </p>

      {doCaptacao.length > 0 ? (
        <ol className={`mt-2 flex flex-col gap-3 border-l-2 pl-3 ${claro ? 'border-blue-800' : 'border-slate-100 dark:border-slate-800'}`}>
          {gruposPorDia.map((grupo) => {
            const corPrimeiro = corEtapa(grupo.itens[0].etapa);
            return (
              <li key={grupo.data} className="relative">
                <span className={`absolute -left-[17px] top-1 h-2 w-2 rounded-full ${corPrimeiro?.ponto || 'bg-red-500'}`} />
                <p className={`text-[11px] font-medium ${claro ? 'text-blue-200' : 'text-slate-400'}`}>{new Date(`${grupo.data}T00:00:00`).toLocaleDateString('pt-BR')}</p>
                <div className="mt-1 flex flex-col gap-2">
                  {grupo.itens.map((e) => {
                    const cor = corEtapa(e.etapa);
                    if (editandoId === e.id) {
                      return (
                        <div key={e.id} className="rounded-lg bg-slate-50 p-2 dark:bg-slate-800/60">
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <div>
                              <p className={labelClass}>Data</p>
                              <input type="date" className={inputClass} value={edicao.data} onChange={(ev) => setEdicao((p) => ({ ...p, data: ev.target.value }))} />
                            </div>
                            <div>
                              <p className={labelClass}>Tipo</p>
                              <select className={inputClass} value={edicao.tipo} onChange={(ev) => setEdicao((p) => ({ ...p, tipo: ev.target.value }))}>
                                <option value="">Sem tipo</option>
                                {opcoesTipoCom(edicao.tipo).map((t) => <option key={t} value={t}>{t}</option>)}
                              </select>
                            </div>
                            <div>
                              <p className={labelClass}>Quem esteve presente</p>
                              <input className={inputClass} value={edicao.presentes} onChange={(ev) => setEdicao((p) => ({ ...p, presentes: ev.target.value }))} />
                            </div>
                            <div>
                              <CampoTextoBase
                                label="Fonte"
                                rows={1}
                                valor={edicao.fonte}
                                tocado={edicao.fonteTocada}
                                template={TEMPLATE_FONTE}
                                onMudar={(v, t) => setEdicao((p) => ({ ...p, fonte: v, fonteTocada: t }))}
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <CampoTextoBase
                                label="Descrição"
                                required
                                rows={2}
                                valor={edicao.descricao}
                                tocado={edicao.descricaoTocada}
                                template={preencherTemplate(templateBrutoAndamento(edicao.tipo), valoresDaFicha(captacao))}
                                onMudar={(v, t) => setEdicao((p) => ({ ...p, descricao: v, descricaoTocada: t }))}
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <p className={labelClass}>Foto ou documento</p>
                              <div className="mt-1"><FileField anexos={edicao.anexos} onChange={(a) => setEdicao((p) => ({ ...p, anexos: a }))} /></div>
                            </div>
                          </div>
                          <div className="mt-2 flex gap-2">
                            <button type="button" onClick={salvarEdicao} className={btnGhost}>Salvar</button>
                            <button type="button" onClick={() => { setEditandoId(null); setEdicao(null); }} className="text-xs font-medium text-slate-400 hover:text-slate-600">Cancelar</button>
                          </div>
                        </div>
                      );
                    }
                    return (
                      <div key={e.id} className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          {e.etapa && <span className={`inline-block rounded-full px-1.5 py-0.5 text-[10px] font-medium ${cor.fundo} ${cor.texto}`}>{e.etapa}</span>}
                          <p className={`text-sm ${claro ? 'text-blue-50' : 'text-slate-700 dark:text-slate-200'}`}>
                            <TextoComCopiarSei texto={e.descricao} claro={claro} />
                          </p>
                          {e.presentes && <p className={`mt-0.5 text-[11px] ${claro ? 'text-blue-200' : 'text-slate-400'}`}>Presentes: {e.presentes}</p>}
                          {/* Toda fonte aparece; sem fonte e sem SEI no texto, vem o aviso padrão
                              (ver item 3 do complemento). Entrega mesclada não tem fonte própria. */}
                          {!e._entrega && (e.fonte || mostrarFonteSemNumero(e)) && (
                            <p className={`mt-0.5 text-[11px] ${claro ? 'text-blue-200' : 'text-slate-400'}`}>
                              {e.fonte ? <>Fonte: <TextoComCopiarSei texto={e.fonte} claro={claro} /></> : 'Fonte: registro da ASPAR'}
                            </p>
                          )}
                          <AnexosEvento anexos={e.anexos} />
                        </div>
                        {ehAssessoria && !e._entrega && (
                        <div className="flex shrink-0 items-center gap-2">
                          <button type="button" onClick={() => abrirEdicao(e)} className={claro ? 'text-blue-300 hover:text-cyan-300' : 'text-slate-300 hover:text-red-600'} aria-label="Editar andamento">
                            <LuPencil className="h-3.5 w-3.5" />
                          </button>
                          <button type="button" onClick={() => excluir(e.id)} className={claro ? 'text-blue-300 hover:text-cyan-300' : 'text-slate-300 hover:text-red-600'} aria-label="Remover andamento">
                            <LuTrash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className={`mt-1 text-xs ${claro ? 'text-blue-200' : 'text-slate-400'}`}>Nenhum andamento registrado ainda.</p>
      )}

      {terminal && (
        <p className={`mt-3 rounded-lg px-3 py-2 text-xs ${claro ? 'bg-blue-950/40 text-blue-100' : 'bg-slate-50 text-slate-500 dark:bg-slate-800/60 dark:text-slate-400'}`}>
          Arquivada — não vai destinar. Pode mudar a etapa de novo a qualquer momento, logo abaixo.
        </p>
      )}

      {!terminal && (
        <>
          <div className={`mt-4 rounded-xl border p-3 ${claro ? 'border-blue-800' : 'border-slate-100 dark:border-slate-800'}`}>
            <p className={`text-xs font-semibold ${claro ? 'text-blue-100' : 'text-slate-600 dark:text-slate-300'}`}>Adicionar andamento</p>
            <p className={`mt-0.5 text-[11px] ${claro ? 'text-blue-300' : 'text-slate-400'}`}>Um andamento é só um registro na linha do tempo (reunião, visita, ofício...) — não muda a etapa da captação sozinho. Pra mudar a etapa, use "Mudar etapa" logo abaixo.</p>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div>
                <p className={labelClass}>Data</p>
                <input type="date" className={inputClass} value={novo.data} onChange={(e) => setNovo((p) => ({ ...p, data: e.target.value }))} />
              </div>
              <div>
                <p className={labelClass}>Tipo</p>
                <select className={inputClass} value={novo.tipo} onChange={(e) => setNovo((p) => ({ ...p, tipo: e.target.value }))}>
                  <option value="">Sem tipo</option>
                  {TIPOS_ANDAMENTO.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div>
                <p className={labelClass}>Quem esteve presente</p>
                <input className={inputClass} value={novo.presentes} onChange={(e) => setNovo((p) => ({ ...p, presentes: e.target.value }))} placeholder="Nomes de quem participou" />
              </div>
              <div>
                <CampoTextoBase
                  label="Fonte"
                  rows={1}
                  valor={novo.fonte}
                  tocado={novo.fonteTocada}
                  template={TEMPLATE_FONTE}
                  onMudar={(v, t) => setNovo((p) => ({ ...p, fonte: v, fonteTocada: t }))}
                />
              </div>
              {ehAssessoria && (
              <div>
                <p className={labelClass}>Mudar etapa para... (opcional)</p>
                <select className={inputClass} value={etapaJunto} onChange={(e) => setEtapaJunto(e.target.value)}>
                  <option value="">Não mudar</option>
                  {[...ETAPAS_CAPTACAO.map((e) => e.valor), ETAPA_ARQUIVADO].filter((v) => v !== captacao.status).map((v) => <option key={v} value={v}>{v}</option>)}
                </select>
              </div>
              )}
              <div className="sm:col-span-2">
                <CampoTextoBase
                  label="Descrição"
                  required
                  rows={2}
                  valor={novo.descricao}
                  tocado={novo.descricaoTocada}
                  template={preencherTemplate(templateBrutoAndamento(novo.tipo), valoresDaFicha(captacao))}
                  onMudar={(v, t) => setNovo((p) => ({ ...p, descricao: v, descricaoTocada: t }))}
                />
              </div>
              <div className="sm:col-span-2">
                <p className={labelClass}>Foto ou documento</p>
                <div className="mt-1">
                  <FileField anexos={anexos} onChange={setAnexos} />
                </div>
              </div>
              {addStakeholder && (
                <div className="sm:col-span-2">
                  <p className={labelClass}>Conheceu um novo stakeholder nesse andamento?</p>
                  <CriarStakeholderInline parlamentares={parlamentares} addStakeholder={addStakeholder} parlamentarKeyPadrao={parlamentarKey} quartelId={captacao.quartelId || null} />
                </div>
              )}
            </div>
            <button type="button" disabled={salvando} onClick={registrar} className={`mt-3 flex items-center gap-1 ${claro ? 'rounded-lg border border-blue-300/60 px-3 py-1.5 text-xs font-medium text-blue-100 transition hover:border-cyan-300 hover:text-cyan-300' : btnGhost}`}>
              <LuPlus className="h-3.5 w-3.5" /> {salvando ? 'Registrando...' : 'Registrar andamento'}
            </button>
            {erro && <p className="mt-1 flex items-center gap-1 text-xs text-red-600"><LuTriangleAlert className="h-3 w-3" /> {erro}</p>}
          </div>
        </>
      )}

      <MudarEtapaBotao captacao={captacao} onMudarStatus={onMudarStatus} addEvento={addEvento} claro={claro} />
    </div>
  );
}
