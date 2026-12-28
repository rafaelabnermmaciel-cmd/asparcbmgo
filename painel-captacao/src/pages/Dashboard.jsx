import { useMemo, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, LabelList } from 'recharts';
import { LuBanknote, LuHandshake, LuTrophy, LuTriangleAlert, LuCalendarCheck, LuFlag, LuLandmark, LuRotateCw, LuCalendarDays, LuPlus, LuClock } from 'react-icons/lu';
import { useCaptacoes, useQuarteis, useEventos, useParlamentaresGO, useEntregas, useAgenda, compromissosUnificados, separarProximosEAnteriores, filtrarCaptacoesPorEsfera, linkParlamentarDaCaptacao, juntarPartes, anosLoaDisponiveis, totaisPorEtapaCaptacoes } from '../lib/data.js';
import { useAuthContext } from '../lib/auth.js';
import { computeQuartelRanking, rankPorCaptacao, rankPorArticulacao } from '../lib/ranking.js';
import { useTheme } from '../lib/theme.jsx';
import { CATEGORICO } from '../lib/palette.js';
import { fmtRCompact, btnGhost, btnPrimary } from '../components/CaptacaoForm.jsx';
import { AlertaParado, diasSemAndamento, elegivelParaEsfriar } from '../components/CaptacaoTimeline.jsx';
import ScrollReveal from '../components/ScrollReveal.jsx';
import StatCard from '../components/StatCard.jsx';
import EmptyState from '../components/EmptyState.jsx';
import InfoDica from '../components/InfoDica.jsx';
function ChartCard({ title, sub, icon: Icon, children }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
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

function BarCard({ data, valueFmt, color, trackColor, gradId, tooltipStyle, allowDecimals = true }) {
  return (
    <div style={{ height: Math.max(120, data.length * 30 + 16) }} className="mt-3">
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
  // Captação ministerial não tem parlamentar nem ficha — fica num cartão à parte, nunca
  // misturada aos quadradinhos de "captação parlamentar" (ver item 7 do pedido).
  const captacoes = useMemo(() => captacoesDaEsfera.filter((c) => c.origem !== 'Ministerial'), [captacoesDaEsfera]);
  const captacoesMinisteriais = useMemo(() => captacoesDaEsfera.filter((c) => c.origem === 'Ministerial'), [captacoesDaEsfera]);

  const [anoSelecionado, setAnoSelecionado] = useState('todos');
  const [mostrarTodosEsfriando, setMostrarTodosEsfriando] = useState(false);

  // Ano da LOA (não a data de cadastro) — "Todos" soma todo mundo, inclusive quem ainda não
  // tem ano_loa preenchido; um ano específico só mostra quem tem exatamente esse ano.
  const anosDisponiveis = useMemo(() => anosLoaDisponiveis(captacoesDaEsfera), [captacoesDaEsfera]);

  const captacoesDoAno = useMemo(
    () => (anoSelecionado === 'todos' ? captacoes : captacoes.filter((c) => String(c.anoLoa) === anoSelecionado)),
    [captacoes, anoSelecionado]
  );
  const ministeriaisDoAno = useMemo(
    () => (anoSelecionado === 'todos' ? captacoesMinisteriais : captacoesMinisteriais.filter((c) => String(c.anoLoa) === anoSelecionado)),
    [captacoesMinisteriais, anoSelecionado]
  );

  const ranking = useMemo(() => computeQuartelRanking(captacoesDoAno, quarteis, eventos), [captacoesDoAno, quarteis, eventos]);
  const porCaptacao = useMemo(() => rankPorCaptacao(ranking).filter((q) => q.totalPrevisto > 0), [ranking]);
  // O gráfico mostra qtdArticulacoes (não o score composto de rankPorArticulacao, que também
  // pesa reuniões) — por isso ordena de novo aqui, pelo mesmo número que aparece na barra (ver
  // item 9 do pedido).
  const porArticulacao = useMemo(
    () => rankPorArticulacao(ranking).filter((q) => q.qtdArticulacoes > 0).sort((a, b) => b.qtdArticulacoes - a.qtdArticulacoes),
    [ranking]
  );

  const totaisLoa = useMemo(() => totaisPorEtapaCaptacoes(captacoesDoAno), [captacoesDoAno]);
  const totaisMinisterial = useMemo(() => totaisPorEtapaCaptacoes(ministeriaisDoAno), [ministeriaisDoAno]);
  const totalCaptadoGeral = totaisLoa.captado + totaisMinisterial.captado;
  const totalArticulacoes = captacoesDoAno.length;
  // Todos os andamentos das captações do ano (parlamentar + ministerial) — não só das que têm
  // quartel (o ranking, usado só nos gráficos de quartel, exclui quem não tem).
  const totalAndamentos = useMemo(() => {
    const ids = new Set([...captacoesDoAno, ...ministeriaisDoAno].map((c) => c.id));
    return eventos.filter((e) => ids.has(e.captacao_id)).length;
  }, [captacoesDoAno, ministeriaisDoAno, eventos]);

  // "Atividade recente" é a linha do tempo de verdade (o que foi registrado em cada captação),
  // não a lista de cadastros — ver item 8 do pedido.
  const captacoesPorId = useMemo(() => new Map([...captacoesDoAno, ...ministeriaisDoAno].map((c) => [c.id, c])), [captacoesDoAno, ministeriaisDoAno]);
  const ultimosAndamentos = useMemo(
    () => eventos.filter((e) => captacoesPorId.has(e.captacao_id)).sort((a, b) => (b.data || '').localeCompare(a.data || '')).slice(0, 8),
    [eventos, captacoesPorId]
  );

  // Contatos que estão há 15+ dias sem nenhum andamento novo na linha do tempo, só pra quem
  // ainda está em articulação ou confirmado verbalmente (ver elegivelParaEsfriar em
  // CaptacaoTimeline.jsx e item 3 do pedido) — precisam de atenção.
  const esfriando = useMemo(
    () =>
      captacoesDoAno
        .filter(elegivelParaEsfriar)
        .map((c) => ({ captacao: c, dias: diasSemAndamento(c, eventos) }))
        .filter((x) => x.dias !== null && x.dias >= 15)
        .sort((a, b) => b.dias - a.dias),
    [captacoesDoAno, eventos]
  );

  // "Próximos compromissos" — só a assessoria vê (ver item 5 do complemento da Agenda); não
  // depende do ano da LOA selecionado, é sempre "os 5 próximos" a partir de agora.
  const agendaDaEsfera = useMemo(() => (!ehMilitar ? agenda.filter((a) => a.esfera === esfera) : []), [agenda, esfera, ehMilitar]);
  const proximosCompromissos = useMemo(() => {
    const todos = compromissosUnificados(agendaDaEsfera, entregas);
    const { proximos } = separarProximosEAnteriores(todos);
    const agora = Date.now();
    // Aniversário só aparece aqui com até 30 dias de antecedência, senão ele sozinho esconderia
    // reuniões e entregas de verdade (ver item 6 do pedido).
    return proximos.filter((c) => c.tipo !== 'Aniversário' || (new Date(c.inicio).getTime() - agora) / 86400000 <= 30).slice(0, 5);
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

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 pb-24 sm:px-6 lg:px-10 lg:pb-8">
      <ScrollReveal>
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

      {(() => {
        const t = totaisLoa;
        // Sempre filtra Destinações respeitando o ano escolhido aqui — ver item 1 do pedido.
        const linkEtapa = (estagio, origem) =>
          `/${esfera}/destinacoes?ano=${anoSelecionado}${estagio ? `&etapa=${encodeURIComponent(estagio)}` : ''}${origem ? `&origem=${origem}` : ''}`;

        if (ehMilitar) {
          return (
            <>
              <ScrollReveal delay={0.04} className="mt-6">
                <StatCard to={linkEtapa()} dense valueSize="text-3xl" label="Total solicitado" value={fmtRCompact(t.solicitado)} icon={<LuBanknote />} accent="slate" />
              </ScrollReveal>
              <ScrollReveal delay={0.05} className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
                <StatCard to={linkEtapa('Em articulação')} dense valueSize="text-2xl" label="Em articulação" value={fmtRCompact(t.emArticulacao)} icon={<LuHandshake />} accent="slate" />
                <StatCard to={linkEtapa('Confirmado verbalmente')} dense valueSize="text-2xl" label="Confirmado verbalmente" value={fmtRCompact(t.confirmadoVerbal)} icon={<LuFlag />} accent="orange" />
                <StatCard to={linkEtapa('Indicado pelo parlamentar')} dense valueSize="text-2xl" label="Indicado pelo parlamentar" value={fmtRCompact(t.indicado)} sub={t.contingenciado > 0 ? `${fmtRCompact(t.contingenciado)} contingenciado` : undefined} icon={<LuTrophy />} accent="purple" />
                <StatCard to={linkEtapa('Efetivamente captado')} dense valueSize="text-2xl" label="Efetivamente captado" value={fmtRCompact(t.captado)} icon={<LuTrophy />} accent="emerald" />
              </ScrollReveal>
              {t.arquivadoQtd > 0 && (
                <ScrollReveal delay={0.055} className="mt-2 text-xs text-slate-400">
                  Arquivado: {t.arquivadoQtd} ({fmtRCompact(t.arquivadoValor)}) — não vai destinar.
                </ScrollReveal>
              )}
            </>
          );
        }

        return (
          <>
            {/* a) Total captado — o maior cartão, parlamentar + ministerial, só o efetivamente
                captado. */}
            <ScrollReveal delay={0.04} className="mt-6">
              <StatCard to={linkEtapa('Efetivamente captado')} dense valueSize="text-4xl" label="Total captado" value={fmtRCompact(totalCaptadoGeral)} icon={<LuTrophy />} accent="emerald" />
            </ScrollReveal>
            {/* b) Os dois que somam o total acima. */}
            <ScrollReveal delay={0.045} className="mt-3 grid grid-cols-2 gap-3">
              <StatCard to={linkEtapa('Efetivamente captado', 'Ministerial')} dense valueSize="text-2xl" label="Ministerial" value={fmtRCompact(totaisMinisterial.captado)} icon={<LuLandmark />} accent="emerald" />
              <StatCard to={linkEtapa('Efetivamente captado', 'Parlamentar')} dense valueSize="text-2xl" label="Parlamentar (Congresso Nacional)" value={fmtRCompact(t.captado)} icon={<LuTrophy />} accent="emerald" />
            </ScrollReveal>
            {/* c) Indicado (com contingenciado embaixo), Confirmado verbalmente, Em articulação. */}
            <ScrollReveal delay={0.05} className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <StatCard to={linkEtapa('Indicado pelo parlamentar')} dense valueSize="text-2xl" label="Indicado pelo parlamentar" value={fmtRCompact(t.indicado)} sub={t.contingenciado > 0 ? `${fmtRCompact(t.contingenciado)} contingenciado` : undefined} icon={<LuTrophy />} accent="purple" />
              <StatCard to={linkEtapa('Confirmado verbalmente')} dense valueSize="text-2xl" label="Confirmado verbalmente" value={fmtRCompact(t.confirmadoVerbal)} icon={<LuFlag />} accent="orange" />
              <StatCard to={linkEtapa('Em articulação')} dense valueSize="text-2xl" label="Em articulação" value={fmtRCompact(t.emArticulacao)} icon={<LuHandshake />} accent="slate" />
            </ScrollReveal>
            {t.arquivadoQtd > 0 && (
              <ScrollReveal delay={0.055} className="mt-2 text-xs text-slate-400">
                Arquivado: {t.arquivadoQtd} ({fmtRCompact(t.arquivadoValor)}) — não vai destinar.
              </ScrollReveal>
            )}
            {/* d) Total solicitado por último, menor. */}
            <ScrollReveal delay={0.058} className="mt-3">
              <StatCard to={linkEtapa()} dense valueSize="text-lg" label="Total solicitado" value={fmtRCompact(t.solicitado + totaisMinisterial.solicitado)} icon={<LuBanknote />} accent="slate" />
            </ScrollReveal>
            <ScrollReveal delay={0.06} className="mt-3 grid grid-cols-2 gap-3">
              <StatCard dense valueSize="text-2xl" label="Articulações cadastradas" value={totalArticulacoes} icon={<LuHandshake />} accent="purple" />
              <StatCard dense valueSize="text-2xl" label="Andamentos registrados" value={totalAndamentos} icon={<LuCalendarCheck />} accent="slate" />
            </ScrollReveal>
          </>
        );
      })()}

      {!ehMilitar && (
        <ScrollReveal delay={0.07} className="mt-2 flex items-center gap-1.5 text-xs text-slate-400">
          O que significa cada etapa?
          <InfoDica>
            "Em articulação" e "Confirmado verbalmente" ainda não são oficiais. "Indicado pelo parlamentar" é só o que ele já oficializou — já inclui o "Efetivamente captado" (a parte que virou compra/obra/contrato). "Total solicitado" é tudo que foi pleiteado (menos o arquivado). Articulações e andamentos são da captação feita pelos quartéis.
          </InfoDica>
        </ScrollReveal>
      )}

      {!ehMilitar && !loadingAgenda && !loadingEntregas && (
        <ScrollReveal delay={0.08} className="mt-4 grid gap-4 lg:grid-cols-2">
          <div className={esfriando.length === 0 ? 'lg:col-span-2' : ''}>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between gap-3">
                <p className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <LuCalendarDays className="h-4 w-4 text-red-500" /> Próximos compromissos
                </p>
                <Link to={`/${esfera}/agenda`} className={btnGhost}>Ver todos</Link>
              </div>
              {proximosCompromissos.length > 0 ? (
                <div className="mt-3 flex flex-col gap-2">
                  {proximosCompromissos.map((c) => (
                    <Link
                      key={c.linkId}
                      to={`/${esfera}/agenda?busca=${encodeURIComponent(c.titulo)}`}
                      className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 px-3 py-2 text-sm transition hover:border-red-300 dark:border-slate-800"
                    >
                      <span className="min-w-0 truncate text-slate-700 dark:text-slate-200">{c.titulo}</span>
                      <span className="shrink-0 text-xs text-slate-400">
                        {new Date(c.inicio).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' })}
                        {!c.diaInteiro && ` · ${new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }).format(new Date(c.inicio))}`}
                      </span>
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="mt-3 flex flex-col items-start gap-2">
                  <p className="text-sm text-slate-400">Nenhum compromisso próximo.</p>
                  <Link to={`/${esfera}/agenda`} className={`${btnPrimary} min-h-[44px]`}>
                    <LuPlus className="mr-1 inline h-3.5 w-3.5" /> Novo
                  </Link>
                </div>
              )}
            </div>
          </div>

          {esfriando.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between gap-3">
                <p className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <LuTriangleAlert className="h-4 w-4 text-amber-500" /> Precisam de atenção ({esfriando.length})
                </p>
              </div>
              <div className="mt-3 flex flex-col gap-2">
                {(mostrarTodosEsfriando ? esfriando : esfriando.slice(0, 5)).map(({ captacao: c }) => {
                  const linkTo = linkParlamentarDaCaptacao(esfera, parlamentares, c);
                  const quemOuOrgao = c.origem === 'Ministerial' ? c.orgao : c.parlamentarNome;
                  const linha = (
                    <>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">{juntarPartes([c.quartelNome || c.municipio, quemOuOrgao])}</p>
                        <p className="truncate text-xs text-slate-500">{c.objeto}</p>
                      </div>
                      <AlertaParado captacao={c} eventos={eventos} />
                    </>
                  );
                  const className = 'flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/40 p-3 transition dark:border-amber-900 dark:bg-amber-500/5';
                  return linkTo ? (
                    <Link key={c.id} to={linkTo} className={`${className} hover:border-red-300 dark:hover:border-red-900`}>{linha}</Link>
                  ) : (
                    <div key={c.id} className={className}>{linha}</div>
                  );
                })}
              </div>
              {esfriando.length > 5 && (
                <button type="button" onClick={() => setMostrarTodosEsfriando((v) => !v)} className="mt-3 text-xs font-medium text-red-600 hover:text-red-700 dark:text-red-400">
                  {mostrarTodosEsfriando ? '− Mostrar menos' : `Ver todos (${esfriando.length})`}
                </button>
              )}
            </div>
          )}
        </ScrollReveal>
      )}

      {!ehMilitar && (
      <ScrollReveal delay={0.12} className="mt-6 grid gap-4 lg:grid-cols-2">
        <ChartCard icon={LuBanknote} title="Relatório de captação" sub="Valor previsto por quartel">
          {porCaptacao.length ? (
            <BarCard
              data={porCaptacao.slice(0, 10).map((q) => ({ name: q.nome, value: q.totalPrevisto }))}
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

        <ChartCard icon={LuHandshake} title="Relatório de articulação" sub="Cadastros + reuniões por quartel">
          {porArticulacao.length ? (
            <BarCard
              data={porArticulacao.slice(0, 10).map((q) => ({ name: q.nome, value: q.qtdArticulacoes }))}
              valueFmt={(v) => `${v} cadastro${v === 1 ? '' : 's'}`}
              color={corAqua}
              trackColor={trackColor}
              gradId="gradArticulacao"
              tooltipStyle={tooltipStyle}
              allowDecimals={false}
            />
          ) : (
            <p className="mt-6 text-center text-xs text-slate-400">Nenhuma articulação cadastrada ainda.</p>
          )}
        </ChartCard>
      </ScrollReveal>
      )}

      <ScrollReveal delay={0.18} className="mt-6">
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
    </div>
  );
}
