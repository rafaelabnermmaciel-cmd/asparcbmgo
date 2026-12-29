import { useMemo, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, LabelList } from 'recharts';
import { LuBanknote, LuHandshake, LuLandmark, LuTriangleAlert, LuCalendarCheck, LuRotateCw, LuCalendarDays, LuPlus, LuClock } from 'react-icons/lu';
import { useCaptacoes, useQuarteis, useEventos, useParlamentaresGO, useEntregas, useAgenda, compromissosUnificados, separarProximosEAnteriores, filtrarCaptacoesPorEsfera, linkParlamentarDaCaptacao, juntarPartes, anosLoaDisponiveis, totaisPorEtapaCaptacoes } from '../lib/data.js';
import { useAuthContext } from '../lib/auth.js';
import { computeQuartelRanking, rankPorCaptacao, rankPorDestinacoes, rankPorArticulacao } from '../lib/ranking.js';
import { useTheme } from '../lib/theme.jsx';
import { CATEGORICO } from '../lib/palette.js';
import { fmtRCompact, fmtRCompact2, btnPrimary } from '../components/CaptacaoForm.jsx';
import { diasSemAndamento, elegivelParaEsfriar, ultimoAndamento } from '../components/CaptacaoTimeline.jsx';
import ScrollReveal from '../components/ScrollReveal.jsx';
import StatCard from '../components/StatCard.jsx';
import EmptyState from '../components/EmptyState.jsx';
import InfoDica from '../components/InfoDica.jsx';
import PainelLista from '../components/PainelLista.jsx';

function ChartCard({ title, sub, icon: Icon, children }) {
  return (
    <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center gap-2.5">
        {Icon && (
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400">
            <Icon className="h-3.5 w-3.5" />
          </span>
        )}
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{title}</p>
          {sub && <p className="truncate text-xs text-slate-400">{sub}</p>}
        </div>
      </div>
      {children}
    </div>
  );
}

function EndLabel(valueFmt) {
  return ({ x, y, width, height, value }) => (
    <text x={x + width + 6} y={y + height / 2} dy={4} fontSize={11} className="fill-slate-500 dark:fill-slate-400">
      {valueFmt(value)}
    </text>
  );
}

// Celular: nome em cima da barra, barra com a largura toda, sem recharts (mais simples e sem
// risco de cortar — ver item 22 do pedido). Computador mantém o gráfico horizontal de sempre.
function BarCard({ data, valueFmt, color, trackColor, gradId, tooltipStyle, allowDecimals = true }) {
  const maxValor = Math.max(1, ...data.map((d) => d.value));
  return (
    <>
      <div className="mt-3 flex flex-col gap-3 sm:hidden">
        {data.map((d) => (
          <div key={d.name} className="min-w-0">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <span className="min-w-0 flex-1 font-medium text-slate-600 dark:text-slate-300">{d.name}</span>
              <span className="shrink-0 text-slate-400">{valueFmt(d.value)}</span>
            </div>
            <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full" style={{ background: trackColor }}>
              <div className="h-full rounded-full" style={{ width: `${Math.max(4, (d.value / maxValor) * 100)}%`, background: color }} />
            </div>
          </div>
        ))}
      </div>
      <div className="mt-3 hidden sm:block" style={{ height: Math.max(120, data.length * 30 + 16) }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ left: 4, right: 56 }}>
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor={color} stopOpacity={0.45} />
                <stop offset="100%" stopColor={color} stopOpacity={1} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" horizontal={false} className="stroke-slate-100 dark:stroke-slate-800" />
            <XAxis type="number" allowDecimals={allowDecimals} domain={[0, (max) => Math.ceil((max || 1) * 1.2)]} tick={{ fontSize: 11 }} stroke="currentColor" className="text-slate-400" tickFormatter={valueFmt} />
            <YAxis type="category" dataKey="name" width={190} tick={{ fontSize: 12 }} stroke="currentColor" className="text-slate-500" />
            <Tooltip cursor={{ fill: 'rgba(220,38,38,0.06)' }} formatter={(v) => valueFmt(v)} contentStyle={tooltipStyle} />
            <Bar dataKey="value" radius={[0, 8, 8, 0]} maxBarSize={20} fill={`url(#${gradId})`} background={{ fill: trackColor, radius: [0, 8, 8, 0] }}>
              <LabelList dataKey="value" content={EndLabel(valueFmt)} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </>
  );
}

function dataCurta(iso) {
  return new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' });
}

// "1 reunião" / "2 reuniões" — nunca concatena "ões" direto no fim de "reunião", senão sai
// "reuniãoões" (ver item 2 do complemento). Troca o "ão" final por "ões" no plural.
function fmtReunioes(n) {
  return `${n} reuni${n === 1 ? 'ão' : 'ões'}`;
}

// Linha "Precisam de atenção": objeto, quartel/cidade, parlamentar, etapa, dias parado e o
// último andamento (data + texto) — usada na lista completa do "Ver todos" (ver item 9 do
// pedido). No cartão compacto do Resumo, `compacta` tira o último andamento e aperta o
// espaçamento, pra sobrar altura pro cartão dos quartéis do lado (ver item 3 do pedido).
function LinhaEsfriando({ captacao: c, dias, esfera, parlamentares, eventos, onClicar, compacta = false }) {
  const linkTo = linkParlamentarDaCaptacao(esfera, parlamentares, c);
  const quemOuOrgao = c.origem === 'Ministerial' ? c.orgao : c.parlamentarNome;
  const ultimo = !compacta ? ultimoAndamento(c, eventos) : null;
  const conteudo = (
    <div className="min-w-0 flex-1">
      <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">{c.objeto}</p>
      <p className="truncate text-xs text-slate-500">{juntarPartes([c.quartelNome || c.municipio, quemOuOrgao])}</p>
      <p className={`${compacta ? '' : 'mt-1'} text-xs text-amber-700 dark:text-amber-400`}>{c.status} · {dias} dia{dias === 1 ? '' : 's'} sem novidade</p>
      {ultimo && (
        <p className="mt-1 truncate text-xs text-slate-400">Último andamento ({new Date(`${ultimo.data}T00:00:00`).toLocaleDateString('pt-BR')}): {ultimo.descricao || '—'}</p>
      )}
    </div>
  );
  const cls = `flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/40 transition dark:border-amber-900 dark:bg-amber-500/5 ${compacta ? 'p-2' : 'p-3'}`;
  return linkTo ? (
    <Link to={linkTo} onClick={onClicar} className={`${cls} hover:border-red-300 dark:hover:border-red-900`}>{conteudo}</Link>
  ) : (
    <div className={cls}>{conteudo}</div>
  );
}

// Uma linha de ranking de quartel (nome + valor/contagem + barrinha), clicável pra abrir a
// janela do item 2. Reaproveitada nas 3 listas do cartão e nos "Ver todos".
function LinhaQuartel({ nome, valorFmt, valorNum, max, cor, onClicar }) {
  const pct = max > 0 ? Math.max(6, (valorNum / max) * 100) : 6;
  return (
    <button type="button" onClick={onClicar} className="w-full min-w-0 text-left">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="min-w-0 truncate text-slate-600 hover:text-red-600 dark:text-slate-300 dark:hover:text-red-400">{nome}</span>
        <span className="shrink-0 font-medium text-slate-500 dark:text-slate-400">{valorFmt}</span>
      </div>
      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: cor }} />
      </div>
    </button>
  );
}

function situacaoEntregaDe(c, entregas) {
  const ligadas = entregas.filter((e) => e.captacao_id === c.id);
  if (ligadas.length === 0) return null;
  return [...new Set(ligadas.map((e) => e.situacao))].join(', ');
}

// Janela do item 2: "O que ganhou" (captadas), "Em andamento" (o resto, com a etapa) e "Com
// quem articulou" (reuniões deduplicadas, mesma contagem do item 1), tudo clicável pra
// destinação ou ficha do parlamentar.
function QuartelDetalhe({ quartel: q, esfera, parlamentares, entregas, onFechar }) {
  function linhaCaptacao(c, extra) {
    const linkTo = linkParlamentarDaCaptacao(esfera, parlamentares, c) || `/${esfera}/destinacoes?busca=${encodeURIComponent(c.objeto)}`;
    const quemOuOrgao = c.origem === 'Ministerial' ? c.orgao : c.parlamentarNome;
    const conteudo = (
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">{c.objeto}</p>
        <p className="truncate text-xs text-slate-500">{juntarPartes([quemOuOrgao, c.anoLoa ? `LOA ${c.anoLoa}` : null])}</p>
        <p className="mt-0.5 text-xs text-slate-400">{extra}</p>
      </div>
    );
    return (
      <Link key={c.id} to={linkTo} onClick={onFechar} className="flex items-start gap-3 rounded-xl border border-slate-100 p-3 transition hover:border-red-300 dark:border-slate-800 dark:hover:border-red-900">
        {conteudo}
      </Link>
    );
  }

  function linhaArticulacao(a) {
    const p = a.quemKey.startsWith('orgao:') ? null : parlamentares.find((x) => `${x.casa}:${x.id}` === a.quemKey);
    const conteudo = (
      <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
        <span className="min-w-0 truncate text-sm font-medium text-slate-800 dark:text-slate-100">{a.nome}</span>
        <span className="shrink-0 text-right text-xs text-slate-400">{fmtReunioes(a.qtdReunioes)}<br />última {new Date(`${a.ultimaData}T00:00:00`).toLocaleDateString('pt-BR')}</span>
      </div>
    );
    const cls = 'flex items-start gap-3 rounded-xl border border-slate-100 p-3 transition dark:border-slate-800';
    return p ? (
      <Link key={a.quemKey} to={`/${esfera}/parlamentares/${p.casa}/${p.id}`} onClick={onFechar} className={`${cls} hover:border-red-300 dark:hover:border-red-900`}>{conteudo}</Link>
    ) : (
      <div key={a.quemKey} className={cls}>{conteudo}</div>
    );
  }

  return (
    <PainelLista titulo={q.nome} onFechar={onFechar} largura="max-w-xl">
      <div className="flex flex-col gap-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">O que ganhou ({q.capturadas.length})</p>
          <div className="mt-2 flex flex-col gap-2">
            {q.capturadas.length > 0 ? (
              q.capturadas.map((c) => linhaCaptacao(c, [c.valorPrevisto ? fmtRCompact(c.valorPrevisto) : 'Valor a confirmar', situacaoEntregaDe(c, entregas) || 'Sem entrega registrada'].join(' · ')))
            ) : (
              <p className="text-xs text-slate-400">Nada efetivamente captado ainda.</p>
            )}
          </div>
        </div>

        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Em andamento ({q.emAndamento.length})</p>
          <div className="mt-2 flex flex-col gap-2">
            {q.emAndamento.length > 0 ? (
              q.emAndamento.map((c) => linhaCaptacao(c, c.status))
            ) : (
              <p className="text-xs text-slate-400">Nada em andamento.</p>
            )}
          </div>
        </div>

        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-orange-600 dark:text-orange-400">Com quem articulou ({q.articulacoes.length})</p>
          <div className="mt-2 flex flex-col gap-2">
            {q.articulacoes.length > 0 ? (
              q.articulacoes.map(linhaArticulacao)
            ) : (
              <p className="text-xs text-slate-400">Nenhuma reunião registrada ainda.</p>
            )}
          </div>
        </div>
      </div>
    </PainelLista>
  );
}

export default function Dashboard() {
  const { esfera } = useParams();
  const { tipo, quartelId } = useAuthContext();
  const ehMilitar = tipo !== 'assessoria';
  const { loading, erro, captacoes: todasCaptacoes, tentarDeNovo } = useCaptacoes();
  const { loading: loadingQuarteis, erro: erroQuarteis, quarteis, tentarDeNovo: tentarQuarteisDeNovo } = useQuarteis();
  const { loading: loadingParlamentares, parlamentares } = useParlamentaresGO();
  const { eventos } = useEventos();
  const { loading: loadingEntregas, entregas } = useEntregas();
  const { loading: loadingAgenda, agenda } = useAgenda();
  const { theme } = useTheme();
  const quartelDoMilitar = quarteis.find((q) => q.id === quartelId);

  const captacoesDaEsfera = useMemo(() => filtrarCaptacoesPorEsfera(todasCaptacoes, parlamentares, esfera), [todasCaptacoes, parlamentares, esfera]);
  // Captação ministerial não tem parlamentar nem ficha — fica separada, só pra dividir a barra
  // do cartão principal (ver item 6 do pedido), nunca misturada nos cartões de etapa.
  const captacoes = useMemo(() => captacoesDaEsfera.filter((c) => c.origem !== 'Ministerial'), [captacoesDaEsfera]);
  const captacoesMinisteriais = useMemo(() => captacoesDaEsfera.filter((c) => c.origem === 'Ministerial'), [captacoesDaEsfera]);

  const [anoSelecionado, setAnoSelecionado] = useState('todos');
  const [aba, setAba] = useState('resumo');
  const [verTodosEsfriando, setVerTodosEsfriando] = useState(false);
  const [verTodosQuartel, setVerTodosQuartel] = useState(null); // 'recursos' | 'destinacoes' | 'articulacao' | null
  const [quartelAberto, setQuartelAberto] = useState(null); // objeto do ranking, ou null

  // Ano da LOA (não a data de cadastro) — "Todos" soma todo mundo, inclusive quem ainda não
  // tem ano_loa preenchido; um ano específico só mostra quem tem exatamente esse ano. Vale
  // tanto pro Resumo quanto pros Relatórios (ver item 5 do pedido).
  const anosDisponiveis = useMemo(() => anosLoaDisponiveis(captacoesDaEsfera), [captacoesDaEsfera]);

  const captacoesDoAno = useMemo(
    () => (anoSelecionado === 'todos' ? captacoes : captacoes.filter((c) => String(c.anoLoa) === anoSelecionado)),
    [captacoes, anoSelecionado]
  );
  const ministeriaisDoAno = useMemo(
    () => (anoSelecionado === 'todos' ? captacoesMinisteriais : captacoesMinisteriais.filter((c) => String(c.anoLoa) === anoSelecionado)),
    [captacoesMinisteriais, anoSelecionado]
  );

  // Três rankings de quartel (ver item 1 do pedido): "recursos" soma só o Efetivamente captado,
  // "destinações" conta Indicado + Efetivamente captado, "articulação" conta reuniões/contatos
  // deduplicados (quartel + parlamentar + dia). Quem não tem quartel não entra aqui, mas segue
  // nos totais gerais da tela.
  const ranking = useMemo(() => computeQuartelRanking(captacoesDoAno, quarteis, eventos), [captacoesDoAno, quarteis, eventos]);
  const porCaptacao = useMemo(() => rankPorCaptacao(ranking).filter((q) => q.totalCaptado > 0), [ranking]);
  const porDestinacoes = useMemo(() => rankPorDestinacoes(ranking).filter((q) => q.qtdDestinacoes > 0), [ranking]);
  const porArticulacao = useMemo(() => rankPorArticulacao(ranking).filter((q) => q.qtdReunioes > 0), [ranking]);
  const maxQuartelCaptado = porCaptacao[0]?.totalCaptado || 1;
  const maxQuartelDestinacoes = porDestinacoes[0]?.qtdDestinacoes || 1;
  const maxQuartelReunioes = porArticulacao[0]?.qtdReunioes || 1;

  const totaisLoa = useMemo(() => totaisPorEtapaCaptacoes(captacoesDoAno), [captacoesDoAno]);
  const totaisMinisterial = useMemo(() => totaisPorEtapaCaptacoes(ministeriaisDoAno), [ministeriaisDoAno]);
  const totalCaptadoGeral = totaisLoa.captado + totaisMinisterial.captado;
  const totalArticulacoes = captacoesDoAno.length;
  const totalDestinacoes = captacoesDoAno.length + ministeriaisDoAno.length;
  // Todos os andamentos das captações do ano (parlamentar + ministerial) — não só das que têm
  // quartel (o ranking, usado só nos gráficos de quartel, exclui quem não tem).
  const totalAndamentos = useMemo(() => {
    const ids = new Set([...captacoesDoAno, ...ministeriaisDoAno].map((c) => c.id));
    return eventos.filter((e) => ids.has(e.captacao_id)).length;
  }, [captacoesDoAno, ministeriaisDoAno, eventos]);

  // "Atividade recente" é a linha do tempo de verdade (o que foi registrado em cada captação),
  // não a lista de cadastros.
  const captacoesPorId = useMemo(() => new Map([...captacoesDoAno, ...ministeriaisDoAno].map((c) => [c.id, c])), [captacoesDoAno, ministeriaisDoAno]);
  const ultimosAndamentos = useMemo(
    () => eventos.filter((e) => captacoesPorId.has(e.captacao_id)).sort((a, b) => (b.data || '').localeCompare(a.data || '')).slice(0, 8),
    [eventos, captacoesPorId]
  );

  // Contatos que estão há 15+ dias sem nenhum andamento novo na linha do tempo, só pra quem
  // ainda está em articulação ou confirmado verbalmente — precisam de atenção.
  const esfriando = useMemo(
    () =>
      captacoesDoAno
        .filter(elegivelParaEsfriar)
        .map((c) => ({ captacao: c, dias: diasSemAndamento(c, eventos) }))
        .filter((x) => x.dias !== null && x.dias >= 15)
        .sort((a, b) => b.dias - a.dias),
    [captacoesDoAno, eventos]
  );

  // "Próximos compromissos" — só a assessoria vê; não depende do ano da LOA selecionado, é
  // sempre "os próximos" a partir de agora. Só compromisso/entrega/aniversário, nunca
  // andamento (ver item 9 do pedido da Agenda).
  const agendaDaEsfera = useMemo(() => (!ehMilitar ? agenda.filter((a) => a.esfera === esfera) : []), [agenda, esfera, ehMilitar]);
  const proximosCompromissos = useMemo(() => {
    const todos = compromissosUnificados(agendaDaEsfera, entregas);
    const { proximos } = separarProximosEAnteriores(todos);
    const agora = Date.now();
    // Aniversário só aparece aqui com até 30 dias de antecedência, senão ele sozinho esconderia
    // reuniões e entregas de verdade.
    return proximos.filter((c) => c.tipo !== 'Aniversário' || (new Date(c.inicio).getTime() - agora) / 86400000 <= 30);
  }, [agendaDaEsfera, entregas]);

  const corAzul = CATEGORICO[0][theme];
  const corAqua = CATEGORICO[2][theme];
  const trackColor = theme === 'dark' ? '#1e293b' : '#f1f5f9';
  const tooltipStyle = { borderRadius: 12, border: theme === 'dark' ? '1px solid #334155' : '1px solid #e2e8f0', fontSize: 12, background: theme === 'dark' ? '#0f172a' : '#fff', color: theme === 'dark' ? '#e2e8f0' : '#0f172a' };

  if (loading || loadingQuarteis || loadingParlamentares) {
    return <div className="mx-auto max-w-6xl px-4 py-16 text-center text-sm text-slate-400">Carregando...</div>;
  }
  if (erro || erroQuarteis) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <LuTriangleAlert className="mx-auto h-8 w-8 text-amber-500" />
        <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">{erro || erroQuarteis}</p>
        <button type="button" onClick={() => { tentarDeNovo(); tentarQuarteisDeNovo(); }} className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 hover:border-red-300 hover:text-red-600 dark:border-slate-700 dark:text-slate-300">
          <LuRotateCw className="h-3.5 w-3.5" /> Tentar de novo
        </button>
      </div>
    );
  }

  const t = totaisLoa;
  // Sempre filtra Destinações respeitando o ano escolhido aqui.
  const linkEtapa = (estagio, origem) =>
    `/${esfera}/destinacoes?ano=${anoSelecionado}${estagio ? `&etapa=${encodeURIComponent(estagio)}` : ''}${origem ? `&origem=${origem}` : ''}`;

  // Divisão Parlamentar/Ministerial só existe na esfera federal — estadual não tem captação
  // ministerial, não faz sentido mostrar a barra dividida (fica sempre 100% de um lado).
  const mostrarSplit = !ehMilitar && esfera === 'federal' && (totaisMinisterial.captado > 0 || t.captado > 0);
  const pctParlamentar = totalCaptadoGeral > 0 ? (t.captado / totalCaptadoGeral) * 100 : 50;
  const pctMinisterial = 100 - pctParlamentar;

  // Cartão de destaque "Total/Efetivamente captado" — maior número da tela, verde, 2 casas
  // (ver item 6 do pedido). Sem a barra dividida quando não há ministerial (estadual/militar).
  const cartaoCaptado = (
    <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <Link to={linkEtapa('Efetivamente captado')} className="block min-w-0">
        <p className="flex items-center gap-1 text-xs font-medium tracking-wide text-slate-400">
          <span className="uppercase">Total efetivamente captado</span>
          <InfoDica>Soma só o que já virou compra, obra ou contrato (etapa "Efetivamente captado"), parlamentar e ministerial juntos. Clique no valor para abrir a lista.</InfoDica>
        </p>
        <p className="mt-1 text-4xl font-semibold text-emerald-600 dark:text-emerald-400">{fmtRCompact2(totalCaptadoGeral)}</p>
      </Link>
      {mostrarSplit && (
        <>
          <div className="mt-4 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <span className="h-full bg-emerald-500" style={{ width: `${pctParlamentar}%` }} />
            <span className="h-full bg-sky-500" style={{ width: `${pctMinisterial}%` }} />
          </div>
          <div className="mt-3 flex flex-col gap-1.5 text-sm">
            <Link to={linkEtapa('Efetivamente captado', 'Parlamentar')} className="flex items-center justify-between gap-2 rounded-lg px-1 py-0.5 transition hover:text-red-600 dark:hover:text-red-400">
              <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300"><span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" /> Parlamentar</span>
              <span className="shrink-0 font-medium text-slate-700 dark:text-slate-200">{fmtRCompact2(t.captado)}</span>
            </Link>
            <Link to={linkEtapa('Efetivamente captado', 'Ministerial')} className="flex items-center justify-between gap-2 rounded-lg px-1 py-0.5 transition hover:text-red-600 dark:hover:text-red-400">
              <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300"><span className="h-2 w-2 shrink-0 rounded-full bg-sky-500" /> Ministerial</span>
              <span className="shrink-0 font-medium text-slate-700 dark:text-slate-200">{fmtRCompact2(totaisMinisterial.captado)}</span>
            </Link>
          </div>
        </>
      )}
    </div>
  );

  // Cartão com as outras 3 etapas, nomes sempre completos (nunca cortados — ver "regra geral"
  // do pedido) e clicáveis.
  const cartaoEtapas = (
    <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-col divide-y divide-slate-100 dark:divide-slate-800">
        <Link to={linkEtapa('Indicado pelo parlamentar')} className="flex items-start justify-between gap-3 pb-3 transition hover:text-red-600 dark:hover:text-red-400">
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1 text-sm font-medium text-slate-700 dark:text-slate-200">
              Indicado pelo parlamentar
              <InfoDica>Soma o valor que o parlamentar já oficializou (ofício, emenda ou documento) — já inclui o que virou "Efetivamente captado". Clique no valor para abrir a lista.</InfoDica>
            </p>
            {(t.captado > 0 || t.contingenciado > 0) && (
              <div className="mt-1 flex flex-col text-xs text-slate-400">
                {t.captado > 0 && <span>{fmtRCompact(t.captado)} já efetivamente captados</span>}
                {t.contingenciado > 0 && <span>{fmtRCompact(t.contingenciado)} contingenciados</span>}
              </div>
            )}
          </div>
          <span className="shrink-0 text-lg font-semibold text-purple-600 dark:text-purple-400">{fmtRCompact(t.indicado)}</span>
        </Link>
        <Link to={linkEtapa('Confirmado verbalmente')} className="flex items-center justify-between gap-3 py-3 transition hover:text-red-600 dark:hover:text-red-400">
          <p className="flex min-w-0 flex-1 items-center gap-1 text-sm font-medium text-slate-700 dark:text-slate-200">
            Confirmado verbalmente
            <InfoDica>Soma o valor que alguém do gabinete já confirmou por telefone, mensagem ou reunião, mas que ainda não virou documento oficial. Clique no valor para abrir a lista.</InfoDica>
          </p>
          <span className="shrink-0 text-lg font-semibold text-orange-600 dark:text-orange-400">{fmtRCompact(t.confirmadoVerbal)}</span>
        </Link>
        <Link to={linkEtapa('Em articulação')} className="flex items-center justify-between gap-3 pt-3 transition hover:text-red-600 dark:hover:text-red-400">
          <p className="flex min-w-0 flex-1 items-center gap-1 text-sm font-medium text-slate-700 dark:text-slate-200">
            Em articulação
            <InfoDica>Soma o valor pedido nas destinações que ainda estão em conversa, sem nenhuma confirmação do gabinete ainda. Clique no valor para abrir a lista.</InfoDica>
          </p>
          <span className="shrink-0 text-lg font-semibold text-slate-600 dark:text-slate-300">{fmtRCompact(t.emArticulacao)}</span>
        </Link>
      </div>
    </div>
  );

  // "Total solicitado" discreto e clicável, com o "i" das etapas do lado (ver item 7).
  const linhaTotalSolicitado = (
    <ScrollReveal delay={0.06} className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
      <Link to={linkEtapa()} className="font-medium hover:text-red-600 hover:underline dark:hover:text-red-400">
        Total solicitado: {fmtRCompact(t.solicitado + totaisMinisterial.solicitado)} · {totalDestinacoes} destinaç{totalDestinacoes === 1 ? 'ão' : 'ões'}
      </Link>
      <InfoDica>
        "Em articulação" e "Confirmado verbalmente" ainda não são oficiais. "Indicado pelo parlamentar" é só o que ele já oficializou — já inclui o "Efetivamente captado" (a parte que virou compra/obra/contrato). "Total solicitado" é tudo que foi pleiteado (menos o arquivado).
      </InfoDica>
      {t.arquivadoQtd > 0 && <span>· Arquivado: {t.arquivadoQtd} ({fmtRCompact(t.arquivadoValor)})</span>}
    </ScrollReveal>
  );

  // Cartão "Precisam de atenção" (3 primeiros + "Ver todos", que abre a lista completa — ver
  // item 9 do pedido). Reaproveitado no Resumo do militar e no da assessoria.
  const cartaoPrecisamAtencao = (
    <div className="flex min-w-0 flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <p className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
        <LuTriangleAlert className="h-4 w-4 text-amber-500" /> Precisam de atenção ({esfriando.length})
      </p>
      <div className="mt-2 flex flex-1 flex-col gap-1.5">
        {esfriando.length > 0 ? (
          esfriando.slice(0, 3).map(({ captacao: c, dias }) => (
            <LinhaEsfriando key={c.id} captacao={c} dias={dias} esfera={esfera} parlamentares={parlamentares} eventos={eventos} compacta />
          ))
        ) : (
          <p className="text-sm text-slate-400">Nada parado no momento.</p>
        )}
      </div>
      {esfriando.length > 0 && (
        <button type="button" onClick={() => setVerTodosEsfriando(true)} className="mt-3 self-start text-xs font-medium text-red-600 hover:underline dark:text-red-400">Ver todos →</button>
      )}
    </div>
  );

  return (
    <div className="mx-auto min-w-0 max-w-6xl px-4 py-8 pb-24 sm:px-6 lg:px-10 lg:pb-8">
      <ScrollReveal className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">
            {ehMilitar ? `Dashboard de Captação — ${quartelDoMilitar?.nome || 'seu quartel'}` : `Dashboard de Captação ${esfera === 'estadual' ? 'Estadual' : 'Federal'}`}
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            {ehMilitar
              ? `Articulações e captações do seu quartel junto ${esfera === 'estadual' ? 'à Assembleia Legislativa de Goiás' : 'ao Congresso Nacional'}.`
              : esfera === 'estadual'
                ? 'Captação de recursos estaduais para o CBMGO.'
                : 'Captação de recursos federais para o CBMGO.'}
          </p>
        </div>
        {!ehMilitar && (
          <div className="flex shrink-0 rounded-full border border-slate-200 p-0.5 dark:border-slate-800">
            <button type="button" onClick={() => setAba('resumo')} className={`min-h-[36px] rounded-full px-4 text-xs font-medium transition ${aba === 'resumo' ? 'bg-red-600 text-white' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white'}`}>Resumo</button>
            <button type="button" onClick={() => setAba('relatorios')} className={`min-h-[36px] rounded-full px-4 text-xs font-medium transition ${aba === 'relatorios' ? 'bg-red-600 text-white' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white'}`}>Relatórios</button>
          </div>
        )}
      </ScrollReveal>

      <ScrollReveal delay={0.02} className="mt-4 flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Ano</span>
        <button type="button" onClick={() => setAnoSelecionado('todos')} className={`rounded-full px-3 py-1 text-xs font-medium ${anoSelecionado === 'todos' ? 'bg-red-600 text-white' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>
          Todos
        </button>
        {anosDisponiveis.map((ano) => (
          <button key={ano} type="button" onClick={() => setAnoSelecionado(String(ano))} className={`rounded-full px-3 py-1 text-xs font-medium ${anoSelecionado === String(ano) ? 'bg-red-600 text-white' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>
            {ano}
          </button>
        ))}
      </ScrollReveal>

      {quarteis.length === 0 && (
        <ScrollReveal delay={0.03} className="mt-4 flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-500/10 dark:text-amber-300">
          <LuTriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <p>Nenhum quartel cadastrado ainda no banco. Adicione (ou confira) a lista em Supabase → Table Editor → tabela "quarteis" — ver SETUP.md.</p>
        </ScrollReveal>
      )}

      {ehMilitar ? (
        <>
          <ScrollReveal delay={0.04} className="mt-6 grid grid-cols-1 gap-3 lg:grid-cols-2">
            {cartaoCaptado}
            {cartaoEtapas}
          </ScrollReveal>
          {linhaTotalSolicitado}
          <ScrollReveal delay={0.1} className="mt-4">
            {cartaoPrecisamAtencao}
          </ScrollReveal>
        </>
      ) : aba === 'resumo' ? (
        <>
          {/* Linha 1: Total efetivamente captado primeiro no celular (ver item 11) */}
          <ScrollReveal delay={0.04} className="mt-6 grid grid-cols-1 gap-3 lg:grid-cols-2">
            {cartaoCaptado}
            {cartaoEtapas}
          </ScrollReveal>
          {linhaTotalSolicitado}

          {/* Linha 2: 3 cartões de mesma altura (ver item 8) */}
          {!loadingAgenda && !loadingEntregas && (
            <ScrollReveal delay={0.1} className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-3 lg:items-stretch">
              <div className="flex min-w-0 flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <p className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <LuCalendarDays className="h-4 w-4 text-red-500" /> Próximos compromissos
                </p>
                <div className="mt-2 flex flex-1 flex-col gap-1.5">
                  {proximosCompromissos.length > 0 ? (
                    proximosCompromissos.slice(0, 3).map((c) => (
                      <Link
                        key={c.linkId}
                        to={`/${esfera}/agenda?busca=${encodeURIComponent(c.titulo)}`}
                        className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 px-3 py-2 text-sm transition hover:border-red-300 dark:border-slate-800"
                      >
                        <span className="min-w-0 truncate text-slate-700 dark:text-slate-200">{c.titulo}</span>
                        <span className="shrink-0 text-xs text-slate-400">{dataCurta(c.inicio)}</span>
                      </Link>
                    ))
                  ) : (
                    <div className="flex flex-col items-start gap-2">
                      <p className="text-sm text-slate-400">Nenhum compromisso próximo.</p>
                      <Link to={`/${esfera}/agenda`} className={`${btnPrimary} min-h-[44px]`}>
                        <LuPlus className="mr-1 inline h-3.5 w-3.5" /> Novo
                      </Link>
                    </div>
                  )}
                </div>
                <Link to={`/${esfera}/agenda`} className="mt-3 self-start text-xs font-medium text-red-600 hover:underline dark:text-red-400">Ver agenda →</Link>
              </div>

              {cartaoPrecisamAtencao}

              <div className="flex min-w-0 flex-col gap-2.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                      <LuBanknote className="h-4 w-4 text-sky-500" /> Mais recursos
                    </p>
                    {porCaptacao.length > 0 && <button type="button" onClick={() => setVerTodosQuartel('recursos')} className="shrink-0 text-xs font-medium text-red-600 hover:underline dark:text-red-400">Ver todos</button>}
                  </div>
                  <div className="mt-1.5 flex flex-col gap-1.5">
                    {porCaptacao.length > 0 ? (
                      porCaptacao.slice(0, 2).map((q) => (
                        <LinhaQuartel key={q.quartelId} nome={q.nome} valorFmt={fmtRCompact(q.totalCaptado)} valorNum={q.totalCaptado} max={maxQuartelCaptado} cor="#0ea5e9" onClicar={() => setQuartelAberto(q)} />
                      ))
                    ) : (
                      <p className="text-xs text-slate-400">Nenhuma captação ainda.</p>
                    )}
                  </div>
                </div>

                <div className="min-w-0 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                      <LuLandmark className="h-4 w-4 text-purple-500" /> Mais destinações
                    </p>
                    {porDestinacoes.length > 0 && <button type="button" onClick={() => setVerTodosQuartel('destinacoes')} className="shrink-0 text-xs font-medium text-red-600 hover:underline dark:text-red-400">Ver todos</button>}
                  </div>
                  <div className="mt-1.5 flex flex-col gap-1.5">
                    {porDestinacoes.length > 0 ? (
                      porDestinacoes.slice(0, 2).map((q) => (
                        <LinhaQuartel key={q.quartelId} nome={q.nome} valorFmt={`${q.qtdDestinacoes}`} valorNum={q.qtdDestinacoes} max={maxQuartelDestinacoes} cor="#a855f7" onClicar={() => setQuartelAberto(q)} />
                      ))
                    ) : (
                      <p className="text-xs text-slate-400">Nenhuma destinação ainda.</p>
                    )}
                  </div>
                </div>

                <div className="min-w-0 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                      <LuHandshake className="h-4 w-4 text-orange-500" /> Mais articulações
                    </p>
                    {porArticulacao.length > 0 && <button type="button" onClick={() => setVerTodosQuartel('articulacao')} className="shrink-0 text-xs font-medium text-red-600 hover:underline dark:text-red-400">Ver todos</button>}
                  </div>
                  <div className="mt-1.5 flex flex-col gap-1.5">
                    {porArticulacao.length > 0 ? (
                      porArticulacao.slice(0, 2).map((q) => (
                        <LinhaQuartel key={q.quartelId} nome={q.nome} valorFmt={`${q.qtdReunioes}`} valorNum={q.qtdReunioes} max={maxQuartelReunioes} cor="#f97316" onClicar={() => setQuartelAberto(q)} />
                      ))
                    ) : (
                      <p className="text-xs text-slate-400">Nenhuma articulação ainda.</p>
                    )}
                  </div>
                </div>
              </div>
            </ScrollReveal>
          )}
        </>
      ) : (
        <>
          <ScrollReveal delay={0.04} className="mt-6 grid grid-cols-2 gap-3">
            <StatCard
              dense valueSize="text-2xl" label="Articulações cadastradas" value={totalArticulacoes} icon={<LuHandshake />} accent="purple"
              to={`/${esfera}/destinacoes?ano=${anoSelecionado}&origem=Parlamentar`}
              sub="Quantidade de captações com parlamentar cadastradas nesse ano. Toque pra ver a lista."
            />
            <StatCard
              dense valueSize="text-2xl" label="Andamentos registrados" value={totalAndamentos} icon={<LuCalendarCheck />} accent="slate"
              to={`/${esfera}/andamentos?ano=${anoSelecionado}`}
              sub="Quantidade de textos lançados na linha do tempo das destinações desse ano. Toque pra ver a lista."
            />
          </ScrollReveal>

          <ScrollReveal delay={0.08} className="mt-4 grid gap-4 lg:grid-cols-2">
            <ChartCard icon={LuBanknote} title="Quartéis com mais recursos" sub="Valor efetivamente captado por quartel">
              {porCaptacao.length ? (
                <BarCard
                  data={porCaptacao.slice(0, 10).map((q) => ({ name: q.nome, value: q.totalCaptado }))}
                  valueFmt={fmtRCompact}
                  color={corAzul}
                  trackColor={trackColor}
                  gradId="gradCaptacao"
                  tooltipStyle={tooltipStyle}
                />
              ) : (
                <p className="mt-6 text-center text-xs text-slate-400">Nenhuma captação cadastrada ainda.</p>
              )}
            </ChartCard>

            <ChartCard icon={LuLandmark} title="Quartéis com mais destinações" sub="Indicado pelo parlamentar + Efetivamente captado">
              {porDestinacoes.length ? (
                <BarCard
                  data={porDestinacoes.slice(0, 10).map((q) => ({ name: q.nome, value: q.qtdDestinacoes }))}
                  valueFmt={(v) => `${v} destinaç${v === 1 ? 'ão' : 'ões'}`}
                  color={corAqua}
                  trackColor={trackColor}
                  gradId="gradDestinacoes"
                  tooltipStyle={tooltipStyle}
                  allowDecimals={false}
                />
              ) : (
                <p className="mt-6 text-center text-xs text-slate-400">Nenhuma destinação cadastrada ainda.</p>
              )}
            </ChartCard>

            <ChartCard icon={LuHandshake} title="Quartéis com mais articulações" sub="Reuniões e contatos com parlamentar ou gabinete, sem repetir no mesmo dia">
              {porArticulacao.length ? (
                <BarCard
                  data={porArticulacao.slice(0, 10).map((q) => ({ name: q.nome, value: q.qtdReunioes }))}
                  valueFmt={fmtReunioes}
                  color={corAqua}
                  trackColor={trackColor}
                  gradId="gradArticulacao"
                  tooltipStyle={tooltipStyle}
                  allowDecimals={false}
                />
              ) : (
                <p className="mt-6 text-center text-xs text-slate-400">Nenhuma articulação registrada ainda.</p>
              )}
            </ChartCard>
          </ScrollReveal>

          <ScrollReveal delay={0.14} className="mt-6">
            <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <LuClock className="h-4 w-4 text-red-500" /> Atividade recente
            </p>
            {ultimosAndamentos.length ? (
              <div className="flex flex-col gap-2">
                {ultimosAndamentos.map((evento) => {
                  const c = captacoesPorId.get(evento.captacao_id);
                  if (!c) return null;
                  const linkTo = linkParlamentarDaCaptacao(esfera, parlamentares, c);
                  const quemOuOrgao = c.origem === 'Ministerial' ? c.orgao : c.parlamentarNome;
                  const linha = (
                    <>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">{evento.descricao || evento.etapa}</p>
                        <p className="truncate text-xs text-slate-500">{juntarPartes([c.quartelNome || c.municipio, c.objeto, quemOuOrgao])}</p>
                      </div>
                      <span className="shrink-0 text-xs text-slate-400">{evento.data ? new Date(`${evento.data}T00:00:00`).toLocaleDateString('pt-BR') : ''}</span>
                    </>
                  );
                  const className = 'flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm transition dark:border-slate-800 dark:bg-slate-900';
                  return linkTo ? (
                    <Link key={evento.id} to={linkTo} className={`${className} hover:border-red-300 dark:hover:border-red-900`}>{linha}</Link>
                  ) : (
                    <div key={evento.id} className={className}>{linha}</div>
                  );
                })}
              </div>
            ) : (
              <EmptyState title="Nenhum andamento registrado ainda" description="O que for lançado na linha do tempo de cada captação vai aparecer aqui." />
            )}
          </ScrollReveal>
        </>
      )}

      {verTodosEsfriando && (
        <PainelLista titulo={`Precisam de atenção (${esfriando.length})`} onFechar={() => setVerTodosEsfriando(false)}>
          <div className="flex flex-col gap-2">
            {esfriando.map(({ captacao: c, dias }) => (
              <LinhaEsfriando key={c.id} captacao={c} dias={dias} esfera={esfera} parlamentares={parlamentares} eventos={eventos} onClicar={() => setVerTodosEsfriando(false)} />
            ))}
          </div>
        </PainelLista>
      )}

      {verTodosQuartel === 'recursos' && (
        <PainelLista titulo={`Quartéis com mais recursos (${porCaptacao.length})`} onFechar={() => setVerTodosQuartel(null)}>
          <div className="flex flex-col gap-3">
            {porCaptacao.map((q) => (
              <LinhaQuartel key={q.quartelId} nome={q.nome} valorFmt={fmtRCompact(q.totalCaptado)} valorNum={q.totalCaptado} max={maxQuartelCaptado} cor="#0ea5e9" onClicar={() => { setVerTodosQuartel(null); setQuartelAberto(q); }} />
            ))}
          </div>
        </PainelLista>
      )}
      {verTodosQuartel === 'destinacoes' && (
        <PainelLista titulo={`Quartéis com mais destinações (${porDestinacoes.length})`} onFechar={() => setVerTodosQuartel(null)}>
          <div className="flex flex-col gap-3">
            {porDestinacoes.map((q) => (
              <LinhaQuartel key={q.quartelId} nome={q.nome} valorFmt={`${q.qtdDestinacoes}`} valorNum={q.qtdDestinacoes} max={maxQuartelDestinacoes} cor="#a855f7" onClicar={() => { setVerTodosQuartel(null); setQuartelAberto(q); }} />
            ))}
          </div>
        </PainelLista>
      )}
      {verTodosQuartel === 'articulacao' && (
        <PainelLista titulo={`Quartéis com mais articulações (${porArticulacao.length})`} onFechar={() => setVerTodosQuartel(null)}>
          <div className="flex flex-col gap-3">
            {porArticulacao.map((q) => (
              <LinhaQuartel key={q.quartelId} nome={q.nome} valorFmt={`${q.qtdReunioes}`} valorNum={q.qtdReunioes} max={maxQuartelReunioes} cor="#f97316" onClicar={() => { setVerTodosQuartel(null); setQuartelAberto(q); }} />
            ))}
          </div>
        </PainelLista>
      )}

      {quartelAberto && (
        <QuartelDetalhe quartel={quartelAberto} esfera={esfera} parlamentares={parlamentares} entregas={entregas} onFechar={() => setQuartelAberto(null)} />
      )}
    </div>
  );
}
