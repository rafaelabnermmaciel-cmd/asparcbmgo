import { useEffect, useState, useCallback, useRef } from 'react';
import { supabase, supabaseConfigurado } from './supabase.js';
import { notificarCaptacao, notificarPedidoSenha } from './emailjs.js';

// Deputados/senadores/votos de Goiás continuam vindo de JSON estático (são dados só de
// leitura, filtrados do painel-nacional — ver scripts/gerar-parlamentares-go.js). Quartéis,
// militares, stakeholders e captações agora vivem no Supabase (banco de verdade, totalmente
// editável pelo próprio site — ver SETUP.md), porque são dados que mudam com o uso do dia a dia.
// O Supabase (PostgREST) só devolve até um certo número de linhas por consulta (o padrão do
// projeto pode ser bem menor que o total de dados, ex.: 100) — isso pegou os quase 3 mil
// militares do Almanaque de surpresa, cortando a lista pela metade. Essa função busca "em
// páginas" até não sobrar mais nada, então nenhuma lista (por maior que fique) volta cortada.
async function fetchAllRows(table, orderCol) {
  const PAGE = 1000;
  let tudo = [];
  let inicio = 0;
  for (;;) {
    const { data, error } = await supabase.from(table).select('*').order(orderCol).range(inicio, inicio + PAGE - 1);
    if (error) throw error;
    tudo = tudo.concat(data || []);
    if (!data || data.length < PAGE) break;
    inicio += PAGE;
  }
  return tudo;
}

async function fetchJson(path, fallback) {
  try {
    const res = await fetch(path, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`${res.status} ao buscar ${path}`);
    return await res.json();
  } catch (err) {
    console.warn(`[data] falha ao carregar ${path}:`, err.message);
    return fallback;
  }
}

// Cache em memória (fora do React) pra não refazer o mesmo fetch toda vez que a pessoa troca
// de página — a lista de parlamentares é a mesma o tempo todo, só muda recarregando o site.
const cachePromises = new Map();
function fetchJsonCacheado(path, fallback) {
  if (!cachePromises.has(path)) cachePromises.set(path, fetchJson(path, fallback));
  return cachePromises.get(path);
}

export function useParlamentaresGO() {
  const [state, setState] = useState({ loading: true, parlamentares: [] });
  useEffect(() => {
    let cancelled = false;
    fetchJsonCacheado(`${import.meta.env.BASE_URL}data/parlamentares-go.json`, []).then((parlamentares) => {
      if (!cancelled) setState({ loading: false, parlamentares });
    });
    return () => { cancelled = true; };
  }, []);
  return state;
}

// Votos nominais recebidos por cada parlamentar de GO (federal e estadual) numa eleição —
// 2022 (ver scripts/fetch-votos-go-2022.js) ou 2026 (ver scripts/fetch-votos-go-2026.js).
// Chave: "casa:id" (mesmo padrão de parlamentarKeyDe usado no resto do app).
export function useResultadosEleitorais(ano = 2022) {
  const [state, setState] = useState({ loading: true, resultados: {} });
  useEffect(() => {
    let cancelled = false;
    fetchJson(`${import.meta.env.BASE_URL}data/votos-go-${ano}.json`, {}).then((resultados) => {
      if (!cancelled) setState({ loading: false, resultados });
    });
    return () => { cancelled = true; };
  }, [ano]);
  return state;
}

// Comissões (e cargo — presidente, vice-presidente, titular, suplente) de cada deputado
// federal/senador de GO — ver scripts/gerar-comissoes.js. Chave: "casa:id". Só aparece no
// perfil do parlamentar pra quem é assessoria (ver ParlamentarPerfil.jsx); deputados estaduais
// (ALEGO) ainda não têm esse dado.
export function useComissoesGO() {
  const [state, setState] = useState({ loading: true, comissoes: {} });
  useEffect(() => {
    let cancelled = false;
    fetchJson(`${import.meta.env.BASE_URL}data/comissoes-go.json`, {}).then((comissoes) => {
      if (!cancelled) setState({ loading: false, comissoes });
    });
    return () => { cancelled = true; };
  }, []);
  return state;
}

// Quartéis são totalmente editáveis pelo próprio site (aba Acesso restrito) — adicionar,
// renomear, apagar — sem precisar entrar no Supabase (RLS permite, ver supabase/schema.sql).
export function useQuarteis() {
  const [state, setState] = useState({ loading: true, erro: null, quarteis: [] });

  const recarregar = useCallback(async () => {
    if (!supabaseConfigurado) { setState({ loading: false, erro: null, quarteis: [] }); return; }
    try {
      setState({ loading: false, erro: null, quarteis: await fetchAllRows('quarteis', 'nome') });
    } catch (err) {
      console.warn('[data] falha ao carregar quarteis:', err.message);
      setState({ loading: false, erro: err.message || 'Falha ao carregar quartéis.', quarteis: [] });
    }
  }, []);

  useEffect(() => { recarregar(); }, [recarregar]);

  const addQuartel = useCallback(async (q) => {
    const { error } = await supabase.from('quarteis').insert(q);
    if (error) throw new Error(error.message);
    await recarregar();
  }, [recarregar]);

  const updateQuartel = useCallback(async (id, patch) => {
    const { error } = await supabase.from('quarteis').update(patch).eq('id', id);
    if (error) throw new Error(error.message);
    await recarregar();
  }, [recarregar]);

  const removeQuartel = useCallback(async (id) => {
    const { error } = await supabase.from('quarteis').delete().eq('id', id);
    if (error) throw new Error(error.message);
    await recarregar();
  }, [recarregar]);

  return { loading: state.loading, erro: state.erro, quarteis: state.quarteis, addQuartel, updateQuartel, removeQuartel, tentarDeNovo: recarregar };
}

// Um militar por linha — posto, RG, nome e o quartel (quartel_id), que pode estar vazio pra
// quem ainda não foi vinculado manualmente (ver supabase/schema.sql). Usado como pool de
// "responsável" no Cadastrar primeiro contato, e editável pela aba Acesso restrito (apagar um
// quartel também apaga o vínculo dos militares dele — on delete cascade).
export function useMilitares() {
  const [state, setState] = useState({ loading: true, militares: [] });

  const recarregar = useCallback(async () => {
    if (!supabaseConfigurado) { setState({ loading: false, militares: [] }); return; }
    try {
      setState({ loading: false, militares: await fetchAllRows('militares', 'id') });
    } catch (err) {
      console.warn('[data] falha ao carregar militares:', err.message);
      setState({ loading: false, militares: [] });
    }
  }, []);

  useEffect(() => { recarregar(); }, [recarregar]);

  const addMilitar = useCallback(async (m) => {
    const { error } = await supabase.from('militares').insert(m);
    if (error) throw new Error(error.message);
    await recarregar();
  }, [recarregar]);

  const updateMilitar = useCallback(async (id, patch) => {
    const { error } = await supabase.from('militares').update(patch).eq('id', id);
    if (error) throw new Error(error.message);
    await recarregar();
  }, [recarregar]);

  const removeMilitar = useCallback(async (id) => {
    const { error } = await supabase.from('militares').delete().eq('id', id);
    if (error) throw new Error(error.message);
    await recarregar();
  }, [recarregar]);

  return { loading: state.loading, militares: state.militares, addMilitar, updateMilitar, removeMilitar };
}

// Stakeholders (contatos de captação de cada parlamentar) são totalmente editáveis pelo
// próprio perfil do parlamentar no site — adicionar, editar, apagar — sem precisar entrar no
// Supabase (RLS permite, ver supabase/schema.sql). Pode ter mais de um stakeholder por
// parlamentar.
export function useStakeholders() {
  const [state, setState] = useState({ loading: true, stakeholders: [] });

  const recarregar = useCallback(async () => {
    if (!supabaseConfigurado) { setState({ loading: false, stakeholders: [] }); return; }
    try {
      setState({ loading: false, stakeholders: await fetchAllRows('stakeholders', 'id') });
    } catch (err) {
      console.warn('[data] falha ao carregar stakeholders:', err.message);
      setState({ loading: false, stakeholders: [] });
    }
  }, []);

  useEffect(() => { recarregar(); }, [recarregar]);

  const addStakeholder = useCallback(async (s) => {
    const { data, error } = await supabase.from('stakeholders').insert(s).select().single();
    if (error) throw new Error(error.message);
    await recarregar();
    return data;
  }, [recarregar]);

  const updateStakeholder = useCallback(async (id, patch) => {
    const { error } = await supabase.from('stakeholders').update(patch).eq('id', id);
    if (error) throw new Error(error.message);
    await recarregar();
  }, [recarregar]);

  const removeStakeholder = useCallback(async (id) => {
    const { error } = await supabase.from('stakeholders').delete().eq('id', id);
    if (error) throw new Error(error.message);
    await recarregar();
  }, [recarregar]);

  return { loading: state.loading, stakeholders: state.stakeholders, addStakeholder, updateStakeholder, removeStakeholder };
}

// Assessores de gabinete (nome/cargo/telefone de quem trabalha com cada parlamentar) — dado
// de contato só da assessoria parlamentar (RLS bloqueia militar até de ler, ver
// supabase/schema.sql). Editável direto no perfil do parlamentar, mesmo padrão de stakeholders.
export function useAssessores() {
  const [state, setState] = useState({ loading: true, assessores: [] });

  const recarregar = useCallback(async () => {
    if (!supabaseConfigurado) { setState({ loading: false, assessores: [] }); return; }
    try {
      setState({ loading: false, assessores: await fetchAllRows('assessores', 'id') });
    } catch (err) {
      console.warn('[data] falha ao carregar assessores:', err.message);
      setState({ loading: false, assessores: [] });
    }
  }, []);

  useEffect(() => { recarregar(); }, [recarregar]);

  const addAssessor = useCallback(async (a) => {
    const { error } = await supabase.from('assessores').insert(a);
    if (error) throw new Error(error.message);
    await recarregar();
  }, [recarregar]);

  const updateAssessor = useCallback(async (id, patch) => {
    const { error } = await supabase.from('assessores').update(patch).eq('id', id);
    if (error) throw new Error(error.message);
    await recarregar();
  }, [recarregar]);

  const removeAssessor = useCallback(async (id) => {
    const { error } = await supabase.from('assessores').delete().eq('id', id);
    if (error) throw new Error(error.message);
    await recarregar();
  }, [recarregar]);

  return { loading: state.loading, assessores: state.assessores, addAssessor, updateAssessor, removeAssessor };
}

// Situações possíveis de uma entrega (ver Entregas.jsx) — separado da etapa da captação de
// propósito: cadastrar/mudar uma entrega nunca muda etapa nem soma nos totais do Dashboard.
export const SITUACOES_ENTREGA = ['Pendente', 'Planejada', 'Realizada'];

// Título de uma entrega sem repetir a mesma coisa duas vezes — "UR-385" (não "UR · UR-385")
// quando o prefixo já começa com o próprio objeto; senão "ASA-303 · Viatura", prefixo primeiro.
export function tituloEntrega(e) {
  const prefixo = (e.prefixo || '').trim();
  const objeto = (e.objeto || '').trim();
  if (!prefixo) return objeto || 'Sem objeto definido';
  if (!objeto || prefixo.toUpperCase().startsWith(objeto.toUpperCase())) return prefixo;
  return `${prefixo} · ${objeto}`;
}

// Cidade de uma entrega: o local da cerimônia tem prioridade (uma UR pode ser entregue numa
// cidade diferente da sede do quartel, ex: UR-375 é de Padre Bernardo, com quartel sediado em
// Águas Lindas de Goiás) — o município do quartel só entra quando o local não foi preenchido.
export function cidadeEntrega(e, quartel) {
  return e.local_cerimonia || quartel?.municipio || '';
}

// AGENDA ------------------------------------------------------------------------------------
// Compromissos (reuniões, cerimônias, audiências...) — só a assessoria parlamentar vê e edita
// (RLS já criada direto no Supabase). As tabelas "agenda" e "agenda_link" já existem no banco
// (criadas por SQL, por fora deste arquivo) — aqui só lê/grava pelas colunas que já existem.
export const TIPOS_AGENDA = ['Cerimônia', 'Reunião', 'Visita', 'Audiência', 'Prazo', 'Aniversário', 'Outro'];
export const TEMAS_SUGERIDOS_AGENDA = ['Emendas', 'Legislativo'];

// "Prazo" continua gravado assim no banco (valor de agenda.tipo) — só o nome muda na tela, pra
// "Data-limite" (ver item 4 do pedido). Em todo lugar que mostra o tipo pra pessoa, passe por
// aqui antes de exibir.
export function rotuloTipoAgenda(tipo) {
  return tipo === 'Prazo' ? 'Data-limite' : tipo;
}

function rowParaAgenda(row) {
  return {
    id: row.id,
    titulo: row.titulo || '',
    tipo: row.tipo || '',
    tema: row.tema || '',
    inicio: row.inicio,
    fim: row.fim || null,
    diaInteiro: row.dia_inteiro || false,
    repeteTodoAno: row.repete_todo_ano || false,
    local: row.local || '',
    convidados: row.convidados || '',
    observacoes: row.observacoes || '',
    comissao: row.comissao || '',
    proposicao: row.proposicao || '',
    importante: row.importante || false,
    esfera: row.esfera || 'federal',
    parlamentaresKeys: row.parlamentares_keys || [],
    captacoesIds: row.captacoes_ids || [],
    criadoEm: row.criado_em,
    atualizadoEm: row.atualizado_em,
  };
}

const CAMPOS_TEXTO_AGENDA = ['titulo', 'tipo', 'tema', 'local', 'convidados', 'observacoes', 'comissao', 'proposicao', 'esfera'];
const CAMPOS_ARRAY_AGENDA = ['parlamentaresKeys', 'captacoesIds'];
const MAPA_AGENDA = {
  titulo: 'titulo', tipo: 'tipo', tema: 'tema', inicio: 'inicio', fim: 'fim', diaInteiro: 'dia_inteiro',
  repeteTodoAno: 'repete_todo_ano', local: 'local', convidados: 'convidados', observacoes: 'observacoes',
  comissao: 'comissao', proposicao: 'proposicao', importante: 'importante', esfera: 'esfera',
  parlamentaresKeys: 'parlamentares_keys', captacoesIds: 'captacoes_ids',
};

// Converte o payload em camelCase pras colunas certas — serve tanto pra gravar um compromisso
// novo (manda tudo) quanto pra editar só alguns campos (manda só as chaves que vieram). Campo
// de texto nunca vai nulo pro banco (coluna não aceita); os dois campos de lista (parlamentares
// e destinações ligadas, ver complemento do pedido) nunca vão nulo também, só lista vazia.
// "chave_importacao" nunca é mexida aqui, fica como o banco já deixou.
function paraLinhaAgenda(f) {
  const linha = {};
  for (const [chaveJs, coluna] of Object.entries(MAPA_AGENDA)) {
    if (!(chaveJs in f)) continue;
    let valor = f[chaveJs];
    if (CAMPOS_TEXTO_AGENDA.includes(chaveJs) && valor == null) valor = '';
    if (CAMPOS_ARRAY_AGENDA.includes(chaveJs) && !Array.isArray(valor)) valor = [];
    linha[coluna] = valor;
  }
  return linha;
}

// Resolve os nomes dos parlamentares ligados a um compromisso (agenda: lista de chaves
// "casa:id" contra a bancada atual; entrega: nome já gravado literal na própria entrega, só
// um). Usado pra mostrar etiquetas no cartão e montar a descrição do .ics (ver item 8).
export function nomesCompromisso(c, parlamentares) {
  if (c.origem === 'entrega') return c.parlamentaresNomesBrutos || [];
  const porChave = new Map((parlamentares || []).map((p) => [`${p.casa}:${p.id}`, p]));
  const resolvidos = (c.parlamentaresKeys || []).map((k) => porChave.get(k)?.nome).filter(Boolean);
  // Andamento de ex-parlamentar sem ficha: a chave não resolve, usa o nome gravado na
  // captação mesmo (ver item 2 do complemento da Agenda).
  if (c.origem === 'andamento' && resolvidos.length === 0) return c.parlamentaresNomesBrutos || [];
  return resolvidos;
}

// Resolve as captações (destinações) ligadas a um compromisso, pelos ids gravados em
// captacoes_ids — contra a lista completa de captações (sem filtro de esfera), já que um
// compromisso pode referenciar qualquer uma que o parlamentar ligado tenha.
export function captacoesDoCompromisso(c, captacoes) {
  const porId = new Map((captacoes || []).map((cc) => [cc.id, cc]));
  return (c.captacoesIds || []).map((id) => porId.get(id)).filter(Boolean);
}

export function useAgenda() {
  const [state, setState] = useState({ loading: true, erro: null, agenda: [] });

  const recarregar = useCallback(async () => {
    if (!supabaseConfigurado) { setState({ loading: false, erro: null, agenda: [] }); return; }
    try {
      const linhas = await fetchAllRows('agenda', 'inicio');
      setState({ loading: false, erro: null, agenda: linhas.map(rowParaAgenda) });
    } catch (err) {
      console.warn('[data] falha ao carregar agenda:', err.message);
      setState({ loading: false, erro: err.message || 'Falha ao carregar a agenda.', agenda: [] });
    }
  }, []);

  useEffect(() => { recarregar(); }, [recarregar]);

  const addCompromisso = useCallback(async (c) => {
    const { data: inserido, error } = await supabase.from('agenda').insert(paraLinhaAgenda(c)).select().single();
    if (error) throw new Error(error.message);
    await recarregar();
    return rowParaAgenda(inserido);
  }, [recarregar]);

  const updateCompromisso = useCallback(async (id, patch) => {
    const { error } = await supabase.from('agenda').update(paraLinhaAgenda(patch)).eq('id', id);
    if (error) throw new Error(error.message);
    await recarregar();
  }, [recarregar]);

  const removeCompromisso = useCallback(async (id) => {
    const { error } = await supabase.from('agenda').delete().eq('id', id);
    if (error) throw new Error(error.message);
    await recarregar();
  }, [recarregar]);

  return { loading: state.loading, erro: state.erro, agenda: state.agenda, addCompromisso, updateCompromisso, removeCompromisso, tentarDeNovo: recarregar };
}

// Link de assinatura da agenda pelo celular — UMA linha só (id = true), que a assessoria só
// pode ler e atualizar (nunca criar outra nem apagar — ver RLS já criada no Supabase). "Trocar
// link" é só um UPDATE nessa linha com um código novo; o antigo para de valer na hora, porque
// foi substituído (não existe coluna "ativo").
export function useAgendaLink() {
  const [state, setState] = useState({ loading: true, erro: null, link: null });

  const recarregar = useCallback(async () => {
    if (!supabaseConfigurado) { setState({ loading: false, erro: null, link: null }); return; }
    try {
      const { data, error } = await supabase.from('agenda_link').select('*').eq('id', true).maybeSingle();
      if (error) throw error;
      setState({ loading: false, erro: null, link: data });
    } catch (err) {
      console.warn('[data] falha ao carregar agenda_link:', err.message);
      setState({ loading: false, erro: err.message || 'Falha ao carregar o link da agenda.', link: null });
    }
  }, []);

  useEffect(() => { recarregar(); }, [recarregar]);

  // 64 caracteres hexadecimais — duas vezes crypto.randomUUID() sem os hífens.
  const trocarLink = useCallback(async () => {
    const codigo = (crypto.randomUUID() + crypto.randomUUID()).replace(/-/g, '');
    const { error } = await supabase.from('agenda_link').update({ codigo, criado_em: new Date().toISOString() }).eq('id', true);
    if (error) throw new Error(error.message);
    await recarregar();
    return codigo;
  }, [recarregar]);

  return { loading: state.loading, erro: state.erro, link: state.link, trocarLink, tentarDeNovo: recarregar };
}

// Junta compromissos da agenda com as entregas que já têm data de cerimônia marcada — tudo
// num só formato pra exibir no calendário, sem duplicar nada: a entrega continua existindo só
// na tabela "entregas", isso aqui é só leitura (ver item 4 do pedido). "linkId" é o alvo
// estável pra identificar o item (prefixado por origem, já que os dois têm "id" numérico).
// Monta o "título" e o "quem" de um andamento a partir da captação — objeto + cidade/quartel
// no título; parlamentar (ou órgão, se ministerial) como "quem" (ver item 2 do complemento).
function tituloEDonoDoAndamento(c) {
  return {
    titulo: juntarPartes([c.objeto, c.quartelNome || c.municipio]),
    quemOuOrgao: c.origem === 'Ministerial' ? c.orgao : c.parlamentarNome,
  };
}

// A Agenda só lê a linha do tempo das destinações (captacao_eventos) — nunca grava nada nela
// nem copia pra tabela "agenda" (ver item inicial do complemento). `eventos` e `captacoes` só
// vêm preenchidos quando quem chama quer essa 3ª origem (a própria Agenda.jsx); Dashboard e o
// bloco "Agenda" da ficha continuam chamando sem esses dois argumentos, então nunca veem
// andamento (ver itens 9/10).
export function compromissosUnificados(agenda, entregas, eventos = [], captacoes = []) {
  const daAgenda = agenda.map((c) => ({
    origem: 'agenda',
    id: c.id,
    linkId: `agenda-${c.id}`,
    titulo: c.titulo,
    tipo: c.tipo,
    tema: c.tema,
    inicio: c.inicio,
    fim: c.fim,
    diaInteiro: c.diaInteiro,
    repeteTodoAno: c.repeteTodoAno,
    importante: c.importante,
    local: c.local,
    convidados: c.convidados,
    observacoes: c.observacoes,
    comissao: c.comissao,
    proposicao: c.proposicao,
    esfera: c.esfera,
    parlamentaresKeys: c.parlamentaresKeys || [],
    captacoesIds: c.captacoesIds || [],
  }));
  const dasEntregas = entregas
    .filter((e) => e.data_cerimonia)
    .map((e) => ({
      origem: 'entrega',
      id: e.id,
      linkId: `entrega-${e.id}`,
      titulo: tituloEntrega(e),
      tipo: 'Entrega',
      tema: '',
      inicio: `${e.data_cerimonia}T12:00:00-03:00`, // sem hora marcada — meio-dia só pra ordenar certo no dia
      fim: null,
      diaInteiro: true,
      repeteTodoAno: false,
      importante: false,
      local: e.local_cerimonia || '',
      convidados: '',
      observacoes: e.observacoes || '',
      comissao: '',
      proposicao: '',
      esfera: '',
      parlamentaresKeys: e.parlamentar_key ? [e.parlamentar_key] : [],
      parlamentaresNomesBrutos: e.parlamentar_nome ? [e.parlamentar_nome] : [],
      captacoesIds: e.captacao_id ? [e.captacao_id] : [],
      diaChave: chaveDiaSP(`${e.data_cerimonia}T12:00:00-03:00`),
    }));

  let dosAndamentos = [];
  if (eventos.length && captacoes.length) {
    const captacoesPorId = new Map(captacoes.map((c) => [c.id, c]));
    const diasComEntregaPorCaptacao = new Set(dasEntregas.filter((e) => e.captacoesIds[0]).map((e) => `${e.captacoesIds[0]}|${e.diaChave}`));
    // "Registrar na linha do tempo" (CompromissoCard.jsx) grava um andamento com esse texto
    // exato — se o compromisso que o gerou ainda existe no mesmo dia pra mesma destinação,
    // mostra só o compromisso (ver item 3, regra c).
    const assinaturasDeCompromisso = new Set();
    for (const c of daAgenda) {
      const dia = chaveDiaSP(c.inicio);
      for (const capId of c.captacoesIds) {
        assinaturasDeCompromisso.add(`${capId}|${dia}|${normalizarBusca(`${c.tipo || 'Compromisso'}: ${c.titulo}`)}`);
      }
    }

    const brutos = eventos
      .map((e) => {
        const c = captacoesPorId.get(e.captacao_id);
        if (!c) return null;
        // Regra d (correção: a Agenda tem sua própria regra, separada da contagem de
        // articulações) — fora os tipos novos de documento e as mudanças de etapa, todo
        // andamento entra, inclusive sem tipo nenhum.
        if (!apareceNaAgenda(e.etapa)) return null;
        const dia = e.data;
        // Regra b: entrega e andamento da mesma destinação no mesmo dia — só a entrega.
        if (diasComEntregaPorCaptacao.has(`${c.id}|${dia}`)) return null;
        // Regra c: andamento criado a partir de um compromisso — só o compromisso.
        const assinatura = `${c.id}|${dia}|${normalizarBusca(e.descricao || '')}`;
        if (assinaturasDeCompromisso.has(assinatura)) return null;
        return { evento: e, captacao: c, dia };
      })
      .filter(Boolean);

    // Nível 1 — regra nova (item 4 do complemento): mesmo parlamentar/órgão + mesmo dia + mesma
    // destinação é uma reunião só, mesmo com textos diferentes — um cartão, listando etapa e
    // texto de cada andamento dela. Nunca apaga nenhum andamento do banco, só junta a exibição.
    const porDestino = new Map();
    for (const { evento, captacao: c, dia } of brutos) {
      const chaveQuem = c.parlamentarKey || (c.origem === 'Ministerial' ? `orgao:${c.orgao}` : `nome:${c.parlamentarNome}`);
      const chave = `${chaveQuem}|${dia}|${c.id}`;
      if (!porDestino.has(chave)) porDestino.set(chave, { dia, chaveQuem, captacao: c, itens: [] });
      porDestino.get(chave).itens.push({ tipo: evento.etapa || '', descricao: evento.descricao || '', fonte: evento.fonte || '', idEvento: evento.id });
    }

    // Nível 2 — regra antiga (uma visita só que tratou de várias destinações, com o mesmo
    // texto em cada uma): quando a destinação do nível 1 ficou com um andamento só, ainda pode
    // se juntar a outras destinações da mesma data/parlamentar com o texto idêntico, num cartão
    // só com a lista de destinações (ver regra a).
    const grupos = new Map();
    for (const bucket of porDestino.values()) {
      const textoUnico = bucket.itens.length === 1 ? normalizarBusca(bucket.itens[0].descricao) : null;
      const chave = textoUnico !== null ? `${bucket.chaveQuem}|${bucket.dia}|${textoUnico}` : `so|${bucket.chaveQuem}|${bucket.dia}|${bucket.captacao.id}`;
      if (!grupos.has(chave)) {
        const { quemOuOrgao } = tituloEDonoDoAndamento(bucket.captacao);
        const c = bucket.captacao;
        grupos.set(chave, {
          dia: bucket.dia,
          quemOuOrgao,
          parlamentarKey: c.parlamentarKey,
          parlamentarNome: !c.parlamentarKey && c.origem !== 'Ministerial' ? c.parlamentarNome : null,
          orgao: c.origem === 'Ministerial' ? c.orgao : null,
          captacoesInfo: [],
          baldes: [],
        });
      }
      const g = grupos.get(chave);
      g.captacoesInfo.push(bucket.captacao);
      g.baldes.push(bucket);
    }

    dosAndamentos = [...grupos.values()].map((g) => {
      const unica = g.captacoesInfo.length === 1 ? g.captacoesInfo[0] : null;
      const todosOsItens = g.baldes.flatMap((b) => b.itens);
      const titulo = unica
        ? tituloEDonoDoAndamento(unica).titulo
        : `${g.quemOuOrgao || 'Andamento'} — ${g.captacoesInfo.length} destinações`;
      // Um andamento só: mostra o texto puro. Mais de um (mesma destinação, vários andamentos
      // no mesmo dia): lista "Etapa: texto" de cada um, sem cortar nenhum.
      const observacoes = todosOsItens.length === 1
        ? todosOsItens[0].descricao
        : todosOsItens.map((it) => `${it.tipo || 'Andamento'}: ${it.descricao}`).join('\n');
      // Andamento do tipo "Solenidade" aparece na Agenda com o nome e a cor de "Cerimônia" (ver
      // item 3 da correção) — só quando o cartão é um andamento só desse tipo, nunca quando
      // juntou vários andamentos diferentes no mesmo dia.
      const ehSolenidade = todosOsItens.length === 1 && normalizarTipoAndamento(todosOsItens[0].tipo) === normalizarBusca('Solenidade');
      return {
        origem: 'andamento',
        id: todosOsItens[0].idEvento,
        linkId: `andamento-${todosOsItens[0].idEvento}`,
        titulo,
        tipo: ehSolenidade ? 'Cerimônia' : 'Andamento',
        tema: '',
        inicio: `${g.dia}T11:00:00-03:00`, // dia inteiro — antes das entregas (meio-dia) no mesmo dia
        fim: null,
        diaInteiro: true,
        repeteTodoAno: false,
        importante: false,
        local: '',
        convidados: '',
        observacoes,
        comissao: '',
        proposicao: '',
        esfera: '',
        parlamentaresKeys: g.parlamentarKey ? [g.parlamentarKey] : [],
        parlamentaresNomesBrutos: g.parlamentarNome ? [g.parlamentarNome] : [],
        orgao: g.orgao,
        captacoesIds: g.captacoesInfo.map((c) => c.id),
        // Itens com fonte, pra linha "Fonte: ..." + botão copiar SEI ao abrir o cartão (ver
        // item 4 do complemento: "ao abrir, mostre fonte... e SEI").
        itensAndamento: todosOsItens,
        // A busca olha a destinação, o quartel e a cidade mesmo quando o título virou "N
        // destinações" (ver item 6 do complemento da Agenda).
        buscaExtra: g.captacoesInfo.map((c) => juntarPartes([c.objeto, c.quartelNome, c.municipio, c.processoSei])).join(' | '),
      };
    });
  }

  return [...daAgenda, ...dasEntregas, ...dosAndamentos].sort((a, b) => new Date(a.inicio) - new Date(b.inicio));
}

// Busca sem acento ("leda" acha "Lêda") — usada em todas as buscas da Agenda (ver item 22).
export function normalizarBusca(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

// Dia de calendário (YYYY-MM-DD) de um instante, no fuso de São Paulo — chave usada pra
// comparar/agrupar compromissos por dia, e pra achar "hoje" certo não importa o fuso de quem
// está com o site aberto (ver item 24 do pedido).
export function chaveDiaSP(iso) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
}

function partesDataSP(iso) {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date(iso));
  const valor = (t) => Number(partes.find((p) => p.type === t)?.value);
  return { ano: valor('year'), mes: valor('month'), dia: valor('day') };
}

function horaComponentesSP(iso) {
  const partes = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(iso));
  const valor = (t) => partes.find((p) => p.type === t)?.value || '00';
  return `${valor('hour')}:${valor('minute')}:${valor('second')}`;
}

// Diferença em dias de calendário entre duas chaves YYYY-MM-DD (meio-dia UTC só pra não cair
// numa borda de fuso — o Brasil não tem mais horário de verão, mas a conta fica exata assim).
function diasEntre(a, b) {
  return Math.round((new Date(`${b}T12:00:00Z`) - new Date(`${a}T12:00:00Z`)) / 86400000);
}

function bissexto(ano) {
  return (ano % 4 === 0 && ano % 100 !== 0) || ano % 400 === 0;
}

// Projeta o início/fim de um compromisso que repete todo ano (aniversário) pro "anoAlvo" —
// mantém o mesmo horário e a mesma duração, e 29/02 vira 28/02 num ano comum (ver item 19).
// Não repete pra trás: anos antes do cadastro voltam null ("só nos anos seguintes").
function projetarOcorrenciaAnual(compromisso, anoAlvo) {
  const ini = partesDataSP(compromisso.inicio);
  if (anoAlvo < ini.ano) return null;
  const dia = ini.mes === 2 && ini.dia === 29 && !bissexto(anoAlvo) ? 28 : ini.dia;
  const chaveInicio = `${anoAlvo}-${String(ini.mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
  const inicio = `${chaveInicio}T${horaComponentesSP(compromisso.inicio)}-03:00`;
  if (!compromisso.fim) return { inicio, fim: null, chaveInicio, chaveFim: chaveInicio };
  const duracao = diasEntre(chaveDiaSP(compromisso.inicio), chaveDiaSP(compromisso.fim));
  const dFim = new Date(`${chaveInicio}T12:00:00Z`);
  dFim.setUTCDate(dFim.getUTCDate() + duracao);
  const chaveFim = dFim.toISOString().slice(0, 10);
  const fim = `${chaveFim}T${horaComponentesSP(compromisso.fim)}-03:00`;
  return { inicio, fim, chaveInicio, chaveFim };
}

// Todas as ocorrências de uma lista de compromissos que caem num dia (chave YYYY-MM-DD) —
// expande quem repete todo ano (projetado pro ano desse dia) e quem tem um período (fim), que
// aparece em todos os dias do intervalo (itens 19/20). O objeto devolvido já vem com
// início/fim ajustados pro ano certo só pra exibir — editar sempre mexe no registro original
// (mesmo id, "linkId").
export function ocorrenciasNoDia(compromissos, chaveDia) {
  const anoAlvo = Number(chaveDia.slice(0, 4));
  const resultado = [];
  for (const c of compromissos) {
    if (c.repeteTodoAno) {
      const proj = projetarOcorrenciaAnual(c, anoAlvo);
      if (proj && chaveDia >= proj.chaveInicio && chaveDia <= proj.chaveFim) {
        resultado.push({ ...c, inicio: proj.inicio, fim: proj.fim });
      }
      continue;
    }
    const chaveInicio = chaveDiaSP(c.inicio);
    const chaveFim = c.fim ? chaveDiaSP(c.fim) : chaveInicio;
    if (chaveDia >= chaveInicio && chaveDia <= chaveFim) resultado.push(c);
  }
  return resultado;
}

// Instante em que um compromisso deixa de ser "próximo" — dia inteiro (e entrega, que é sempre
// dia inteiro) conta até o fim do dia local; com hora marcada, é o próprio fim (ou início, sem
// fim) — ver item 23.
export function instanteFimDoCompromisso(c) {
  if (c.diaInteiro) return new Date(`${chaveDiaSP(c.fim || c.inicio)}T23:59:59-03:00`).getTime();
  return new Date(c.fim || c.inicio).getTime();
}

// Próxima ocorrência de um compromisso a partir de agora — pra quem não repete, é o próprio
// registro; pra quem repete todo ano, projeta esse ano ou o seguinte (o primeiro que ainda não
// terminou).
export function proximaOcorrencia(compromisso, referenciaMs = Date.now()) {
  if (!compromisso.repeteTodoAno) return { inicio: compromisso.inicio, fim: compromisso.fim };
  const anoRef = partesDataSP(new Date(referenciaMs).toISOString()).ano;
  for (let ano = anoRef; ano <= anoRef + 1; ano++) {
    const proj = projetarOcorrenciaAnual(compromisso, ano);
    if (!proj) continue;
    if (new Date(`${proj.chaveFim}T23:59:59-03:00`).getTime() >= referenciaMs) return { inicio: proj.inicio, fim: proj.fim };
  }
  return projetarOcorrenciaAnual(compromisso, anoRef + 1) || { inicio: compromisso.inicio, fim: compromisso.fim };
}

// Separa compromissos "modelo" (um por agenda/entrega) em próximos (ainda não terminou — quem
// repete todo ano entra aqui com a PRÓXIMA ocorrência, nunca duplicado por ano) e anteriores (só
// quem não repete e já terminou, do mais recente pro mais antigo) — ver itens 19/21/23.
export function separarProximosEAnteriores(compromissos, referenciaMs = Date.now()) {
  const proximos = [];
  const anteriores = [];
  for (const c of compromissos) {
    if (c.repeteTodoAno) {
      const ocorrencia = proximaOcorrencia(c, referenciaMs);
      proximos.push({ ...c, inicio: ocorrencia.inicio, fim: ocorrencia.fim });
      continue;
    }
    if (instanteFimDoCompromisso(c) >= referenciaMs) proximos.push(c);
    else anteriores.push(c);
  }
  proximos.sort((a, b) => new Date(a.inicio) - new Date(b.inicio));
  anteriores.sort((a, b) => new Date(b.inicio) - new Date(a.inicio));
  return { proximos, anteriores };
}

// "Segunda-feira, 28 de dezembro de 2026" — só a primeira letra maiúscula (ver item 25).
export function dataLongaCapitalizada(iso) {
  const texto = new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

const NOMES_MESES_LONGOS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

// "26 de abril" — só dia e mês, sem ano (ver item 27).
export function diaEMesPorExtenso(iso) {
  const { mes, dia } = partesDataSP(iso);
  return `${dia} de ${NOMES_MESES_LONGOS[mes - 1]}`;
}

// O compromisso tipo "Aniversário" ligado a esse parlamentar (lido de agenda.parlamentares_keys
// — nunca uma coluna nova nem data fixa no código, ver item 28). Null se não houver cadastrado.
export function aniversarioDoParlamentar(agenda, parlamentarKey) {
  return agenda.find((c) => c.tipo === 'Aniversário' && c.parlamentaresKeys?.includes(parlamentarKey)) || null;
}

// Aniversário (só dia e mês, sem ano) pela função aniversarios_parlamentares() — "security
// definer" feita pra o militar ver isso sem precisar de acesso à Agenda inteira (ver item 6 do
// pedido). Devolve parlamentar_key, dia, mes.
export function useAniversariosParlamentares() {
  const [porParlamentar, setPorParlamentar] = useState(new Map());

  useEffect(() => {
    if (!supabaseConfigurado) return;
    let cancelled = false;
    supabase.rpc('aniversarios_parlamentares').then(({ data, error }) => {
      if (cancelled) return;
      if (error) { console.warn('[data] falha ao carregar aniversários:', error.message); return; }
      setPorParlamentar(new Map((data || []).map((r) => [r.parlamentar_key, { dia: r.dia, mes: r.mes }])));
    });
    return () => { cancelled = true; };
  }, []);

  return porParlamentar;
}

// Monta um "compromisso" compatível com AniversarioLinha/diasAteProximoAniversario a partir só
// de dia/mês (sem ano, sem hora de verdade) — usado por quem não tem acesso à Agenda.
export function aniversarioViaRpc(porParlamentar, parlamentarKey) {
  const r = porParlamentar.get(parlamentarKey);
  if (!r) return null;
  const inicio = `${new Date().getFullYear()}-${String(r.mes).padStart(2, '0')}-${String(r.dia).padStart(2, '0')}T12:00:00-03:00`;
  return { tipo: 'Aniversário', inicio, parlamentaresKeys: [parlamentarKey] };
}

// Dias até a próxima vez que esse mês/dia cai, contando hoje como 0 — sempre tratado como
// anual (independente do "repete todo ano" estar marcado), só pro aniversário (ver item 29).
export function diasAteProximoAniversario(iso, referenciaMs = Date.now()) {
  const hojeChave = chaveDiaSP(new Date(referenciaMs).toISOString());
  const anoHoje = Number(hojeChave.slice(0, 4));
  const ini = partesDataSP(iso);
  for (const ano of [anoHoje, anoHoje + 1]) {
    const dia = ini.mes === 2 && ini.dia === 29 && !bissexto(ano) ? 28 : ini.dia;
    const chave = `${ano}-${String(ini.mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
    if (chave >= hojeChave) return diasEntre(hojeChave, chave);
  }
  return null;
}

// Junta num só jeito de mostrar (lista de {nome, funcao}) a lista estruturada nova — gravada
// como JSON dentro da própria coluna "participantes" que já existia, sem precisar de nenhuma
// coluna nova no banco — com os campos antigos representante/comandante/participantes em
// texto solto (entregas cadastradas antes dessa mudança), sem perder nenhum dado já gravado.
// Quando representante_tipo é "parlamentar", o próprio parlamentar conta como presente.
export function pessoasPresentes(e) {
  if (e.participantes) {
    try {
      const lista = JSON.parse(e.participantes);
      if (Array.isArray(lista)) return lista;
    } catch {
      // não é JSON — é o texto livre de antes, cai pro formato legado abaixo.
    }
  }
  const lista = [];
  if (e.representante_tipo === 'parlamentar' && e.parlamentar_nome) {
    lista.push({ nome: e.parlamentar_nome, funcao: 'Parlamentar' });
  } else if (e.representante_nome) {
    lista.push({ nome: e.representante_nome, funcao: 'Representante do gabinete' });
  }
  if (e.comandante_presente && e.comandante_nome) {
    lista.push({ nome: e.comandante_nome, funcao: 'Comandante da unidade' });
  }
  (e.participantes || '').split(/[,;]/).map((s) => s.trim()).filter(Boolean).forEach((nome) => {
    lista.push({ nome, funcao: '' });
  });
  return lista;
}

// Entregas do bem na unidade — tabela própria, independente de captações/destinações (ver
// comentário em supabase/schema.sql, seção 4.3).
export function useEntregas() {
  const [state, setState] = useState({ loading: true, entregas: [] });

  const recarregar = useCallback(async () => {
    if (!supabaseConfigurado) { setState({ loading: false, entregas: [] }); return; }
    try {
      setState({ loading: false, entregas: await fetchAllRows('entregas', 'id') });
    } catch (err) {
      console.warn('[data] falha ao carregar entregas:', err.message);
      setState({ loading: false, entregas: [] });
    }
  }, []);

  useEffect(() => { recarregar(); }, [recarregar]);

  const addEntrega = useCallback(async (e) => {
    const anexos = await uploadAnexos(e.anexos);
    const { error } = await supabase.from('entregas').insert({ ...e, anexos });
    if (error) throw new Error(error.message);
    await recarregar();
  }, [recarregar]);

  const updateEntrega = useCallback(async (id, patch) => {
    const linha = { ...patch };
    if (linha.anexos) linha.anexos = await uploadAnexos(linha.anexos);
    const { error } = await supabase.from('entregas').update(linha).eq('id', id);
    if (error) throw new Error(error.message);
    await recarregar();
  }, [recarregar]);

  // Muda a situação e guarda no histórico quando a data é informada (B3: "guardar a data de
  // cada mudança").
  const mudarSituacaoEntrega = useCallback(async (id, situacao, data) => {
    const { error } = await supabase.from('entregas').update({ situacao }).eq('id', id);
    if (error) throw new Error(error.message);
    const { error: erroHist } = await supabase.from('entrega_situacao_historico').insert({ entrega_id: id, situacao, data: data || undefined });
    if (erroHist) throw new Error(erroHist.message);
    await recarregar();
  }, [recarregar]);

  const removeEntrega = useCallback(async (id) => {
    const { error } = await supabase.from('entregas').delete().eq('id', id);
    if (error) throw new Error(error.message);
    await recarregar();
  }, [recarregar]);

  return { loading: state.loading, entregas: state.entregas, addEntrega, updateEntrega, mudarSituacaoEntrega, removeEntrega };
}

// Destinações de emenda (LOA) por parlamentar — hoje é só arquivo (toda destinação de verdade
// já virou captação, com ano_loa e ligada por captacao_id quando vem de uma importação antiga).
// Nenhuma tela lê mais esta tabela — ela fica só pra não perder o histórico de quem foi
// importado de onde; ver comentário em supabase/schema.sql, seção 4.3.
export function useDestinacoesLoa() {
  const [state, setState] = useState({ loading: true, destinacoes: [] });

  const recarregar = useCallback(async () => {
    if (!supabaseConfigurado) { setState({ loading: false, destinacoes: [] }); return; }
    try {
      setState({ loading: false, destinacoes: await fetchAllRows('destinacoes_loa', 'id') });
    } catch (err) {
      console.warn('[data] falha ao carregar destinações LOA:', err.message);
      setState({ loading: false, destinacoes: [] });
    }
  }, []);

  useEffect(() => { recarregar(); }, [recarregar]);

  const addDestinacaoLoa = useCallback(async (d) => {
    const { error } = await supabase.from('destinacoes_loa').insert(d);
    if (error) throw new Error(error.message);
    await recarregar();
  }, [recarregar]);

  const updateDestinacaoLoa = useCallback(async (id, patch) => {
    const { error } = await supabase.from('destinacoes_loa').update(patch).eq('id', id);
    if (error) throw new Error(error.message);
    await recarregar();
  }, [recarregar]);

  const removeDestinacaoLoa = useCallback(async (id) => {
    const { error } = await supabase.from('destinacoes_loa').delete().eq('id', id);
    if (error) throw new Error(error.message);
    await recarregar();
  }, [recarregar]);

  return { loading: state.loading, destinacoes: state.destinacoes, addDestinacaoLoa, updateDestinacaoLoa, removeDestinacaoLoa };
}

// Único dado compartilhado entre quartéis: se já existe articulação em andamento com um
// parlamentar — sem dizer qual quartel, nem nenhum outro detalhe (ver
// parlamentares_com_articulacao_ativa() em supabase/schema.sql, uma função "security definer"
// feita só pra isso). Usado pelo "sinalzinho" ao lado do nome na lista de parlamentares.
export function useArticulacoesAtivas() {
  const [ativos, setAtivos] = useState(new Set());

  useEffect(() => {
    if (!supabaseConfigurado) return;
    let cancelled = false;
    supabase.rpc('parlamentares_com_articulacao_ativa').then(({ data, error }) => {
      if (cancelled) return;
      if (error) { console.warn('[data] falha ao carregar articulações ativas:', error.message); return; }
      setAtivos(new Set((data || []).map((r) => r.parlamentar_nome)));
    });
    return () => { cancelled = true; };
  }, []);

  return ativos;
}

// Alguma captação antiga no banco pode ter ficado com uma etapa que já não existe mais (nomes
// de antes da migração em supabase/schema.sql: "Indicado", "Primeiro contato", "Destinado", "Em
// execução", "Entregue"). Normaliza aqui, no único lugar por onde toda linha de captações passa
// (carga inicial, insert e update via realtime), pra não sumir do dashboard nem ficar com uma
// etapa "órfã" caso a migração do banco ainda não tenha rodado nessa linha.
function normalizarStatus(status) {
  if (status === 'Indicado' || status === 'Primeiro contato') return 'Em articulação';
  if (status === 'Destinado') return 'Indicado pelo parlamentar';
  if (status === 'Em execução' || status === 'Entregue') return 'Efetivamente captado';
  if (STATUS_CAPTACAO.includes(status)) return status;
  return 'Em articulação';
}

function rowParaCaptacao(row) {
  return {
    id: row.id,
    criadoEm: row.criado_em,
    codigo: row.codigo || '',
    quartelId: row.quartel_id,
    quartelNome: row.quartel_nome,
    municipio: row.municipio,
    responsavel: row.responsavel,
    stakeholder: row.stakeholder,
    origem: row.origem || 'Parlamentar',
    orgao: row.orgao || '',
    parlamentarNome: row.parlamentar_nome,
    parlamentarKey: row.parlamentar_key || '',
    objeto: row.objeto,
    valorPrevisto: Number(row.valor_previsto) || 0,
    status: normalizarStatus(row.status),
    situacao: row.situacao || '',
    processoSei: row.processo_sei || '',
    contrato: row.contrato || '',
    pncp: row.pncp || '',
    documentoValor: row.documento_valor || '',
    situacaoAtual: row.situacao_atual || '',
    situacaoEm: row.situacao_em || null,
    contingenciado: row.contingenciado || false,
    dataPrimeiroContato: row.data_primeiro_contato || null,
    anoLoa: row.ano_loa || null,
    observacoes: row.observacoes || '',
    anexos: row.anexos || [],
  };
}

// Sobe cada anexo (ainda em base64/dataUrl, gerado pelo FileField) pro Storage e devolve a
// versão final (com "url" pública) — usado tanto no cadastro da captação quanto no lançamento
// de um andamento na linha do tempo, os dois únicos lugares que anexam arquivo.
async function uploadAnexos(lista) {
  const gravados = [];
  for (const anexo of lista || []) {
    if (anexo.url && !anexo.dataUrl) { gravados.push(anexo); continue; } // já veio salvo (edição)
    const blob = await (await fetch(anexo.dataUrl)).blob();
    const caminho = `${crypto.randomUUID()}/${anexo.nome}`;
    const { error: erroUpload } = await supabase.storage.from('anexos').upload(caminho, blob, { contentType: anexo.tipo });
    if (erroUpload) throw new Error(`Falha ao enviar anexo "${anexo.nome}": ${erroUpload.message}`);
    const { data: pub } = supabase.storage.from('anexos').getPublicUrl(caminho);
    gravados.push({ nome: anexo.nome, tipo: anexo.tipo, tamanho: anexo.tamanho || null, url: pub.publicUrl });
  }
  return gravados;
}

// Cadastro de captação: lê e grava direto no Supabase (a "anon key" no navegador só pode o
// que as regras de RLS liberarem — ver supabase/schema.sql). Depois de cadastrar, o próprio
// registro entra na tela na hora (otimista); qualquer outra pessoa com o site aberto recebe o
// mesmo registro via Realtime do Supabase, sem precisar recarregar a página.
export function useCaptacoes() {
  const [state, setState] = useState({ loading: true, erro: null, captacoes: [] });
  const idsConhecidos = useRef(new Set());
  const [tentativa, setTentativa] = useState(0);
  const tentarDeNovo = useCallback(() => setTentativa((t) => t + 1), []);

  useEffect(() => {
    if (!supabaseConfigurado) { setState({ loading: false, erro: null, captacoes: [] }); return; }
    let cancelled = false;
    setState((prev) => ({ ...prev, loading: true, erro: null }));

    fetchAllRows('captacoes', 'criado_em').then((data) => {
      if (cancelled) return;
      const captacoes = data.map(rowParaCaptacao).sort((a, b) => (b.criadoEm || '').localeCompare(a.criadoEm || ''));
      captacoes.forEach((c) => idsConhecidos.current.add(c.id));
      setState({ loading: false, erro: null, captacoes });
    }).catch((err) => {
      if (cancelled) return;
      console.warn('[data] falha ao carregar captacoes:', err.message);
      setState({ loading: false, erro: err.message || 'Falha ao carregar captações.', captacoes: [] });
    });

    const canal = supabase
      .channel('captacoes-realtime')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'captacoes' }, (payload) => {
        const nova = rowParaCaptacao(payload.new);
        if (idsConhecidos.current.has(nova.id)) return; // já veio pelo insert otimista local
        idsConhecidos.current.add(nova.id);
        setState((prev) => ({ ...prev, captacoes: [nova, ...prev.captacoes] }));
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'captacoes' }, (payload) => {
        const atualizada = rowParaCaptacao(payload.new);
        setState((prev) => ({ ...prev, captacoes: prev.captacoes.map((c) => (c.id === atualizada.id ? atualizada : c)) }));
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'captacoes' }, (payload) => {
        setState((prev) => ({ ...prev, captacoes: prev.captacoes.filter((c) => c.id !== payload.old.id) }));
      })
      .subscribe();

    return () => { cancelled = true; supabase.removeChannel(canal); };
  }, [tentativa]);

  const submitCaptacao = useCallback(async (payload) => {
    if (!supabaseConfigurado) throw new Error('Supabase ainda não foi configurado neste site — ver SETUP.md.');

    // 1) Sobe cada anexo pro Storage antes de gravar a linha — assim a linha só existe se os
    // anexos deram certo (nada fica "meio cadastrado").
    const anexosGravados = await uploadAnexos(payload.anexos);

    // 2) Grava a linha do cadastro — a etapa escolhida no formulário é a que vale (nasce "Em
    // articulação" só quando o formulário não manda nada, ex: cadastros mais antigos).
    const { data: inserido, error } = await supabase
      .from('captacoes')
      .insert({
        quartel_id: payload.quartelId || null,
        quartel_nome: payload.quartelNome || '',
        municipio: payload.municipio || '',
        responsavel: payload.responsavel || '',
        stakeholder: payload.stakeholder || '',
        origem: payload.origem || 'Parlamentar',
        orgao: payload.orgao || '',
        parlamentar_nome: payload.parlamentarNome || '',
        parlamentar_key: payload.parlamentarKey || '',
        objeto: payload.objeto,
        valor_previsto: payload.valorPrevisto || 0,
        status: payload.status || 'Em articulação',
        ano_loa: payload.anoLoa || null,
        processo_sei: payload.processoSei || '',
        contrato: payload.contrato || '',
        pncp: payload.pncp || '',
        documento_valor: payload.documentoValor || '',
        contingenciado: !!payload.contingenciado,
        observacoes: payload.observacoes || '',
        anexos: anexosGravados,
      })
      .select()
      .single();

    if (error) throw new Error(error.message);

    const registro = rowParaCaptacao(inserido);
    idsConhecidos.current.add(registro.id);
    setState((prev) => ({ ...prev, captacoes: [registro, ...prev.captacoes] }));
    notificarCaptacao(registro, 'cadastrada'); // não bloqueia o cadastro — falha de e-mail nunca desfaz o que já foi salvo
    return registro;
  }, []);

  // Uma captação cadastrada não fica congelada — a etapa muda com o tempo (ver
  // ETAPAS_CAPTACAO), então precisa dar pra editar qualquer campo depois. `patch` usa as mesmas
  // chaves em camelCase do resto do app.
  const updateCaptacao = useCallback(async (id, patch) => {
    const linha = {};
    if ('anexos' in patch) linha.anexos = await uploadAnexos(patch.anexos);
    if ('quartelId' in patch) linha.quartel_id = patch.quartelId;
    if ('quartelNome' in patch) linha.quartel_nome = patch.quartelNome;
    if ('municipio' in patch) linha.municipio = patch.municipio;
    if ('responsavel' in patch) linha.responsavel = patch.responsavel;
    if ('stakeholder' in patch) linha.stakeholder = patch.stakeholder;
    if ('origem' in patch) linha.origem = patch.origem;
    if ('orgao' in patch) linha.orgao = patch.orgao;
    if ('parlamentarNome' in patch) linha.parlamentar_nome = patch.parlamentarNome;
    if ('parlamentarKey' in patch) linha.parlamentar_key = patch.parlamentarKey;
    if ('objeto' in patch) linha.objeto = patch.objeto;
    if ('valorPrevisto' in patch) linha.valor_previsto = patch.valorPrevisto;
    if ('status' in patch) linha.status = patch.status;
    if ('anoLoa' in patch) linha.ano_loa = patch.anoLoa;
    if ('processoSei' in patch) linha.processo_sei = patch.processoSei;
    if ('contrato' in patch) linha.contrato = patch.contrato;
    if ('pncp' in patch) linha.pncp = patch.pncp;
    if ('documentoValor' in patch) linha.documento_valor = patch.documentoValor;
    // Mudar "Onde está agora" grava a data de hoje sozinho — a não ser que quem chamou já
    // tenha mandado uma data própria pra situacao_em (ex: correção manual) — ver item inicial
    // do complemento sobre situacao_atual/situacao_em.
    if ('situacaoAtual' in patch) {
      linha.situacao_atual = patch.situacaoAtual;
      if (!('situacaoEm' in patch)) linha.situacao_em = chaveDiaSP(new Date().toISOString());
    }
    if ('situacaoEm' in patch) linha.situacao_em = patch.situacaoEm;
    if ('contingenciado' in patch) linha.contingenciado = patch.contingenciado;
    if ('observacoes' in patch) linha.observacoes = patch.observacoes;

    const { data: atualizado, error } = await supabase.from('captacoes').update(linha).eq('id', id).select().single();
    if (error) throw new Error(error.message);

    const registro = rowParaCaptacao(atualizado);
    setState((prev) => ({ ...prev, captacoes: prev.captacoes.map((c) => (c.id === id ? registro : c)) }));
    notificarCaptacao(registro, 'editada');
    return registro;
  }, []);

  const removeCaptacao = useCallback(async (id) => {
    const { data: removido, error } = await supabase.from('captacoes').delete().eq('id', id).select().single();
    if (error) throw new Error(error.message);
    setState((prev) => ({ ...prev, captacoes: prev.captacoes.filter((c) => c.id !== id) }));
    if (removido) notificarCaptacao(rowParaCaptacao(removido), 'excluída');
  }, []);

  return { loading: state.loading, erro: state.erro, captacoes: state.captacoes, submitCaptacao, updateCaptacao, removeCaptacao, tentarDeNovo };
}

// Andamentos (linha do tempo) de cada captação — data, descrição, quem esteve presente e
// anexos (foto/documento). Carrega tudo de uma vez (como quarteis/militares/stakeholders) e
// cada tela filtra pelo captacao_id que precisa — totalmente editável no site. Lançar o
// primeiro andamento é o que tira a captação de "Primeiro contato" (ver CaptacaoTimeline.jsx).
export function useEventos() {
  const [state, setState] = useState({ loading: true, eventos: [] });

  const recarregar = useCallback(async () => {
    if (!supabaseConfigurado) { setState({ loading: false, eventos: [] }); return; }
    try {
      setState({ loading: false, eventos: await fetchAllRows('captacao_eventos', 'data') });
    } catch (err) {
      console.warn('[data] falha ao carregar eventos:', err.message);
      setState({ loading: false, eventos: [] });
    }
  }, []);

  useEffect(() => { recarregar(); }, [recarregar]);

  const addEvento = useCallback(async (e) => {
    const anexos = await uploadAnexos(e.anexos);
    const { error } = await supabase.from('captacao_eventos').insert({ ...e, anexos });
    if (error) throw new Error(error.message);
    await recarregar();
  }, [recarregar]);

  // Editar um andamento já lançado (data/descrição/presentes/tipo/anexos) — não mexe em
  // captacao_id nem em chave_importacao.
  const updateEvento = useCallback(async (id, patch) => {
    const linha = { ...patch };
    if (linha.anexos) linha.anexos = await uploadAnexos(linha.anexos);
    const { error } = await supabase.from('captacao_eventos').update(linha).eq('id', id);
    if (error) throw new Error(error.message);
    await recarregar();
  }, [recarregar]);

  const removeEvento = useCallback(async (id) => {
    const { error } = await supabase.from('captacao_eventos').delete().eq('id', id);
    if (error) throw new Error(error.message);
    await recarregar();
  }, [recarregar]);

  return { loading: state.loading, eventos: state.eventos, addEvento, updateEvento, removeEvento };
}

// Tipos possíveis de andamento (linha do tempo) — texto livre continua indo em "etapa" no
// banco, só a lista de opções no formulário é fixa (ver CaptacaoTimeline.jsx). Os 5 últimos
// são novos (ver item 3 do complemento) — documentos da captação, por isso ficam de fora da
// Agenda (item 4) e da contagem de articulações (item 7).
export const TIPOS_ANDAMENTO = [
  'Contato com a ASPAR',
  'Articulação do comandante',
  'Tratativa com o gabinete',
  'Ofício entregue',
  'Resposta do parlamentar',
  'Pendente de confirmação',
  'Indicação do parlamentar',
  'Pedido oficial do CBMGO',
  'Empenho federal',
  'Andamento da compra',
  'Andamento da obra',
  'Solenidade',
];

// Dado antigo guarda o tipo com um número na frente ("1. Contato com a ASPAR") — ignora esse
// número pra comparar o tipo de verdade (ver item 7 do complemento).
export function normalizarTipoAndamento(etapa) {
  return normalizarBusca((etapa || '').replace(/^\s*\d+[.)]\s*/, ''));
}

// O que conta como articulação/reunião pra gamificação do quartel (ver item 7 do complemento
// anterior): uma lista positiva, não uma de exclusão — dado antigo vem com número na frente
// ("1. Contato com a ASPAR"), por isso comparar o texto exato nunca bastava. Usado SÓ pra
// contar articulação do quartel (ranking.js) — a Agenda tem a própria regra, separada, em
// apareceNaAgenda (ver correção: "a Agenda estava usando a mesma regra da contagem de
// articulações, e por isso alguns andamentos sumiram dela").
const TIPOS_ARTICULACAO_EXATOS = ['Tratativa com o gabinete', 'Tratativa com o parlamentar', 'Resposta do parlamentar'].map(normalizarBusca);
const PREFIXO_ARTICULACAO_COMANDANTE = normalizarBusca('Articulação do comandante');
const TRECHO_OFICIO_ENTREGUE = normalizarBusca('Ofício entregue');
export function ehAndamentoDeContato(etapaBruta) {
  const t = normalizarTipoAndamento(etapaBruta);
  if (!t) return false;
  if (TIPOS_ARTICULACAO_EXATOS.includes(t)) return true;
  if (t.startsWith(PREFIXO_ARTICULACAO_COMANDANTE)) return true;
  if (t.includes(TRECHO_OFICIO_ENTREGUE)) return true;
  return false;
}

// O que ENTRA na Agenda: todo andamento, menos os 5 tipos de documento novos e as mudanças de
// etapa (que o botão "Mudar etapa" tagueia com o nome da etapa alvo — ver MudarEtapaBotao).
// Lista de exclusão, não de inclusão (ao contrário de ehAndamentoDeContato) — ignora o número
// na frente do tipo e os acentos/maiúsculas, igual ao resto do app. Andamento sem tipo nenhum
// (texto livre, sem selecionar um tipo no formulário) sempre entra.
const TIPOS_FORA_DA_AGENDA = [
  'Indicação do parlamentar',
  'Pedido oficial do CBMGO',
  'Empenho federal',
  'Andamento da compra',
  'Andamento da obra',
  'Em articulação',
  'Confirmado verbalmente',
  'Indicado pelo parlamentar',
  'Efetivamente captado',
  'Arquivado',
].map(normalizarBusca);
export function apareceNaAgenda(etapaBruta) {
  const t = normalizarTipoAndamento(etapaBruta);
  if (!t) return true;
  return !TIPOS_FORA_DA_AGENDA.includes(t);
}

// Data no formato dd/mm/aaaa a partir de uma chave "YYYY-MM-DD" (sem depender de fuso —
// ver item 1 do complemento, usado em "Conferido em"/"Entregue em"/datas da linha do tempo).
export function fmtDataBR(dataChave) {
  if (!dataChave) return '';
  return new Date(`${dataChave}T00:00:00`).toLocaleDateString('pt-BR');
}

// Primeiro andamento de um tipo (ignorando o número na frente) — usado no "Quando" do resumo
// da destinação (ver item 1 do complemento: 1º de "Indicação do parlamentar", senão 1º de
// "Empenho federal").
export function primeiroAndamentoDoTipo(eventosDaCaptacao, tipoAlvo) {
  const alvo = normalizarBusca(tipoAlvo);
  const candidatos = eventosDaCaptacao
    .filter((e) => normalizarTipoAndamento(e.etapa) === alvo)
    .sort((a, b) => (a.data || '').localeCompare(b.data || ''));
  return candidatos[0] || null;
}

// Mesma ideia, mas por trecho do tipo, não o tipo inteiro — "Ofício entregue" (qualquer
// variação) usa esta (ver item 2 da correção do Resumo: "Pedido em").
export function primeiroAndamentoComTrecho(eventosDaCaptacao, trecho) {
  const alvo = normalizarBusca(trecho);
  const candidatos = eventosDaCaptacao
    .filter((e) => normalizarTipoAndamento(e.etapa).includes(alvo))
    .sort((a, b) => (a.data || '').localeCompare(b.data || ''));
  return candidatos[0] || null;
}

// Primeiro andamento de qualquer tipo (ou sem tipo nenhum) — último recurso do "Pedido em"
// quando não há nem "Pedido oficial do CBMGO" nem "Ofício entregue" registrado.
export function primeiroAndamento(eventosDaCaptacao) {
  if (!eventosDaCaptacao.length) return null;
  return eventosDaCaptacao.slice().sort((a, b) => (a.data || '').localeCompare(b.data || ''))[0];
}

// "Onde está agora" do resumo (ver item 1 do complemento): situacao_atual gravado manualmente;
// senão a entrega já realizada; senão o último andamento. Nunca mexe no banco, só escolhe o
// que mostrar.
export function ondeEstaAgora(c, eventosDaCaptacao, entregasLigadas) {
  if (c.situacaoAtual) return { texto: c.situacaoAtual, dataLabel: c.situacaoEm ? `Conferido em ${fmtDataBR(c.situacaoEm)}` : null };
  const entregue = (entregasLigadas || []).find((e) => e.situacao === 'Realizada' && e.data_cerimonia);
  if (entregue) return { texto: null, dataLabel: `Entregue em ${fmtDataBR(entregue.data_cerimonia)}` };
  if (eventosDaCaptacao.length) {
    const ultimo = eventosDaCaptacao.reduce((max, e) => ((e.data || '') > (max.data || '') ? e : max), eventosDaCaptacao[0]);
    return { texto: ultimo.descricao || normalizarTipoAndamento(ultimo.etapa) || '', dataLabel: `Último andamento em ${fmtDataBR(ultimo.data)}` };
  }
  return null;
}

// Separa o(s) nome(s) escritos à mão no campo "stakeholder" da ficha — às vezes é mais de um
// (ver item 1 da correção do Resumo). Corta por vírgula, barra, ponto e vírgula ou a palavra
// "e" isolada (nunca dentro de uma palavra, por isso exige espaço dos dois lados).
function nomesDoStakeholderTexto(texto) {
  return String(texto || '')
    .split(/\s*(?:,|\/|;|\s+e\s+)\s*/i)
    .map((n) => n.trim())
    .filter(Boolean);
}

function ehCelularBasico(v) {
  return (v || '').replace(/\D/g, '').length === 11;
}

// Todo assessor cadastrado é do gabinete, em Brasília — a exceção é quando o CARGO cita
// "Goiânia" ou "Goiás" como lugar de trabalho (entre parênteses, ex: "Assessora de Agenda
// (Goiânia)", "Assessora (Goiás)"). Nunca confundir com "Assessora da Dep. Fulana, de Goiás"
// (aí "de Goiás" é sobre a deputada, não sobre o escritório) — por isso só conta quando vem
// entre parênteses (ver REGRA da correção).
export function ehAssessorDeGoiania(cargo) {
  const m = (cargo || '').match(/\(([^)]*)\)/);
  if (!m) return false;
  const dentro = normalizarBusca(m[1]);
  return dentro.includes('goiania') || dentro.includes('goias');
}

// Prioridade do assessor pro "Quem procurar"/"No gabinete" (ver correção): chefe de gabinete
// primeiro, depois quem cuida de orçamento, depois os outros (sempre dentro do mesmo grupo —
// gabinete ou Goiânia).
function prioridadeAssessor(a) {
  const cargo = normalizarBusca(a.cargo || '');
  if (cargo.includes('chefe') && cargo.includes('gabinete')) return 0;
  if (cargo.includes('orcamento')) return 1;
  return 2;
}

function melhorAssessorPorCargo(lista) {
  if (!lista.length) return null;
  return lista.slice().sort((a, b) => {
    const porCargo = prioridadeAssessor(a) - prioridadeAssessor(b);
    if (porCargo !== 0) return porCargo;
    return (ehCelularBasico(b.telefone) ? 1 : 0) - (ehCelularBasico(a.telefone) ? 1 : 0);
  })[0];
}

// Palavras do nome que valem pra comparação parcial — tira "de/da/do/das/dos/e", que não
// ajudam a reconhecer ninguém (ver correção, item 1a: "Raquel Amaral" é "Maria Raquel Costa
// do Amaral").
const PARTICULAS_NOME = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);
function palavrasDoNome(nome) {
  return normalizarBusca(nome).split(/\s+/).filter((p) => p && !PARTICULAS_NOME.has(p));
}

// Sem acento, nome parcial: considera citado quando pelo menos 2 palavras do nome completo
// aparecem em "Presentes" (ou a única palavra, se o nome só tiver uma) — evita confundir só
// por um sobrenome ou primeiro nome em comum.
function citadoEmPresentes(presentes, nomeCompleto) {
  const palavrasPresentes = new Set(normalizarBusca(presentes || '').split(/\W+/).filter(Boolean));
  const palavrasNome = palavrasDoNome(nomeCompleto);
  if (!palavrasNome.length) return false;
  const achadas = palavrasNome.filter((p) => palavrasPresentes.has(p));
  return achadas.length >= Math.min(2, palavrasNome.length);
}

// a) quem do grupo foi citado em "Presentes" do andamento mais recente da destinação que
// cita algum assessor desse grupo (ver correção, item 1a).
function assessorCitadoNoAndamentoMaisRecente(grupo, eventosDaCaptacao) {
  const eventosComPresentes = (eventosDaCaptacao || [])
    .filter((e) => e.presentes)
    .slice()
    .sort((a, b) => (b.data || '').localeCompare(a.data || ''));
  for (const evento of eventosComPresentes) {
    const achado = grupo.find((a) => citadoEmPresentes(evento.presentes, a.nome));
    if (achado) return achado;
  }
  return null;
}

// Melhor contato de um grupo (gabinete ou Goiânia) de assessores: a) citado em "Presentes";
// senão b/c/d) por cargo (chefe de gabinete > orçamento > outros, celular primeiro).
function melhorContatoDoGrupo(grupo, eventosDaCaptacao) {
  if (!grupo.length) return null;
  return assessorCitadoNoAndamentoMaisRecente(grupo, eventosDaCaptacao) || melhorAssessorPorCargo(grupo);
}

// "No gabinete"/"Em Goiânia" (ver correção, itens 1 e 2): o melhor contato do gabinete; só
// quando não há ninguém do gabinete é que olha o escritório de Goiânia, com outro rótulo.
export function contatoDoGabineteOuGoiania(parlamentarKey, eventosDaCaptacao, assessores) {
  if (!parlamentarKey) return null;
  const doParlamentar = (assessores || []).filter((a) => a.parlamentar_key === parlamentarKey);
  const gabinete = doParlamentar.filter((a) => !ehAssessorDeGoiania(a.cargo));
  const doGabinete = melhorContatoDoGrupo(gabinete, eventosDaCaptacao);
  if (doGabinete) return { contato: doGabinete, rotulo: 'No gabinete' };
  const goiania = doParlamentar.filter((a) => ehAssessorDeGoiania(a.cargo));
  const deGoiania = melhorContatoDoGrupo(goiania, eventosDaCaptacao);
  if (deGoiania) return { contato: deGoiania, rotulo: 'Em Goiânia' };
  return null;
}

// Segunda linha "No gabinete"/"Em Goiânia" — só quando esse contato ainda não apareceu entre
// os contatos principais (nunca repete o mesmo nome duas vezes, ver correção item 4).
function linhaDoGabinete(principais, parlamentarKey, eventosDaCaptacao, assessores) {
  const resultado = contatoDoGabineteOuGoiania(parlamentarKey, eventosDaCaptacao, assessores);
  if (!resultado) return null;
  const jaMostrado = principais.some((p) => normalizarBusca(p.nome) === normalizarBusca(resultado.contato.nome));
  if (jaMostrado) return null;
  return { nome: resultado.contato.nome, cargo: resultado.contato.cargo, telefone: resultado.contato.telefone, rotulo: resultado.rotulo };
}

function temAlgumAssessor(assessores, parlamentarKey) {
  return !!parlamentarKey && (assessores || []).some((a) => a.parlamentar_key === parlamentarKey);
}

// "Quem procurar" do resumo (ver correção): a) o(s) nome(s) escrito(s) na própria ficha
// (campo "stakeholder"), achado(s) no cadastro sem diferenciar acento nem maiúscula — mesmo
// sem achar no cadastro, mostra o nome (só sem telefone); b) senão, o stakeholder do mesmo
// quartel e do mesmo parlamentar, só quando a destinação tem quartel; c) senão, o melhor
// contato do gabinete (ou de Goiânia) do parlamentar — mesma regra da linha "No gabinete", por
// isso aqui ela nunca repete embaixo. Retorna { principais: [...], gabinete, linkAssessores }
// ou null.
export function quemProcurarDestinacao(c, stakeholders, assessores, eventosDaCaptacao) {
  const linkAssessores = temAlgumAssessor(assessores, c.parlamentarKey);

  const nomesFicha = nomesDoStakeholderTexto(c.stakeholder);
  if (nomesFicha.length) {
    const principais = nomesFicha.map((nome) => {
      const achado = (stakeholders || []).find((s) => normalizarBusca(s.nome) === normalizarBusca(nome));
      return achado
        ? { origem: 'stakeholder', nome: achado.nome, cargo: achado.cargo, telefone: achado.telefone }
        : { origem: 'ficha', nome, cargo: '', telefone: '' };
    });
    return { principais, gabinete: linhaDoGabinete(principais, c.parlamentarKey, eventosDaCaptacao, assessores), linkAssessores };
  }

  if (c.quartelId) {
    const porDestino = (stakeholders || []).find((s) => s.quartel_id === c.quartelId && (c.parlamentarKey ? (s.parlamentares_keys || []).includes(c.parlamentarKey) : true));
    if (porDestino) {
      const principais = [{ origem: 'stakeholder', nome: porDestino.nome, cargo: porDestino.cargo, telefone: porDestino.telefone }];
      return { principais, gabinete: linhaDoGabinete(principais, c.parlamentarKey, eventosDaCaptacao, assessores), linkAssessores };
    }
  }

  if (c.parlamentarKey) {
    const resultado = contatoDoGabineteOuGoiania(c.parlamentarKey, eventosDaCaptacao, assessores);
    if (resultado) {
      const { nome, cargo, telefone } = resultado.contato;
      return { principais: [{ origem: 'assessor', nome, cargo, telefone }], gabinete: null, linkAssessores };
    }
  }

  return null;
}

// Lista de quem já pediu acesso (aprovado ou não) — usada na aba Acesso restrito → Acessos pra
// aprovar/revogar. RLS só deixa quem já é aprovado editar (ver supabase/schema.sql); ler a
// lista é liberado pra qualquer pessoa logada, mesmo sem aprovação ainda.
export function useUsuariosAprovados() {
  const [state, setState] = useState({ loading: true, usuarios: [] });

  const recarregar = useCallback(async () => {
    if (!supabaseConfigurado) { setState({ loading: false, usuarios: [] }); return; }
    try {
      setState({ loading: false, usuarios: await fetchAllRows('usuarios_aprovados', 'criado_em') });
    } catch (err) {
      console.warn('[data] falha ao carregar usuarios_aprovados:', err.message);
      setState({ loading: false, usuarios: [] });
    }
  }, []);

  useEffect(() => { recarregar(); }, [recarregar]);

  // "recusado" distingue quem ainda não foi decidido (aprovado=false, recusado=false — fila
  // "Aguardando aprovação") de quem já foi recusado ou revogado (aprovado=false, recusado=true —
  // ver item 1 do complemento). Aprovar sempre zera recusado; recusar/revogar sempre o liga.
  const definirAprovacao = useCallback(async (userId, aprovado) => {
    const { error } = await supabase.from('usuarios_aprovados').update({ aprovado, recusado: !aprovado }).eq('user_id', userId);
    if (error) throw new Error(error.message);
    await recarregar();
  }, [recarregar]);

  return { loading: state.loading, usuarios: state.usuarios, definirAprovacao };
}

// Pedidos de redefinição de senha: quem esqueceu a senha já digita a senha nova aqui (funciona
// sem estar logado — a senha vira um hash guardado só até a aprovação, nunca texto puro), e um
// administrador aprovado é quem autoriza — na hora, sem nenhum e-mail — clicando em "Autorizar"
// na aba Acesso restrito → Acessos. Ver as funções pedir_redefinicao_senha/
// autorizar_redefinicao_senha em supabase/schema.sql.
export function useSolicitacoesSenha() {
  const [state, setState] = useState({ loading: true, solicitacoes: [] });

  const recarregar = useCallback(async () => {
    if (!supabaseConfigurado) { setState({ loading: false, solicitacoes: [] }); return; }
    try {
      const linhas = await fetchAllRows('solicitacoes_senha', 'criado_em');
      setState({ loading: false, solicitacoes: linhas.slice().reverse() });
    } catch (err) {
      console.warn('[data] falha ao carregar solicitacoes_senha:', err.message);
      setState({ loading: false, solicitacoes: [] });
    }
  }, []);

  useEffect(() => { recarregar(); }, [recarregar]);

  const pedirRedefinicaoSenha = useCallback(async (emailBruto, senha) => {
    const email = emailBruto.trim().toLowerCase();
    const { error } = await supabase.rpc('pedir_redefinicao_senha', { p_email: email, p_senha: senha });
    if (error) throw new Error(error.message);
    notificarPedidoSenha(email);
  }, []);

  // Retorna true se já existia conta pra esse e-mail (senha trocada na hora) ou false se
  // ninguém com esse e-mail tem conta ainda (a pessoa precisa usar "Criar conta" primeiro).
  const atenderSolicitacao = useCallback(async (id) => {
    const { data, error } = await supabase.rpc('autorizar_redefinicao_senha', { p_id: id });
    if (error) throw new Error(error.message);
    await recarregar();
    return data;
  }, [recarregar]);

  return { loading: state.loading, solicitacoes: state.solicitacoes, pedirRedefinicaoSenha, atenderSolicitacao };
}

// Sugere um id curto (sem espaço/acento) a partir do nome do quartel, pra facilitar o
// cadastro pela aba Acesso restrito — a pessoa pode editar antes de salvar.
export function slugify(texto) {
  return (texto || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export const UFS = ['GO'];

// A partir daqui, tudo que separa o painel em "Captação Federal" (Câmara + Senado) e
// "Captação Estadual" (ALEGO) — um parlamentar já diz sua esfera pela "casa"; uma captação ou
// stakeholder não tem esfera própria, ela vem de qual(is) parlamentar(es) estão vinculados.
export const ESFERAS = ['federal', 'estadual'];

export function esferaDoCasa(casa) {
  return casa === 'alego' ? 'estadual' : 'federal';
}

export function filtrarParlamentaresPorEsfera(parlamentares, esfera) {
  return parlamentares.filter((p) => esferaDoCasa(p.casa) === esfera);
}

// Todas as fichas com esse nome (normalmente só uma — mas alguém pode ter duas, ex: Gustavo
// Gayer como deputado E como senador) — pra sempre gravar pelo "casa:id" certo, nunca só pelo
// nome (ver CaptacaoForm.jsx e Entregas.jsx).
export function fichasComEsseNome(parlamentares, nome) {
  return parlamentares.filter((p) => p.nome === nome);
}

// Entre fichas do mesmo nome, escolhe a certa pro ano da LOA informado: até 2027 (mandato
// atual), prioriza quem NÃO é "Senador" (o cargo de hoje); a partir de 2028 (próxima
// legislatura), prioriza "Senador". Sem ano informado, ou só uma ficha, não precisa escolher.
export function resolverFichaPorAno(fichas, anoLoa) {
  if (fichas.length <= 1) return fichas[0] || null;
  const ano = Number(anoLoa) || 0;
  const querSenador = ano >= 2028;
  const achada = fichas.find((p) => (p.cargo === 'Senador') === querSenador);
  return achada || fichas[0];
}

// Uma captação não guarda a esfera — ela é descoberta pela casa do parlamentar vinculado
// (casado pela chave "casa:id", com o nome como reserva pra cadastro antigo sem chave). Uma
// captação "Ministerial" não tem parlamentar nenhum — pertence sempre à esfera federal (ver
// item 7 do pedido). Captação cujo parlamentar não bate com nenhum atual (cadastro antigo,
// nome digitado errado) não aparece em nenhuma das duas esferas.
const CASAS_VALIDAS = ['camara', 'senado', 'alego'];

export function filtrarCaptacoesPorEsfera(captacoes, parlamentares, esfera) {
  const casaPorKey = new Map(parlamentares.map((p) => [`${p.casa}:${p.id}`, p.casa]));
  const casaPorNome = new Map(parlamentares.map((p) => [p.nome, p.casa]));
  return captacoes.filter((c) => {
    if (c.origem === 'Ministerial') return esfera === 'federal';
    let casa = (c.parlamentarKey && casaPorKey.get(c.parlamentarKey)) || casaPorNome.get(c.parlamentarNome);
    // Ex-deputado/ex-senador (não faz mais parte da bancada atual, por isso não tem ficha) —
    // a chave ainda diz de qual casa ele era, mesmo sem ninguém pra casar pelo nome.
    if (!casa && c.parlamentarKey) {
      const prefixo = c.parlamentarKey.split(':')[0];
      if (CASAS_VALIDAS.includes(prefixo)) casa = prefixo;
    }
    // Captação "Parlamentar" sem parlamentar_key nenhuma e cujo nome não bate com ninguém da
    // bancada atual (ex-deputado/ex-senador cadastrado só com o nome, sem chave) — entra na
    // esfera federal (ver correção do pedido).
    if (!casa && !c.parlamentarKey && c.origem === 'Parlamentar') casa = 'camara';
    return casa && esferaDoCasa(casa) === esfera;
  });
}

// Link pra ficha de um parlamentar a partir de uma captação — só quando a ficha existe de
// verdade na bancada atual (ex-deputado/ex-senador não tem ficha — aparece como texto puro,
// nunca como link quebrado). Ver item 4 do pedido.
export function linkParlamentarDaCaptacao(esfera, parlamentares, c) {
  if (!c.parlamentarKey) return null;
  const [casa, id] = c.parlamentarKey.split(':');
  if (!casa || !id) return null;
  const existe = parlamentares.some((p) => p.casa === casa && String(p.id) === id);
  return existe ? `/${esfera}/parlamentares/${casa}/${id}?destinacao=cap-${c.id}` : null;
}

// Link "Ver todos os assessores" (ver correção do Resumo, item 1) — mesma ficha de cima, mas
// rolando até a seção de assessores (id="assessores" em ParlamentarPerfil.jsx) em vez da
// destinação.
export function linkAssessoresDoParlamentar(esfera, parlamentares, parlamentarKey) {
  if (!parlamentarKey) return null;
  const [casa, id] = parlamentarKey.split(':');
  if (!casa || !id) return null;
  const existe = parlamentares.some((p) => p.casa === casa && String(p.id) === id);
  return existe ? `/${esfera}/parlamentares/${casa}/${id}?destinacao=assessores` : null;
}

// Monta "Quartel — Cidade" (ou só o que existir) sem nunca deixar um "·"/"—" solto quando
// falta uma das partes — usado em qualquer lugar que mostre local de uma captação sem quartel
// (ex-deputado, ministerial) ou de uma entrega.
export function juntarPartes(partes, separador = ' · ') {
  return partes.filter(Boolean).join(separador);
}

// Anos pra filtrar/escolher em qualquer tela (Dashboard, Destinações, cadastro de captação,
// Entregas, Adicionar andamento): sempre o ano atual + os 2 seguintes (pra já dar pra escolher
// um ano futuro mesmo sem nenhuma captação lançada nele ainda), mais qualquer ano que já tenha
// captação cadastrada (inclusive anos anteriores) — nunca precisa mexer em código pra um ano
// novo aparecer.
export function anosLoaDisponiveis(captacoes) {
  const anoAtual = new Date().getFullYear();
  const anos = new Set([anoAtual, anoAtual + 1, anoAtual + 2]);
  captacoes.forEach((c) => { if (c.anoLoa) anos.add(Number(c.anoLoa)); });
  return [...anos].sort((a, b) => a - b);
}

// Um stakeholder pode estar vinculado a parlamentares de mais de uma esfera ao mesmo tempo
// (ex: articula com um deputado federal e um estadual) — nesse caso aparece nas duas.
export function filtrarStakeholdersPorEsfera(stakeholders, parlamentares, esfera) {
  const casaPorKey = new Map(parlamentares.map((p) => [`${p.casa}:${p.id}`, p.casa]));
  return stakeholders.filter((s) =>
    (s.parlamentares_keys || []).some((key) => {
      const casa = casaPorKey.get(key);
      return casa && esferaDoCasa(casa) === esfera;
    })
  );
}

export function initials(name) {
  if (!name) return '';
  return name
    .split(' ')
    .filter((w) => w.length > 2)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
}

// Etapa da captação — fonte única, usada na linha do tempo, na ficha do parlamentar, nos
// filtros, no dashboard e nos relatórios, sempre com o mesmo nome e a mesma cor. Só muda
// manualmente (ver "Mudar etapa" em CaptacaoTimeline.jsx) — nenhuma importação, ofício ou texto
// de andamento muda isso sozinho. "Entregue" não é etapa: a entrega do bem é um registro à
// parte (aba Entregas), porque uma captação pode gerar mais de uma entrega (ou nenhuma, se o
// bem já existia de antes).
// Cor única por etapa em todo o site (badge, régua, cartão de valor do Dashboard) — nunca
// vermelho (reservado pro botão principal e alerta, ver item 23 do pedido).
export const ETAPAS_CAPTACAO = [
  { valor: 'Em articulação', cor: 'slate' },
  { valor: 'Confirmado verbalmente', cor: 'orange' },
  { valor: 'Indicado pelo parlamentar', cor: 'purple' },
  { valor: 'Efetivamente captado', cor: 'emerald' },
];
export const ETAPA_ARQUIVADO = 'Arquivado';

// Nome da cor (pra usar em StatCard/badge/régua) de uma etapa — "slate" pro Arquivado também,
// já que ele é neutro, fora do funil.
export function corEtapaCaptacao(status) {
  return ETAPAS_CAPTACAO.find((e) => e.valor === status)?.cor || 'slate';
}

export const STATUS_CAPTACAO = [...ETAPAS_CAPTACAO.map((e) => e.valor), ETAPA_ARQUIVADO];

// As 4 etapas da régua são o funil "em andamento"; só "Arquivado" é desfecho (fora da régua).
export const STATUS_EM_ANDAMENTO = ETAPAS_CAPTACAO.map((e) => e.valor);
export const STATUS_TERMINAL = [ETAPA_ARQUIVADO];

// Totais por etapa — direto das captações (única fonte, ver item 1 do pedido), reaproveitado
// no Dashboard e na página de Destinações pra nunca ter uma conta diferente num lugar e no
// outro. "Indicado pelo parlamentar" aqui já soma quem chegou a "Efetivamente captado" também.
// Itens arquivados não entram em nenhuma etapa, só no total de arquivados à parte.
// "contingenciado" é a soma de quem está marcado assim, não importa a etapa.
export function totaisPorEtapaCaptacoes(captacoes) {
  const porEtapa = Object.fromEntries(ETAPAS_CAPTACAO.map((e) => [e.valor, 0]));
  let solicitado = 0;
  let contingenciado = 0;
  let arquivadoValor = 0;
  let arquivadoQtd = 0;
  captacoes.forEach((c) => {
    const valor = c.valorPrevisto || 0;
    if (c.status === ETAPA_ARQUIVADO) { arquivadoValor += valor; arquivadoQtd += 1; return; }
    solicitado += valor;
    if (porEtapa[c.status] !== undefined) porEtapa[c.status] += valor;
    if (c.contingenciado) contingenciado += valor;
  });
  const indicado = porEtapa['Indicado pelo parlamentar'] + porEtapa['Efetivamente captado'];
  return { solicitado, emArticulacao: porEtapa['Em articulação'], confirmadoVerbal: porEtapa['Confirmado verbalmente'], indicado, captado: porEtapa['Efetivamente captado'], contingenciado, arquivadoValor, arquivadoQtd };
}
