import { chaveDiaSP } from './data.js';

// Tipos de andamento que não contam como "reunião ou contato com parlamentar/gabinete" (ver
// item 1 do pedido e item 3 do complemento): "Contato com a ASPAR" é contato interno, não com
// o parlamentar; "Solenidade" é a cerimônia de entrega (já contada como entrega); "Indicação do
// parlamentar" e "Andamento da obra" são registros de andamento da obra/indicação em si, não uma
// reunião ou contato novo.
const TIPOS_SEM_ARTICULACAO = new Set(['Contato com a ASPAR', 'Solenidade', 'Indicação do parlamentar', 'Andamento da obra']);

// Evento criado sozinho pelo botão "Mudar etapa" (ver CaptacaoTimeline.jsx) nunca tem tipo e
// sempre começa com esse texto padrão quando a pessoa não escreve nada — não é uma reunião de
// verdade, é só o registro da troca de etapa.
function ehMudancaAutomaticaDeEtapa(descricao) {
  return (descricao || '').trim().startsWith('Mudou para "');
}

function chaveQuemArticulou(c) {
  if (c.parlamentarKey) return c.parlamentarKey;
  if (c.orgao) return `orgao:${c.orgao}`;
  return null;
}

// Gamificação: agrega os cadastros de captação (e seus andamentos) por quartel. Cada quartel
// cadastrado em quarteis.json entra com zero mesmo sem nenhum cadastro ainda (pra aparecer no
// ranking geral e servir de convite/incentivo), e quartéis que só existem nos cadastros (ainda
// não cadastrados oficialmente na lista) também aparecem, pra nada ficar escondido.
//
// Três contagens (ver item 1 do pedido):
// - totalCaptado: soma só do que está "Efetivamente captado" (não soma as outras etapas);
// - qtdDestinacoes: quantidade em "Indicado pelo parlamentar" + "Efetivamente captado";
// - qtdReunioes: reuniões/contatos com parlamentar ou gabinete, deduplicados por quartel +
//   parlamentar (ou órgão) + dia, excluindo "Contato com a ASPAR", solenidade (entrega), mudança
//   automática de etapa e datas futuras.
// Também guarda, por quartel, as listas prontas pra janela do item 2 ("O que ganhou"/"Em
// andamento"/"Com quem articulou").
export function computeQuartelRanking(captacoes, quarteis, eventos = []) {
  const porQuartel = new Map();
  const captacaoPorId = new Map();

  function garantir(key, nome, municipio) {
    if (!porQuartel.has(key)) {
      porQuartel.set(key, {
        quartelId: key,
        nome,
        municipio,
        qtdArticulacoes: 0,
        qtdDestinacoes: 0,
        qtdReunioes: 0,
        totalPrevisto: 0,
        totalCaptado: 0,
        totalEntregue: 0,
        qtdEntregues: 0,
        capturadas: [],
        emAndamento: [],
        articulacoes: [],
      });
    }
    return porQuartel.get(key);
  }

  quarteis.forEach((q) => garantir(q.id, q.nome, q.municipio));

  // Captação sem quartel (ministerial, ou articulação direta da assessoria sem unidade) não
  // entra no ranking — o ranking é só do esforço de cada quartel.
  captacoes.forEach((c) => {
    if (!c.quartelId) return;
    captacaoPorId.set(c.id, c);
    const q = garantir(c.quartelId, c.quartelNome || 'Não identificado', c.municipio || '');
    q.qtdArticulacoes += 1;
    q.totalPrevisto += c.valorPrevisto || 0;
    if (c.status === 'Efetivamente captado') {
      q.totalCaptado += c.valorPrevisto || 0;
      q.totalEntregue += c.valorPrevisto || 0;
      q.qtdEntregues += 1;
      q.qtdDestinacoes += 1;
      q.capturadas.push(c);
    } else {
      q.emAndamento.push(c);
      if (c.status === 'Indicado pelo parlamentar') q.qtdDestinacoes += 1;
    }
  });

  const articulacoesPorQuartel = new Map();
  const vistos = new Set();
  const hojeStr = chaveDiaSP(new Date().toISOString());
  eventos.forEach((e) => {
    const c = captacaoPorId.get(e.captacao_id);
    if (!c) return;
    if (TIPOS_SEM_ARTICULACAO.has(e.etapa)) return;
    if (ehMudancaAutomaticaDeEtapa(e.descricao)) return;
    if (!e.data || e.data > hojeStr) return;
    const quemKey = chaveQuemArticulou(c);
    if (!quemKey) return;
    const chave = `${c.quartelId}|${quemKey}|${e.data}`;
    if (vistos.has(chave)) return;
    vistos.add(chave);
    porQuartel.get(c.quartelId).qtdReunioes += 1;
    if (!articulacoesPorQuartel.has(c.quartelId)) articulacoesPorQuartel.set(c.quartelId, new Map());
    const porQuem = articulacoesPorQuartel.get(c.quartelId);
    const nome = c.origem === 'Ministerial' ? c.orgao || 'Órgão não informado' : c.parlamentarNome;
    if (!porQuem.has(quemKey)) porQuem.set(quemKey, { quemKey, nome, qtdReunioes: 0, ultimaData: e.data });
    const reg = porQuem.get(quemKey);
    reg.qtdReunioes += 1;
    if (e.data > reg.ultimaData) reg.ultimaData = e.data;
  });

  porQuartel.forEach((q, key) => {
    const porQuem = articulacoesPorQuartel.get(key);
    q.articulacoes = porQuem ? [...porQuem.values()].sort((a, b) => b.qtdReunioes - a.qtdReunioes) : [];
  });

  return [...porQuartel.values()];
}

export function rankPorCaptacao(lista) {
  return [...lista].sort((a, b) => b.totalCaptado - a.totalCaptado);
}

export function rankPorDestinacoes(lista) {
  return [...lista].sort((a, b) => b.qtdDestinacoes - a.qtdDestinacoes);
}

export function rankPorArticulacao(lista) {
  return [...lista].sort((a, b) => b.qtdReunioes - a.qtdReunioes);
}
