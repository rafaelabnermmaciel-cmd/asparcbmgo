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

export function useParlamentaresGO() {
  const [state, setState] = useState({ loading: true, parlamentares: [] });
  useEffect(() => {
    let cancelled = false;
    fetchJson(`${import.meta.env.BASE_URL}data/parlamentares-go.json`, []).then((parlamentares) => {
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
  const [state, setState] = useState({ loading: true, quarteis: [] });

  const recarregar = useCallback(async () => {
    if (!supabaseConfigurado) { setState({ loading: false, quarteis: [] }); return; }
    try {
      setState({ loading: false, quarteis: await fetchAllRows('quarteis', 'nome') });
    } catch (err) {
      console.warn('[data] falha ao carregar quarteis:', err.message);
      setState({ loading: false, quarteis: [] });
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

  return { loading: state.loading, quarteis: state.quarteis, addQuartel, updateQuartel, removeQuartel };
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
export const SITUACOES_ENTREGA = ['Pronta', 'No quartel de destino', 'Entregue em cerimônia'];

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

// Destinações de emenda (LOA) por parlamentar — acompanhamento macro de UR/ABTF/ABTS/obras
// pleiteadas ou já destinadas pra cada ano orçamentário (2026, 2027...), importado das planilhas
// da assessoria. Só a assessoria parlamentar vê (RLS, ver supabase/schema.sql).
// Junta captações com ano da LOA (ex: C01..C31, com etapa em "status") e destinações LOA
// "soltas" (sem captação própria, ex: a carga de 2026) num só formato — usado pelo Dashboard e
// por DestinacoesLoa.jsx, pra nunca ter um recurso contado (ou faltando) em dois lugares.
// "estagio" vazio quer dizer "a classificar" (ver A6/Dashboard.jsx). "linkId" é o alvo estável
// pra rolar a tela até o cartão certo na ficha do parlamentar (ver ParlamentarPerfil.jsx).
export function unificarDestinacoes(captacoes, destinacoesLoa) {
  const deCaptacoes = captacoes
    .filter((c) => c.anoLoa)
    .map((c) => ({
      tipo: 'captacao',
      id: c.id,
      linkId: `cap-${c.id}`,
      parlamentarKey: c.parlamentarKey,
      objeto: c.objeto,
      municipio: c.municipio,
      valor: c.valorPrevisto,
      anoLoa: c.anoLoa,
      estagio: c.status === ETAPA_ARQUIVADO ? '' : c.status,
      arquivado: c.status === ETAPA_ARQUIVADO,
      observacoes: c.situacao || '',
      contingenciado: false,
    }));
  const deLoa = destinacoesLoa
    .filter((d) => !d.captacao_id)
    .map((d) => ({
      tipo: 'loa',
      id: d.id,
      linkId: `loa-${d.id}`,
      parlamentarKey: d.parlamentar_key,
      objeto: d.objeto,
      municipio: d.municipio,
      valor: d.valor,
      anoLoa: d.ano_loa,
      estagio: d.estagio === ETAPA_ARQUIVADO ? '' : d.estagio,
      arquivado: d.estagio === ETAPA_ARQUIVADO,
      observacoes: d.observacoes || '',
      contingenciado: d.contingenciado || false,
    }));
  return [...deCaptacoes, ...deLoa];
}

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
    parlamentarNome: row.parlamentar_nome,
    parlamentarKey: row.parlamentar_key || '',
    objeto: row.objeto,
    valorPrevisto: Number(row.valor_previsto) || 0,
    status: normalizarStatus(row.status),
    situacao: row.situacao || '',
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
  const [state, setState] = useState({ loading: true, captacoes: [] });
  const idsConhecidos = useRef(new Set());

  useEffect(() => {
    if (!supabaseConfigurado) { setState({ loading: false, captacoes: [] }); return; }
    let cancelled = false;

    fetchAllRows('captacoes', 'criado_em').then((data) => {
      if (cancelled) return;
      const captacoes = data.map(rowParaCaptacao).sort((a, b) => (b.criadoEm || '').localeCompare(a.criadoEm || ''));
      captacoes.forEach((c) => idsConhecidos.current.add(c.id));
      setState({ loading: false, captacoes });
    }).catch((err) => {
      if (cancelled) return;
      console.warn('[data] falha ao carregar captacoes:', err.message);
      setState({ loading: false, captacoes: [] });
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
  }, []);

  const submitCaptacao = useCallback(async (payload) => {
    if (!supabaseConfigurado) throw new Error('Supabase ainda não foi configurado neste site — ver SETUP.md.');

    // 1) Sobe cada anexo pro Storage antes de gravar a linha — assim a linha só existe se os
    // anexos deram certo (nada fica "meio cadastrado").
    const anexosGravados = await uploadAnexos(payload.anexos);

    // 2) Grava a linha do cadastro — toda captação nasce "Em articulação" (sem etapa pra
    // escolher no formulário; a etapa só muda depois, em "Mudar etapa" na linha do tempo).
    const { data: inserido, error } = await supabase
      .from('captacoes')
      .insert({
        quartel_id: payload.quartelId,
        quartel_nome: payload.quartelNome,
        municipio: payload.municipio || '',
        responsavel: payload.responsavel,
        stakeholder: payload.stakeholder || '',
        parlamentar_nome: payload.parlamentarNome,
        parlamentar_key: payload.parlamentarKey || '',
        objeto: payload.objeto,
        valor_previsto: payload.valorPrevisto || 0,
        status: 'Em articulação',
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
    if ('quartelId' in patch) linha.quartel_id = patch.quartelId;
    if ('quartelNome' in patch) linha.quartel_nome = patch.quartelNome;
    if ('municipio' in patch) linha.municipio = patch.municipio;
    if ('responsavel' in patch) linha.responsavel = patch.responsavel;
    if ('stakeholder' in patch) linha.stakeholder = patch.stakeholder;
    if ('parlamentarNome' in patch) linha.parlamentar_nome = patch.parlamentarNome;
    if ('parlamentarKey' in patch) linha.parlamentar_key = patch.parlamentarKey;
    if ('objeto' in patch) linha.objeto = patch.objeto;
    if ('valorPrevisto' in patch) linha.valor_previsto = patch.valorPrevisto;
    if ('status' in patch) linha.status = patch.status;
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

  return { loading: state.loading, captacoes: state.captacoes, submitCaptacao, updateCaptacao, removeCaptacao };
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

  const removeEvento = useCallback(async (id) => {
    const { error } = await supabase.from('captacao_eventos').delete().eq('id', id);
    if (error) throw new Error(error.message);
    await recarregar();
  }, [recarregar]);

  return { loading: state.loading, eventos: state.eventos, addEvento, removeEvento };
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

  const definirAprovacao = useCallback(async (userId, aprovado) => {
    const { error } = await supabase.from('usuarios_aprovados').update({ aprovado }).eq('user_id', userId);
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
// (casado por nome, mesmo padrão usado no resto do app). Captação cujo nome não bate com
// nenhum parlamentar atual (cadastro antigo, nome digitado errado) não aparece em nenhuma das
// duas esferas — mesmo critério já usado em ParlamentarPerfil.jsx.
export function filtrarCaptacoesPorEsfera(captacoes, parlamentares, esfera) {
  const casaPorNome = new Map(parlamentares.map((p) => [p.nome, p.casa]));
  return captacoes.filter((c) => {
    const casa = casaPorNome.get(c.parlamentarNome);
    return casa && esferaDoCasa(casa) === esfera;
  });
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
export const ETAPAS_CAPTACAO = [
  { valor: 'Em articulação', cor: 'slate' },
  { valor: 'Confirmado verbalmente', cor: 'amber' },
  { valor: 'Indicado pelo parlamentar', cor: 'indigo' },
  { valor: 'Efetivamente captado', cor: 'emerald' },
];
export const ETAPA_ARQUIVADO = 'Arquivado';

export const STATUS_CAPTACAO = [...ETAPAS_CAPTACAO.map((e) => e.valor), ETAPA_ARQUIVADO];

// As 4 etapas da régua são o funil "em andamento"; só "Arquivado" é desfecho (fora da régua).
export const STATUS_EM_ANDAMENTO = ETAPAS_CAPTACAO.map((e) => e.valor);
export const STATUS_TERMINAL = [ETAPA_ARQUIVADO];

export function corEtapaCaptacao(status) {
  return ETAPAS_CAPTACAO.find((e) => e.valor === status)?.cor || 'slate';
}
