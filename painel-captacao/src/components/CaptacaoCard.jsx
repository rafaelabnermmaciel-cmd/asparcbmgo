import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { LuPencil, LuTrash2, LuChevronDown, LuChevronUp, LuTruck, LuCalendarDays } from 'react-icons/lu';
import { fmtR, btnPrimary, btnGhost, statusBadgeClass, btnDanger, SeiBadge, EdicaoCaptacao } from './CaptacaoForm.jsx';
import { LinhaDoTempo, MudarEtapaBotao, AlertaParado } from './CaptacaoTimeline.jsx';
import OndeConferir from './OndeConferir.jsx';
import { formatarTelefone, BotoesTelefone } from './Telefone.jsx';
import { mostrarToast } from './Toast.jsx';
import { confirmar } from './ConfirmDialog.jsx';
import { useAuthContext } from '../lib/auth.js';
import {
  juntarPartes, tituloEntrega, linkParlamentarDaCaptacao, linkAssessoresDoParlamentar, primeiroAndamentoDoTipo, primeiroAndamentoComTrecho, primeiroAndamento,
  ondeEstaAgora, quemProcurarDestinacao, fmtDataBR, ETAPA_ARQUIVADO,
} from '../lib/data.js';

// Captada com valor zero mostra "Valor a confirmar", nunca "R$ 0,00" (ver item 5 do pedido).
function valorLabel(c) {
  if (c.origem === 'Ministerial') {
    if (!c.valorPrevisto) return c.status === 'Efetivamente captado' ? 'Valor a confirmar' : 'Valor a informar';
    if (c.status === 'Efetivamente captado') return fmtR(c.valorPrevisto);
    return `${fmtR(c.valorPrevisto)}${/estimad/i.test(c.observacoes || '') ? ' (valor estimado)' : ''}`;
  }
  if (!c.valorPrevisto) return c.status === 'Efetivamente captado' ? 'Valor a confirmar' : 'sem valor definido ainda';
  if (c.status === 'Efetivamente captado') return fmtR(c.valorPrevisto);
  return `${fmtR(c.valorPrevisto)} previsto`;
}

function LinhaResumo({ label, children, claro }) {
  return (
    <div className="flex flex-col gap-0.5 py-1.5">
      <p className={`text-[11px] font-medium uppercase tracking-wide ${claro ? 'text-blue-200' : 'text-slate-400'}`}>{label}</p>
      <div className={`break-words text-sm ${claro ? 'text-blue-50' : 'text-slate-700 dark:text-slate-200'}`}>{children}</div>
    </div>
  );
}

// Um contato do "Quem procurar" — nome, cargo (quando tem) e telefone com os botões de ligar/
// WhatsApp (quando tem telefone; achado só pelo nome na ficha pode não ter).
function ContatoLinha({ contato }) {
  return (
    <span className="flex flex-wrap items-center gap-2">
      <span>{contato.nome}{contato.cargo ? ` · ${contato.cargo}` : ''}</span>
      {contato.telefone && (
        <span className="flex items-center gap-1 text-xs">
          {formatarTelefone(contato.telefone)}
          <BotoesTelefone telefone={contato.telefone} />
        </span>
      )}
    </span>
  );
}

// Quadro-resumo no topo da destinação aberta: quem destinou, quando, quanto, pra onde, onde
// está agora, quem procurar e onde conferir — pra quem abre a ficha entender sem perguntar a
// ninguém (ver objetivo do complemento). O que faltar vira "Não informado", só pra assessoria —
// o militar só vê o que ele já pode ver, sem o aviso de "faltando".
function ResumoDestinacao({ captacao: c, eventos, entregasLigadas, parlamentares, stakeholders, assessores, esfera, ehAssessoria, claro, updateCaptacao }) {
  const eventosDaCaptacao = useMemo(() => eventos.filter((e) => e.captacao_id === c.id), [eventos, c.id]);
  const ministerial = c.origem === 'Ministerial';
  const linkParlamentar = linkParlamentarDaCaptacao(esfera, parlamentares, c);

  // "Em articulação"/"Confirmado verbalmente" e destinação arquivada ainda não são destinação
  // de verdade — é só um pedido (ver item 2 da correção do Resumo): troca os rótulos e a fonte
  // do "Quando" muda pra quando o PEDIDO foi feito, não quando foi indicado/empenhado.
  const ehPedido = c.status === 'Em articulação' || c.status === 'Confirmado verbalmente' || c.status === ETAPA_ARQUIVADO;

  const quando = useMemo(() => {
    if (ehPedido) {
      return primeiroAndamentoDoTipo(eventosDaCaptacao, 'Pedido oficial do CBMGO')
        || primeiroAndamentoComTrecho(eventosDaCaptacao, 'Ofício entregue')
        || primeiroAndamento(eventosDaCaptacao);
    }
    return primeiroAndamentoDoTipo(eventosDaCaptacao, 'Indicação do parlamentar') || primeiroAndamentoDoTipo(eventosDaCaptacao, 'Empenho federal');
  }, [eventosDaCaptacao, ehPedido]);
  const onde = useMemo(() => ondeEstaAgora(c, eventosDaCaptacao, entregasLigadas), [c, eventosDaCaptacao, entregasLigadas]);
  const quem = useMemo(
    () => quemProcurarDestinacao(c, stakeholders, assessores, eventosDaCaptacao),
    [c, stakeholders, assessores, eventosDaCaptacao]
  );
  const linkAssessores = linkAssessoresDoParlamentar(esfera, parlamentares, c.parlamentarKey);

  const [editandoOnde, setEditandoOnde] = useState(false);
  const [atual, setAtual] = useState(c.situacaoAtual || '');
  const [corrigirData, setCorrigirData] = useState(false);
  const [dataCorrigida, setDataCorrigida] = useState(c.situacaoEm || '');
  const [salvandoOnde, setSalvandoOnde] = useState(false);

  async function salvarOnde() {
    setSalvandoOnde(true);
    try {
      const patch = { situacaoAtual: atual.trim() };
      if (corrigirData && dataCorrigida) patch.situacaoEm = dataCorrigida;
      await updateCaptacao(c.id, patch);
      mostrarToast('Salvo');
      setEditandoOnde(false);
      setCorrigirData(false);
    } catch (err) {
      mostrarToast(err.message || 'Falha ao salvar. Tente novamente.', 'erro');
    } finally {
      setSalvandoOnde(false);
    }
  }

  const naoInformado = ehAssessoria ? 'Não informado' : '';
  const corLink = claro ? 'text-cyan-300' : 'text-red-600';

  return (
    <div className={`mb-3 rounded-xl p-3 ${claro ? 'bg-white/10' : 'bg-slate-50 dark:bg-slate-800/60'}`}>
      <p className={`text-[11px] font-semibold uppercase tracking-wide ${claro ? 'text-blue-200' : 'text-slate-400'}`}>Resumo</p>
      <div className={`divide-y ${claro ? 'divide-white/10' : 'divide-slate-200 dark:divide-slate-700'}`}>
        <LinhaResumo label={ehPedido ? 'Pedido feito a' : 'Quem destinou'} claro={claro}>
          {ministerial
            ? (c.orgao || naoInformado)
            : linkParlamentar
              ? <Link to={linkParlamentar} className={`font-medium hover:underline ${corLink}`}>{c.parlamentarNome}</Link>
              : (c.parlamentarNome || naoInformado)}
        </LinhaResumo>
        <LinhaResumo label={ehPedido ? 'Pedido em' : 'Quando'} claro={claro}>
          {quando ? `${fmtDataBR(quando.data)} · Fonte: ${quando.fonte || 'registro da ASPAR'}` : 'Data não informada'}
        </LinhaResumo>
        <LinhaResumo label={ehPedido ? 'Valor pedido' : 'Quanto'} claro={claro}>
          {c.valorPrevisto ? fmtR(c.valorPrevisto) : (naoInformado || 'Valor a confirmar')}
        </LinhaResumo>
        <LinhaResumo label="Para onde" claro={claro}>
          {juntarPartes([c.quartelNome, c.municipio]) || naoInformado}
        </LinhaResumo>
        <LinhaResumo label="Onde está agora" claro={claro}>
          {editandoOnde ? (
            <div className="flex flex-col gap-2">
              <input
                className={`w-full rounded-lg border px-2.5 py-1.5 text-sm outline-none ${claro ? 'border-blue-700 bg-white/10 text-white placeholder:text-blue-300' : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'}`}
                value={atual}
                onChange={(e) => setAtual(e.target.value)}
                placeholder="Ex: Aguardando empenho, Em licitação, Obra em execução..."
                autoFocus
              />
              {!corrigirData ? (
                <button type="button" onClick={() => setCorrigirData(true)} className={`self-start text-xs font-medium underline ${corLink}`}>Corrigir a data</button>
              ) : (
                <input
                  type="date"
                  className={`w-auto rounded-lg border px-2.5 py-1.5 text-sm outline-none ${claro ? 'border-blue-700 bg-white/10 text-white' : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'}`}
                  value={dataCorrigida}
                  onChange={(e) => setDataCorrigida(e.target.value)}
                />
              )}
              <div className="flex gap-2">
                <button type="button" disabled={salvandoOnde} onClick={salvarOnde} className={btnPrimary}>{salvandoOnde ? 'Salvando...' : 'Salvar'}</button>
                <button type="button" onClick={() => { setEditandoOnde(false); setAtual(c.situacaoAtual || ''); setCorrigirData(false); }} className={btnGhost}>Cancelar</button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <span>{onde ? [onde.texto, onde.dataLabel].filter(Boolean).join(' · ') : naoInformado}</span>
              {ehAssessoria && (
                <button type="button" onClick={() => setEditandoOnde(true)} className={`text-xs font-medium underline ${corLink}`}>Editar</button>
              )}
            </div>
          )}
        </LinhaResumo>
        <LinhaResumo label="Quem procurar" claro={claro}>
          {quem ? (
            <div className="flex flex-col gap-1.5">
              {quem.principais.map((contato, i) => <ContatoLinha key={`${contato.nome}-${i}`} contato={contato} />)}
              {/* "No gabinete"/"Em Goiânia" — só quando esse contato ainda não apareceu em cima
                  (ver correção, item 4); o link "Ver todos" aparece do lado dela, ou sozinho
                  quando o contato principal já é do gabinete/Goiânia (sem repetir a linha). */}
              {quem.gabinete && (
                <div className={`flex flex-wrap items-center gap-2 text-xs ${claro ? 'text-blue-200' : 'text-slate-400'}`}>
                  <span><span className="font-medium">{quem.gabinete.rotulo}:</span> <ContatoLinha contato={quem.gabinete} /></span>
                  {linkAssessores && <Link to={linkAssessores} className={`font-medium underline ${corLink}`}>Ver todos os assessores</Link>}
                </div>
              )}
              {!quem.gabinete && quem.linkAssessores && linkAssessores && (
                <Link to={linkAssessores} className={`self-start text-xs font-medium underline ${corLink}`}>Ver todos os assessores</Link>
              )}
            </div>
          ) : naoInformado}
        </LinhaResumo>
      </div>
      <OndeConferir captacao={c} claro={claro} />
    </div>
  );
}

function corSituacaoEntrega(s) {
  if (s === 'Realizada') return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300';
  if (s === 'Planejada') return 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300';
  return 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300';
}

// Cartão único de captação, reaproveitado em todas as telas que mostram uma captação (ficha do
// parlamentar, Adicionar andamento, Destinações) — mesmo cabeçalho, mesmo "Mudar etapa" sempre
// visível no topo, mesma linha do tempo quando expandido. "Todos os anos têm o mesmo cartão, a
// mesma linha do tempo e os mesmos botões" (ver pedido).
export default function CaptacaoCard({
  captacao: c,
  eventos, addEvento, updateEvento, removeEvento,
  updateCaptacao, removeCaptacao,
  quarteis, militares, parlamentares, stakeholders, captacoes, addStakeholder,
  quartelFixoId,
  mostrarParlamentar = true,
  linkFichaTo,
  domId,
  destaque = false,
  abertaInicial = false,
  esfera,
  entregas,
  agenda,
  assessores,
}) {
  const entregasLigadas = entregas?.filter((e) => e.captacao_id === c.id) || [];
  const compromissosLigados = agenda?.filter((a) => a.captacoesIds?.includes(c.id)) || [];
  const [aberta, setAberta] = useState(abertaInicial);
  const [editando, setEditando] = useState(false);
  // "Mudar etapa", "Editar", "Excluir", desfecho e contingenciado somem pro militar — o banco já
  // recusa essas escritas, a tela só não precisa oferecer o botão (ver item 6 do pedido).
  const { tipo: tipoUsuario } = useAuthContext();
  const ehAssessoria = tipoUsuario === 'assessoria';

  // Destinação ministerial ganha uma caixa azul-escura pra se destacar na lista — ver item 1a
  // do pedido. "claro" é repassado pros componentes reaproveitados (SEI, copiar, Mudar etapa,
  // linha do tempo) pra manter o texto legível em cima do fundo escuro.
  const ministerial = c.origem === 'Ministerial';
  const quemOuOrgao = ministerial ? c.orgao || 'Órgão não informado' : c.parlamentarNome;
  const local = c.quartelNome || c.municipio;
  // "Onde está agora" também na lista fechada, abaixo do parlamentar e do valor (ver item 2 do
  // complemento) — mesma lógica do resumo (situacao_atual, senão entrega, senão último andamento).
  const eventosDaCaptacao = useMemo(() => eventos?.filter((e) => e.captacao_id === c.id) || [], [eventos, c.id]);
  const ondeAgoraFechado = useMemo(() => ondeEstaAgora(c, eventosDaCaptacao, entregasLigadas), [c, eventosDaCaptacao, entregasLigadas]);

  async function excluir() {
    if (!(await confirmar({ titulo: 'Excluir destinação', mensagem: `Excluir a captação "${c.objeto}"? Essa ação não pode ser desfeita.`, textoConfirmar: 'Excluir', perigo: true }))) return;
    try {
      await removeCaptacao(c.id);
      mostrarToast('Excluído');
    } catch (err) {
      mostrarToast(err.message || 'Falha ao excluir. Tente novamente.', 'erro');
    }
  }

  async function alternarContingenciado() {
    try {
      await updateCaptacao(c.id, { contingenciado: !c.contingenciado });
      mostrarToast('Salvo');
    } catch (err) {
      mostrarToast(err.message || 'Falha ao atualizar. Tente novamente.', 'erro');
    }
  }

  return (
    <div
      id={domId}
      className={`rounded-xl border transition ${
        ministerial
          ? 'border-blue-900 bg-[#0f1f3d] dark:border-blue-500/60 dark:bg-[#15296b] dark:ring-1 dark:ring-blue-500/40'
          : 'border-slate-100 dark:border-slate-800'
      } ${destaque ? 'ring-2 ring-red-400 ring-offset-2 dark:ring-offset-slate-950' : ''}`}
    >
      <div className="flex w-full flex-col gap-2 p-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1 cursor-pointer" onClick={() => { setAberta((v) => !v); setEditando(false); }}>
          <p className={`text-sm font-medium ${ministerial ? 'text-white' : 'text-slate-800 dark:text-slate-100'}`}>
            {juntarPartes([c.objeto, local])} {c.anoLoa && <span className={`font-normal ${ministerial ? 'text-blue-200' : 'text-slate-400'}`}>· LOA {c.anoLoa}</span>}
          </p>
          <p className={`mt-0.5 text-xs ${ministerial ? 'text-blue-100' : 'text-slate-500'}`}>
            {juntarPartes([mostrarParlamentar ? quemOuOrgao : null, valorLabel(c)])}
          </p>
          {ondeAgoraFechado && (
            <p className={`mt-0.5 break-words text-xs ${ministerial ? 'text-blue-300' : 'text-slate-400'}`}>
              Onde está agora: {[ondeAgoraFechado.texto, ondeAgoraFechado.dataLabel].filter(Boolean).join(' · ')}
            </p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {ehAssessoria && (
            <MudarEtapaBotao compact claro={ministerial} captacao={c} onMudarStatus={(status) => updateCaptacao(c.id, { status })} addEvento={addEvento} onAlternarContingenciado={alternarContingenciado} />
          )}
          <button type="button" onClick={() => setAberta((v) => !v)} className={`flex h-11 w-11 items-center justify-center ${ministerial ? 'text-blue-200' : 'text-slate-400'}`}>
            {aberta ? <LuChevronUp className="h-4 w-4" /> : <LuChevronDown className="h-4 w-4" />}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 px-3 pb-3">
        <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-medium ${statusBadgeClass(c.status)}`}>{c.status}</span>
        {ministerial && <span className="inline-block rounded-full border border-blue-300/60 bg-blue-950/40 px-2 py-0.5 text-[11px] font-medium text-blue-100">Ministerial</span>}
        {c.contingenciado && <span className="inline-block rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:bg-amber-500/10 dark:text-amber-400">Contingenciado</span>}
        <SeiBadge processoSei={c.processoSei} contrato={c.contrato} claro={ministerial} />
        <AlertaParado captacao={c} eventos={eventos} />
      </div>

      {aberta && (
        <div className={`border-t p-3 ${ministerial ? 'border-blue-800' : 'border-slate-100 dark:border-slate-800'}`}>
          <ResumoDestinacao
            captacao={c}
            eventos={eventos}
            entregasLigadas={entregasLigadas}
            parlamentares={parlamentares}
            stakeholders={stakeholders}
            assessores={assessores}
            esfera={esfera}
            ehAssessoria={ehAssessoria}
            claro={ministerial}
            updateCaptacao={updateCaptacao}
          />
          <div className="flex flex-wrap items-center gap-3">
            {linkFichaTo && (
              <Link to={linkFichaTo} className={`text-xs font-medium hover:underline ${ministerial ? 'text-cyan-300' : 'text-red-600'}`}>Ver na ficha do parlamentar →</Link>
            )}
          </div>
          {ehAssessoria && entregasLigadas.length > 0 && (
            <div className={`mt-2 flex flex-col gap-1.5 rounded-lg p-2 ${ministerial ? 'bg-blue-950/40' : 'bg-slate-50 dark:bg-slate-800/60'}`}>
              <p className={`flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide ${ministerial ? 'text-blue-200' : 'text-slate-400'}`}>
                <LuTruck className="h-3 w-3" /> Entregas ligadas
              </p>
              {entregasLigadas.map((e) => {
                const data = e.situacao === 'Realizada' ? e.data_cerimonia : e.data_chegada;
                return (
                  <div key={e.id} className={`flex flex-wrap items-center gap-2 text-xs ${ministerial ? 'text-blue-100' : 'text-slate-600 dark:text-slate-300'}`}>
                    {esfera ? (
                      <Link to={`/${esfera}/entregas?busca=${encodeURIComponent(e.prefixo || e.objeto || '')}`} className={`font-medium hover:underline ${ministerial ? 'text-cyan-300' : 'text-red-600'}`}>{tituloEntrega(e)}</Link>
                    ) : (
                      <span className="font-medium">{tituloEntrega(e)}</span>
                    )}
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${corSituacaoEntrega(e.situacao)}`}>{e.situacao}</span>
                    {data && <span className={ministerial ? 'text-blue-300' : 'text-slate-400'}>{new Date(`${data}T00:00:00`).toLocaleDateString('pt-BR')}</span>}
                  </div>
                );
              })}
            </div>
          )}
          {compromissosLigados.length > 0 && (
            <div className={`mt-2 flex flex-col gap-1.5 rounded-lg p-2 ${ministerial ? 'bg-blue-950/40' : 'bg-slate-50 dark:bg-slate-800/60'}`}>
              <p className={`flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide ${ministerial ? 'text-blue-200' : 'text-slate-400'}`}>
                <LuCalendarDays className="h-3 w-3" /> Compromissos ligados
              </p>
              {compromissosLigados.map((a) => (
                <div key={a.id} className={`flex flex-wrap items-center gap-2 text-xs ${ministerial ? 'text-blue-100' : 'text-slate-600 dark:text-slate-300'}`}>
                  {esfera ? (
                    <Link to={`/${esfera}/agenda?busca=${encodeURIComponent(a.titulo)}`} className={`font-medium hover:underline ${ministerial ? 'text-cyan-300' : 'text-red-600'}`}>{a.titulo}</Link>
                  ) : (
                    <span className="font-medium">{a.titulo}</span>
                  )}
                  <span className={ministerial ? 'text-blue-300' : 'text-slate-400'}>{new Date(a.inicio).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}</span>
                </div>
              ))}
            </div>
          )}
          {editando ? (
            <EdicaoCaptacao
              captacao={c}
              quarteis={quarteis}
              militares={militares}
              parlamentares={parlamentares}
              stakeholders={stakeholders}
              captacoes={captacoes}
              quartelFixoId={quartelFixoId}
              onCancelar={() => setEditando(false)}
              onSalvar={async (payload) => { await updateCaptacao(c.id, payload); setEditando(false); }}
            />
          ) : (
            <>
              {/* "Stakeholder / contato-chave" não repete aqui — já aparece em "Quem procurar",
                  no Resumo lá em cima (ver item 1 da correção). */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {c.responsavel && <InfoMini label="Responsável" value={c.responsavel} claro={ministerial} />}
              </div>
              {/* Texto inteiro, com as quebras de linha preservadas (ver item 15 do pedido) —
                  nunca resumido ou cortado. O título só vira "De onde veio o recurso" quando já
                  foi efetivamente captado; nas outras etapas é só "Descrição" (ver item 5). */}
              {c.observacoes && (
                <div className={`mt-3 rounded-xl p-3 ${ministerial ? 'bg-white/10' : 'bg-slate-50 dark:bg-slate-800/60'}`}>
                  <p className={`text-[11px] font-medium uppercase tracking-wide ${ministerial ? 'text-blue-200' : 'text-slate-400'}`}>{c.status === 'Efetivamente captado' ? 'De onde veio o recurso' : 'Descrição'}</p>
                  <p className={`mt-1 whitespace-pre-line break-words text-sm ${ministerial ? 'text-white' : 'text-slate-700 dark:text-slate-200'}`}>{c.observacoes}</p>
                </div>
              )}
              {ehAssessoria && (
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditando(true)}
                  className={`flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium ${ministerial ? 'border-blue-700 text-blue-100 hover:border-cyan-300 hover:text-cyan-300' : 'border-slate-200 text-slate-500 hover:border-red-300 hover:text-red-600 dark:border-slate-700 dark:text-slate-400'}`}
                >
                  <LuPencil className="h-3 w-3" /> Editar
                </button>
                <button type="button" onClick={excluir} className={`flex items-center gap-1 ${ministerial ? 'rounded-lg border border-red-400/60 px-3 py-1.5 text-xs font-medium text-red-300 transition hover:bg-red-500/10' : btnDanger}`}>
                  <LuTrash2 className="h-3 w-3" /> Excluir
                </button>
              </div>
              )}
              <LinhaDoTempo
                captacao={c}
                eventos={eventos}
                addEvento={addEvento}
                updateEvento={updateEvento}
                removeEvento={removeEvento}
                onMudarStatus={(status) => updateCaptacao(c.id, { status })}
                parlamentares={parlamentares}
                addStakeholder={addStakeholder}
                claro={ministerial}
                entregasLigadas={entregasLigadas}
                esfera={esfera}
              />
            </>
          )}
        </div>
      )}
    </div>
  );
}

function InfoMini({ label, value, claro }) {
  return (
    <div className="min-w-0">
      <p className={`text-[11px] font-medium uppercase tracking-wide ${claro ? 'text-blue-200' : 'text-slate-400'}`}>{label}</p>
      <p className={`mt-1 break-words text-sm font-medium ${claro ? 'text-white' : 'text-slate-700 dark:text-slate-200'}`}>{value}</p>
    </div>
  );
}
