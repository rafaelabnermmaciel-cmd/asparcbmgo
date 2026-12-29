import { normalizarBusca, normalizarTipoAndamento } from './data.js';

// Texto-base nos campos de escrever (ver pedido): quem vai preencher nunca começa do zero —
// o texto já vem começado, com {placeholders} trocados pelos dados que o site já sabe e
// [colchetes] pra quem precisa preencher na mão. Este arquivo guarda TODOS os textos, num só
// lugar, pra não duplicar nem desalinhar entre telas.

// ---------------------------------------------------------------------------------------------
// 3) ANDAMENTO, POR TIPO (ver item 3 do pedido) — ignora o número na frente do tipo.
const T_CONTATO_ASPAR = '[Quem entrou em contato], do {quartel}, falou com a ASPAR por [telefone, mensagem ou visita] sobre {objeto}. Pediu [o que pediu]. Ficou combinado [próximo passo].';
const T_ARTICULACAO_COMANDANTE = '[Posto e nome] conversou com [nome e cargo] sobre {objeto} para {quartel}. Resultado: [o que ficou combinado].';
const T_TRATATIVA_GABINETE = 'Conversa com [nome e cargo], do gabinete de {parlamentar}, sobre {objeto} para {quartel}. Resposta: [o que disseram]. Próximo passo: [o que falta e até quando].';
const T_OFICIO_ENTREGUE = 'Ofício nº [número do ofício] (SEI [número do SEI do ofício]) entregue por [quem entregou] a [quem recebeu], no gabinete de {parlamentar}, pedindo {objeto} para {quartel}.';
const T_RESPOSTA_PARLAMENTAR = '{parlamentar} respondeu por [ofício, mensagem ou reunião] que [resposta]. Valor: [valor informado]. Documento: [número do ofício e do SEI].';
const T_PENDENTE_CONFIRMACAO = 'Falta [quem] confirmar [o quê]. Último contato em [data], com [nome]. Cobrar até [data].';
const T_INDICACAO_PARLAMENTAR = '{parlamentar} indicou [valor indicado] para {objeto}, destinado a {quartel}. Documento: [número do ofício ou da emenda] (SEI [número do SEI do documento]).';
const T_PEDIDO_OFICIAL_CBMGO = 'Ofício nº [número do ofício] (SEI [número do SEI do ofício]), que pede a {parlamentar} [valor pedido] para {objeto}, destinado a {quartel}.';
const T_EMPENHO_FEDERAL = 'Empenho nº [número do empenho], de [valor empenhado], emitido por [ministério ou órgão]. Emenda nº [número da emenda]. Processo SEI {sei}.';
const T_ANDAMENTO_COMPRA = 'Processo SEI {sei}. Situação: [em licitação, contrato assinado, em fabricação]. Contrato nº {contrato}, com [empresa]. Previsão de entrega: [data].';
const T_ANDAMENTO_OBRA = 'Processo SEI {sei}. Situação da obra em {cidade}: [projeto, licitação, em execução, concluída]. Próxima etapa: [etapa e data prevista].';
const T_SOLENIDADE = 'Entrega de {objeto} a {quartel}, em [local]. Presentes: [autoridades]. Documento: [número do ofício e do SEI].';
export const TEMPLATE_ANDAMENTO_OUTRO = '[O que aconteceu], com [quem]. Documento: [número do ofício e do SEI]. Próximo passo: [o que falta].';

const TEMPLATES_ANDAMENTO = new Map([
  ['Contato com a ASPAR', T_CONTATO_ASPAR],
  ['Articulação do comandante', T_ARTICULACAO_COMANDANTE],
  ['Tratativa com o gabinete', T_TRATATIVA_GABINETE],
  ['Tratativa com o parlamentar', T_TRATATIVA_GABINETE],
  ['Ofício entregue', T_OFICIO_ENTREGUE],
  ['Resposta do parlamentar', T_RESPOSTA_PARLAMENTAR],
  ['Pendente de confirmação', T_PENDENTE_CONFIRMACAO],
  ['Indicação do parlamentar', T_INDICACAO_PARLAMENTAR],
  ['Pedido oficial do CBMGO', T_PEDIDO_OFICIAL_CBMGO],
  ['Empenho federal', T_EMPENHO_FEDERAL],
  ['Andamento da compra', T_ANDAMENTO_COMPRA],
  ['Andamento da obra', T_ANDAMENTO_OBRA],
  ['Solenidade', T_SOLENIDADE],
].map(([chave, texto]) => [normalizarBusca(chave), texto]));

// Texto-base bruto (ainda com {placeholders}) pro tipo de andamento escolhido no formulário —
// ignora o número na frente, igual ao resto do app (ver normalizarTipoAndamento).
export function templateBrutoAndamento(tipoBruto) {
  const chave = normalizarTipoAndamento(tipoBruto);
  if (!chave) return TEMPLATE_ANDAMENTO_OUTRO;
  return TEMPLATES_ANDAMENTO.get(chave) || TEMPLATE_ANDAMENTO_OUTRO;
}

// ---------------------------------------------------------------------------------------------
// 4) MUDANÇA DE ETAPA (ver item 4 do pedido) — "Indicado pelo parlamentar" reaproveita o texto
// de "Indicação do parlamentar".
const T_CONFIRMADO_VERBALMENTE = '[Nome e cargo] confirmou por [telefone, mensagem ou reunião] que {parlamentar} vai destinar [valor] para {objeto}. Falta o documento oficial.';
const T_EFETIVAMENTE_CAPTADO = 'Recurso captado: [valor captado], para {objeto}. Documento: [número do empenho, convênio ou contrato] (SEI [número do SEI do documento]).';
const T_EM_ARTICULACAO = 'Voltou para articulação porque [motivo]. Próximo passo: [o que falta].';

const TEMPLATES_MUDANCA_ETAPA = new Map([
  ['Confirmado verbalmente', T_CONFIRMADO_VERBALMENTE],
  ['Indicado pelo parlamentar', T_INDICACAO_PARLAMENTAR],
  ['Efetivamente captado', T_EFETIVAMENTE_CAPTADO],
  ['Em articulação', T_EM_ARTICULACAO],
].map(([chave, texto]) => [normalizarBusca(chave), texto]));

// Texto-base bruto pra mudança de etapa — etapaAlvo é o valor exato pra onde está indo (ver
// MudarEtapaBotao em CaptacaoTimeline.jsx). Sem template reconhecido, não sugere nada (texto
// livre, sem texto-base).
export function templateBrutoMudancaEtapa(etapaAlvo) {
  return TEMPLATES_MUDANCA_ETAPA.get(normalizarBusca(etapaAlvo || '')) || '';
}

// ---------------------------------------------------------------------------------------------
// 5) DESTINAÇÃO E PRIMEIRO CONTATO (ver item 5 do pedido) — um texto só, pros dois.
export const TEMPLATE_DESTINACAO = '{objeto} para {quartel}, em {cidade}. Pedido feito por [quem pediu]. Emenda ou convênio nº [número da emenda ou convênio], de [valor do documento]. Documento do valor: [ofício] (SEI [número do SEI do documento]). Processo de compra: SEI {sei}. Falta: [o que falta].';

// ---------------------------------------------------------------------------------------------
// 6) ENTREGA, POR SITUAÇÃO (ver item 6 do pedido).
const TEMPLATES_ENTREGA = {
  Pendente: 'Emenda ou convênio nº [número da emenda ou convênio]. Processo SEI {sei}. Situação da compra: [situação]. Previsão de entrega: [data]. Falta: [o que falta].',
  Planejada: 'Cerimônia marcada para [data e hora], em [local]. Autoridades convidadas: [nomes]. Falta: [o que falta].',
  Realizada: 'Entregue a {quartel} em [data], em [local]. Presentes: [autoridades]. Documento: [termo de entrega ou ofício] (SEI [número do SEI do documento]).',
};

export function templateBrutoEntrega(situacao) {
  return TEMPLATES_ENTREGA[situacao] || '';
}

// ---------------------------------------------------------------------------------------------
// 7) AGENDA (ver item 7 do pedido) — se o compromisso estiver ligado a uma destinação, o texto
// começa com o prefixo da destinação antes do texto-base normal.
export const TEMPLATE_AGENDA_BASE = 'Assunto: [assunto]. Com quem: [nome e cargo]. Levar: [ofício ou documento, com o SEI]. O que queremos: [objetivo].';
export const TEMPLATE_AGENDA_DESTINACAO_PREFIXO = 'Destinação: {objeto}, {quartel}, {parlamentar}. SEI {sei}.';

// ---------------------------------------------------------------------------------------------
// 8) STAKEHOLDER E ASSESSOR (ver item 8 do pedido) — sem dado da ficha, só colchete.
export const TEMPLATE_STAKEHOLDER = 'Ajuda em [obra, viatura ou equipamento], em [cidade]. Contato feito por [quem]. Melhor forma de falar: [telefone, mensagem ou gabinete]. De onde veio o contato: [documento ou pessoa].';
export const TEMPLATE_ASSESSOR = 'Cuida de [emendas, agenda ou chefia de gabinete]. Melhor forma de falar: [telefone, mensagem ou e-mail]. Contato passado por [quem].';

// ---------------------------------------------------------------------------------------------
// 9) FONTE (ver item 9 do pedido) — campo opcional, grava vazio se não for preenchido.
export const TEMPLATE_FONTE = 'Ofício nº [número], SEI [número].';

// ---------------------------------------------------------------------------------------------
// Substituição de {placeholders} pelos dados da ficha que o site já sabe — o que não sabe (ou
// está vazio na ficha) vira [colchete] (ver "como funciona" do pedido). Nunca mexe nos
// [colchetes] que já estão escritos no texto-base: só troca o que está entre chaves.
const ROTULO_PLACEHOLDER = {
  parlamentar: 'nome do parlamentar',
  objeto: 'objeto',
  quartel: 'quartel',
  cidade: 'cidade',
  valor: 'valor',
  sei: 'número do SEI',
  contrato: 'número do contrato',
  ano: 'ano',
};

export function preencherTemplate(template, valores) {
  if (!template) return '';
  return template.replace(/\{(\w+)\}/g, (match, chave) => {
    const valor = (valores || {})[chave];
    return valor ? valor : `[${ROTULO_PLACEHOLDER[chave] || chave}]`;
  });
}

function fmtRParaTemplate(v) {
  if (!v) return '';
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
}

// Mesma ideia de valoresDaFicha, mas a partir do estado bruto do formulário de captação
// (CamposCaptacao em CaptacaoForm.jsx) — antes de existir uma captação de verdade (cadastro
// novo, ou "Primeiro contato" do militar).
export function valoresDaFichaFormulario(valores, quarteis) {
  const quartel = (quarteis || []).find((q) => q.id === valores.quartelId);
  return {
    parlamentar: valores.origem === 'Ministerial' ? (valores.orgao || '') : (valores.parlamentarNome || ''),
    objeto: valores.objeto || '',
    quartel: quartel?.nome || '',
    cidade: valores.municipio || '',
    valor: fmtRParaTemplate(valores.valorPrevisto),
    sei: valores.processoSei || '',
    contrato: valores.contrato || '',
    ano: valores.anoLoa ? String(valores.anoLoa) : '',
  };
}

// Dados da captação que os templates sabem preencher sozinhos — {parlamentar} vira o órgão
// quando é uma captação ministerial (não tem parlamentar).
export function valoresDaFicha(c) {
  if (!c) return {};
  return {
    parlamentar: c.origem === 'Ministerial' ? (c.orgao || '') : (c.parlamentarNome || ''),
    objeto: c.objeto || '',
    quartel: c.quartelNome || '',
    cidade: c.municipio || '',
    valor: fmtRParaTemplate(c.valorPrevisto),
    sei: c.processoSei || '',
    contrato: c.contrato || '',
    ano: c.anoLoa ? String(c.anoLoa) : '',
  };
}

// ---------------------------------------------------------------------------------------------
// Colchetes que sobraram no texto — pra saber se a pessoa já preencheu tudo (ver "ao salvar").
const COLCHETE_RE = /\[[^\]\n]*\]/g;

export function temColchete(texto) {
  return /\[[^\]\n]*\]/.test(texto || '');
}

// Rótulos distintos dos colchetes que sobraram, na ordem em que aparecem — usado na mensagem
// "Faltou preencher: X, Y".
export function rotulosColchetes(texto) {
  const vistos = new Set();
  const rotulos = [];
  for (const m of String(texto || '').matchAll(COLCHETE_RE)) {
    const r = m[1].trim();
    if (r && !vistos.has(r)) {
      vistos.add(r);
      rotulos.push(r);
    }
  }
  return rotulos;
}

// "Salvar sem essas partes" (ver item 2 do pedido): tira a frase inteira que ainda tem
// colchete, mantém as outras. Frase = texto entre pontuação de fim de frase (. ! ?).
export function removerFrasesComColchete(texto) {
  if (!texto) return '';
  const frases = texto.split(/(?<=[.!?])\s+/);
  const mantidas = frases.filter((f) => !temColchete(f));
  return mantidas.join(' ').trim();
}

// O que fazer ao salvar um campo com texto-base (ver item 2 do pedido):
// - sem colchete sobrando: salva do jeito que está;
// - colchete sobrando mas a pessoa nunca tocou no texto-base (não é informação de verdade):
//   opcional grava vazio, obrigatório pede pra preencher;
// - colchete sobrando e a pessoa já mexeu: pergunta (ver AvisoColchetes.jsx).
export function verificarAntesDeSalvar(valor, tocado, obrigatorio) {
  const texto = valor || '';
  if (!temColchete(texto)) return { acao: 'salvar', valor: texto };
  if (!tocado) {
    if (obrigatorio) return { acao: 'bloquear' };
    return { acao: 'salvar', valor: '' };
  }
  return { acao: 'perguntar', rotulos: rotulosColchetes(texto) };
}
