import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LuPencil, LuTrash2, LuSmartphone, LuTruck, LuClock } from 'react-icons/lu';
import { nomesCompromisso, captacoesDoCompromisso, instanteFimDoCompromisso, TIPOS_ANDAMENTO, rotuloTipoAgenda, chaveDiaSP } from '../lib/data.js';
import { inputClass, labelClass, btnPrimary, btnGhost, btnDanger } from './CaptacaoForm.jsx';
import { ModalCompromisso, formDeCompromisso, paraCampoData } from './AgendaForm.jsx';
import { TextoComCopiarSei, mostrarFonteSemNumero } from './CaptacaoTimeline.jsx';
import { icsCompleto, baixarIcs } from '../lib/ics.js';
import { mostrarToast } from './Toast.jsx';

// Cor por tipo — usada tanto na etiqueta do cartão quanto na bolinha do calendário. Entrega
// ganha cor própria (âmbar), pra se diferenciar visualmente dos compromissos da agenda (ver
// item 4 do pedido original).
export function corTipoAgenda(c) {
  if (c.origem === 'entrega') return 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300';
  // Andamento do tipo "Solenidade" aparece com o nome e a cor de "Cerimônia" (ver item 3 da
  // correção) — cai no mesmo indigo dos outros compromissos, não no azul de "Andamento".
  if (c.origem === 'andamento' && c.tipo !== 'Cerimônia') return 'bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300';
  if (c.importante) return 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300';
  return 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300';
}

// Separa claramente o que ainda vai acontecer ("Compromisso") do que já aconteceu ("Registro"),
// com cor e nome própria. Andamento usa o dia dele mesmo (hoje ou passado já é Registro — nunca
// espera virar meia-noite como o jaPassou genérico); agenda e entrega continuam pelo jaPassou
// de sempre (ver correção da Agenda, item 4).
export function ehRegistroPassado(c, jaPassou) {
  if (c.origem === 'andamento') return chaveDiaSP(c.inicio) <= chaveDiaSP(new Date().toISOString());
  return jaPassou;
}
export function corCompromissoOuRegistro(ehRegistro) {
  return ehRegistro
    ? 'bg-slate-100 text-slate-600 dark:bg-slate-700/60 dark:text-slate-300'
    : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300';
}

function horaCompromisso(iso) {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
}

function tipoAndamentoSugerido(tipoAgenda) {
  if (tipoAgenda === 'Cerimônia') return 'Solenidade';
  if (['Reunião', 'Visita', 'Audiência'].includes(tipoAgenda)) return 'Tratativa com o gabinete';
  return '';
}

function slugify(s) {
  return (s || 'compromisso').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 48) || 'compromisso';
}

// Link pro cartão da destinação: vai pra ficha do parlamentar dela (com âncora) quando existe
// ficha; senão cai pra Destinações filtrada pelo objeto (mesmo padrão já usado em
// Entregas.jsx/CaptacaoCard.jsx).
function linkDestinacao(c, parlamentares, esfera) {
  const p = parlamentares.find((x) => `${x.casa}:${x.id}` === c.parlamentarKey);
  return p ? `/${esfera}/parlamentares/${p.casa}/${p.id}?destinacao=cap-${c.id}` : `/${esfera}/destinacoes?busca=${encodeURIComponent(c.objeto)}`;
}

// Bolinha compacta mostrada dentro de uma célula do calendário (mês/semana) — só leitura, o
// clique é sempre no dia inteiro (ver Agenda.jsx). Mostra o primeiro nome ligado e "+N" quando
// houver mais de um (ver item 3 do complemento).
export function ChipCompromisso({ compromisso: c, parlamentares }) {
  const nomes = nomesCompromisso(c, parlamentares);
  return (
    <div className={`truncate rounded-full px-2 py-1 text-xs font-medium leading-tight ${corTipoAgenda(c)}`} title={c.titulo}>
      {!c.diaInteiro && <span className="mr-1 opacity-70">{horaCompromisso(c.inicio)}</span>}
      {c.titulo}
      {nomes.length > 0 && <span className="ml-1 opacity-70">· {nomes[0]}{nomes.length > 1 ? ` +${nomes.length - 1}` : ''}</span>}
    </div>
  );
}

// Cartão completo de um compromisso (agenda ou entrega) — reaproveitado na Lista da Agenda, no
// painel do dia (Mês/Semana) e no bloco "Agenda" da ficha do parlamentar. Entrega não edita,
// não exclui e não "registra na linha do tempo" por aqui — isso já existe na aba Entregas.
export default function CompromissoCard({
  compromisso: c,
  parlamentares,
  captacoes,
  esfera,
  updateCompromisso,
  removeCompromisso,
  addEvento,
  abertoInicial = false,
}) {
  const navigate = useNavigate();
  const [aberto, setAberto] = useState(abertoInicial);
  const [editando, setEditando] = useState(false);
  const [confirmarExcluir, setConfirmarExcluir] = useState(false);

  const ehEntrega = c.origem === 'entrega';
  const ehAndamento = c.origem === 'andamento';
  const nomes = nomesCompromisso(c, parlamentares);
  const destinacoesLigadas = captacoesDoCompromisso(c, captacoes);
  const jaPassou = instanteFimDoCompromisso(c) < Date.now();
  const ehRegistro = ehRegistroPassado(c, jaPassou);

  // Andamento com uma destinação só abre direto a ficha (ver item 8 do complemento) — editar e
  // excluir continuam só na linha do tempo da destinação, nunca pela Agenda.
  function aoClicarTitulo() {
    if (ehAndamento && destinacoesLigadas.length === 1) {
      navigate(linkDestinacao(destinacoesLigadas[0], parlamentares, esfera));
      return;
    }
    setAberto((v) => !v);
  }

  async function excluir() {
    try {
      await removeCompromisso(c.id);
      setConfirmarExcluir(false);
      mostrarToast('Excluído');
    } catch (err) {
      mostrarToast(err.message || 'Falha ao excluir. Tente novamente.', 'erro');
    }
  }

  function baixarItemIcs() {
    const comNomes = { ...c, parlamentaresNomes: nomes };
    baixarIcs(`${slugify(c.titulo)}.ics`, icsCompleto([comNomes]));
  }

  return (
    <div className="rounded-2xl border border-slate-100 dark:border-slate-800">
      <div className="flex w-full flex-wrap items-start justify-between gap-2 p-3">
        <div className="min-w-0 flex-1 cursor-pointer" onClick={aoClicarTitulo}>
          <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium text-slate-800 dark:text-slate-100">
            {ehEntrega && <LuTruck className="h-3.5 w-3.5 shrink-0 text-amber-500" />}
            {ehAndamento && c.tipo !== 'Cerimônia' && <LuClock className="h-3.5 w-3.5 shrink-0 text-blue-500" />}
            {c.titulo}
            <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${corTipoAgenda(c)}`}>{rotuloTipoAgenda(c.tipo) || (ehEntrega ? 'Entrega' : 'Compromisso')}</span>
            <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${corCompromissoOuRegistro(ehRegistro)}`}>{ehRegistro ? 'Registro' : 'Compromisso'}</span>
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {new Date(c.inicio).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric' })}
            {!c.diaInteiro && ` · ${horaCompromisso(c.inicio)}`}
            {c.local && ` · ${c.local}`}
          </p>
          {nomes.length > 0 && <p className="mt-0.5 truncate text-xs text-slate-400">{nomes.join(', ')}</p>}
        </div>
      </div>

      {editando && (
        <ModalCompromisso
          titulo="Editar compromisso"
          inicial={formDeCompromisso(c)}
          parlamentares={parlamentares}
          captacoes={captacoes}
          textoBotao="Salvar"
          onFechar={() => setEditando(false)}
          onSalvar={async (payload) => { await updateCompromisso(c.id, payload); setEditando(false); }}
        />
      )}

      {aberto && (
        <div className="border-t border-slate-100 p-3 dark:border-slate-800">
          <>
              {nomes.length > 0 && (
                <p className="text-xs text-slate-500">
                  Parlamentares:{' '}
                  {c.parlamentaresKeys?.length ? (
                    c.parlamentaresKeys.map((k, i) => {
                      const p = parlamentares.find((x) => `${x.casa}:${x.id}` === k);
                      const nome = p?.nome || nomes[i];
                      if (!nome) return null;
                      return (
                        <span key={k}>
                          {i > 0 && ', '}
                          {p ? (
                            <Link to={`/${esfera}/parlamentares/${p.casa}/${p.id}`} className="font-medium text-red-600 hover:underline dark:text-red-400">{nome}</Link>
                          ) : nome}
                        </span>
                      );
                    })
                  ) : nomes.join(', ')}
                </p>
              )}
              {ehAndamento && c.orgao && <p className="text-xs text-slate-500">Órgão: {c.orgao}</p>}
              {destinacoesLigadas.length > 0 && (
                <div className="mt-1.5 flex flex-col gap-1">
                  <p className={labelClass}>Destinações ligadas</p>
                  {destinacoesLigadas.map((cap) => (
                    <Link key={cap.id} to={linkDestinacao(cap, parlamentares, esfera)} className="text-xs font-medium text-red-600 hover:underline dark:text-red-400">
                      {cap.objeto} · {cap.quartelNome || cap.municipio || 'sem quartel'} · LOA {cap.anoLoa || '—'} →
                    </Link>
                  ))}
                </div>
              )}
              {c.tema && <p className="mt-1.5 text-xs text-slate-500">Tema: <TextoComCopiarSei texto={c.tema} /></p>}
              {c.convidados && <p className="mt-1 text-xs text-slate-500">Convidados: {c.convidados}</p>}
              {/* Texto do andamento, sem cortar (ver item 2 do complemento da Agenda). Mais de
                  um andamento na mesma destinação/dia vira uma lista, uma linha por andamento
                  (etapa: texto), sem apagar nenhum. Cada um mostra sua fonte e ganha botão
                  copiar em cima de todo número de SEI, no texto ou na fonte (ver item 4). */}
              {ehAndamento ? (
                <div className="mt-1 flex flex-col gap-1.5">
                  {(c.itensAndamento || []).map((it, i) => (
                    <div key={it.idEvento ?? i} className="text-xs text-slate-500">
                      <p className="whitespace-pre-line break-words">
                        {(c.itensAndamento.length > 1 ? `${it.tipo || 'Andamento'}: ` : 'Andamento: ')}
                        <TextoComCopiarSei texto={it.descricao} />
                      </p>
                      {(it.fonte || mostrarFonteSemNumero(it)) && (
                        <p className="mt-0.5 text-slate-400">
                          Fonte: {it.fonte ? <TextoComCopiarSei texto={it.fonte} /> : 'registro da ASPAR'}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                c.observacoes && (
                  <p className="mt-1 whitespace-pre-line break-words text-xs text-slate-500">
                    <TextoComCopiarSei texto={c.observacoes} />
                  </p>
                )
              )}
              {(c.comissao || c.proposicao) && (
                <p className="mt-1 text-xs text-slate-400">{[c.comissao, c.proposicao].filter(Boolean).join(' · ')}</p>
              )}
              {ehEntrega && (
                <Link to={`/${esfera}/entregas?busca=${encodeURIComponent(c.titulo)}`} className="mt-2 inline-block text-xs font-medium text-red-600 hover:underline dark:text-red-400">
                  Ver na aba Entregas →
                </Link>
              )}

              {/* Andamento: só leitura por aqui — editar/excluir continuam na linha do tempo da
                  própria destinação (ver item 8 do complemento). */}
              {!ehAndamento && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button type="button" onClick={baixarItemIcs} className={btnGhost}>
                    <span className="flex items-center gap-1"><LuSmartphone className="h-3 w-3" /> Adicionar ao celular</span>
                  </button>
                  {!ehEntrega && (
                    <>
                      <button type="button" onClick={() => setEditando(true)} className={btnGhost}>
                        <span className="flex items-center gap-1"><LuPencil className="h-3 w-3" /> Editar</span>
                      </button>
                      {confirmarExcluir ? (
                        <span className="flex items-center gap-1.5 text-xs">
                          Excluir mesmo?
                          <button type="button" onClick={excluir} className={btnDanger}>Sim, excluir</button>
                          <button type="button" onClick={() => setConfirmarExcluir(false)} className={btnGhost}>Cancelar</button>
                        </span>
                      ) : (
                        <button type="button" onClick={() => setConfirmarExcluir(true)} className={btnDanger}>
                          <span className="flex items-center gap-1"><LuTrash2 className="h-3 w-3" /> Excluir</span>
                        </button>
                      )}
                    </>
                  )}
                </div>
              )}

              {!ehEntrega && !ehAndamento && jaPassou && destinacoesLigadas.length > 0 && (
                <RegistrarNaLinhaDoTempo compromisso={c} captacoesLigadas={destinacoesLigadas} addEvento={addEvento} />
              )}
            </>
        </div>
      )}
    </div>
  );
}

// "Depois da data, mostre o botão 'Registrar na linha do tempo', só quando houver destinação
// ligada: ele abre o formulário de andamento já preenchido, pra a pessoa conferir e salvar." —
// o compromisso em si nunca muda etapa nem soma valor sozinho (ver item 7 do complemento); isto
// aqui só cria, por conta própria, um andamento normal (mesma addEvento usada em
// CaptacaoTimeline.jsx) em cada destinação marcada.
function RegistrarNaLinhaDoTempo({ compromisso, captacoesLigadas, addEvento }) {
  const [aberto, setAberto] = useState(false);
  const [marcadas, setMarcadas] = useState(() => captacoesLigadas.map((c) => c.id));
  const [descricao, setDescricao] = useState(`${compromisso.tipo || 'Compromisso'}: ${compromisso.titulo}`);
  const [tipoAndamento, setTipoAndamento] = useState(tipoAndamentoSugerido(compromisso.tipo));
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState(null);
  const [feito, setFeito] = useState(false);

  async function registrar() {
    if (!marcadas.length) { setErro('Marque ao menos uma destinação.'); return; }
    setErro(null);
    setSalvando(true);
    try {
      const data = paraCampoData(compromisso.inicio);
      for (const id of marcadas) {
        await addEvento({ captacao_id: id, data, descricao: descricao.trim() || compromisso.titulo, presentes: '', etapa: tipoAndamento, anexos: [] });
      }
      setFeito(true);
      setAberto(false);
    } catch (err) {
      setErro(err.message || 'Falha ao registrar. Tente novamente.');
    } finally {
      setSalvando(false);
    }
  }

  if (feito) return <p className="mt-2 text-xs font-medium text-emerald-600">✓ Registrado na linha do tempo.</p>;

  if (!aberto) {
    return (
      <button type="button" onClick={() => setAberto(true)} className="mt-2 text-xs font-medium text-red-600 hover:text-red-700 dark:text-red-400">
        Registrar na linha do tempo
      </button>
    );
  }

  return (
    <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/40">
      {captacoesLigadas.length > 1 && (
        <>
          <p className={labelClass}>Em quais destinações registrar?</p>
          <div className="mt-1 flex flex-col gap-1">
            {captacoesLigadas.map((c) => (
              <label key={c.id} className="flex cursor-pointer items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  className="h-3.5 w-3.5 accent-red-600"
                  checked={marcadas.includes(c.id)}
                  onChange={() => setMarcadas((m) => (m.includes(c.id) ? m.filter((x) => x !== c.id) : [...m, c.id]))}
                />
                {c.objeto}
              </label>
            ))}
          </div>
        </>
      )}
      <p className={`${labelClass} mt-2`}>Tipo de andamento</p>
      <select className={inputClass} value={tipoAndamento} onChange={(e) => setTipoAndamento(e.target.value)}>
        <option value="">Selecione...</option>
        {TIPOS_ANDAMENTO.map((t) => <option key={t} value={t}>{t}</option>)}
      </select>
      <p className={`${labelClass} mt-2`}>Descrição</p>
      <textarea rows={2} className={inputClass} value={descricao} onChange={(e) => setDescricao(e.target.value)} />
      {erro && <p className="mt-1.5 text-xs text-red-600">{erro}</p>}
      <div className="mt-2 flex gap-2">
        <button type="button" className={btnPrimary} disabled={salvando} onClick={registrar}>{salvando ? 'Salvando...' : 'Registrar'}</button>
        <button type="button" className={btnGhost} onClick={() => setAberto(false)}>Cancelar</button>
      </div>
    </div>
  );
}
