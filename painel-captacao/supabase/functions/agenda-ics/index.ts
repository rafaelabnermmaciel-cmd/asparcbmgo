// Edge Function "agenda-ics" — devolve a agenda da assessoria (tabela "agenda") mais as
// entregas com data marcada (tabela "entregas") em formato iCalendar (.ics), pra quem assinar
// pelo celular (ver botão "Colocar no meu celular" em src/pages/Agenda.jsx).
//
// Chamada: GET /functions/v1/agenda-ics?codigo=... — o código tem que bater com o
// "agenda_link.codigo" (linha única, id = true); código errado ou faltando responde 404.
//
// Usa só SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY, que o próprio Supabase já injeta na função
// (nunca ficam no código do site nem no GitHub). "Verify JWT" tem que estar DESLIGADO nessa
// função — quem assina pelo celular não tem sessão Supabase, a segurança aqui é só o código.
//
// A lógica de VEVENT é a mesma de src/lib/ics.js (usada no botão "Adicionar ao celular" de um
// compromisso só), só que reescrita em Deno/TS porque são runtimes diferentes.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Fonte pública dos nomes dos parlamentares de GO (o mesmo arquivo estático que o site usa —
// não existe tabela "parlamentares" no banco, ver useParlamentaresGO em src/lib/data.js). Se a
// busca falhar por qualquer motivo, a agenda ainda é devolvida certinha, só sem nome bonito.
const URL_PARLAMENTARES = 'https://rafaelabnermmaciel-cmd.github.io/asparcbmgo/painel-captacao-app/data/parlamentares-go.json';

async function carregarNomesParlamentares() {
  try {
    const resp = await fetch(URL_PARLAMENTARES);
    if (!resp.ok) return new Map();
    const lista = await resp.json();
    return new Map(lista.map((p) => [`${p.casa}:${p.id}`, p.nome]));
  } catch {
    return new Map();
  }
}

function paraDataIcsLocal(iso) {
  const d = new Date(iso);
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(d);
  const valor = (tipo) => partes.find((p) => p.type === tipo)?.value || '00';
  return `${valor('year')}${valor('month')}${valor('day')}T${valor('hour')}${valor('minute')}${valor('second')}`;
}

function paraDataIcsDiaInteiro(iso) {
  return paraDataIcsLocal(iso).slice(0, 8);
}

function paraDataIcsUtc(iso) {
  return new Date(iso).toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
}

// DTEND de dia inteiro é exclusivo no iCalendar — soma 24h em tempo absoluto (nunca em hora
// local), pra não variar com o fuso de quem roda a função.
function proximoDiaIso(iso) {
  return new Date(new Date(iso).getTime() + 24 * 60 * 60 * 1000).toISOString();
}

// "\r\n" e "\r" soltos viram "\n" antes de escapar — o iCalendar só entende quebra de linha
// como "\\n" dentro do valor (ver item 33).
function escaparTexto(s) {
  return String(s || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

// O formato iCalendar exige quebrar linha com mais de 75 OCTETS (bytes UTF-8, não caracteres —
// "é"/"ã"/"ç" ocupam 2 bytes), sem cortar um caractere ao meio, continuando a próxima linha com
// um espaço (que também conta nos 75 bytes dela) — ver item 33.
function dobrarLinha(linha) {
  const bytes = new TextEncoder().encode(linha);
  if (bytes.length <= 75) return linha;
  const partes = [];
  let inicio = 0;
  let primeira = true;
  while (inicio < bytes.length) {
    let fim = Math.min(inicio + (primeira ? 75 : 74), bytes.length);
    // Byte de continuação UTF-8 começa com 10xxxxxx — nunca corta aqui no meio do caractere.
    while (fim < bytes.length && (bytes[fim] & 0xc0) === 0x80) fim--;
    partes.push(new TextDecoder().decode(bytes.slice(inicio, fim)));
    inicio = fim;
    primeira = false;
  }
  return partes.map((p, i) => (i === 0 ? p : ` ${p}`)).join('\r\n');
}

// Brasil fixou o fuso em -03:00 o ano inteiro desde novembro/2019 — um só bloco STANDARD cobre
// qualquer data presente ou futura (mesmo bloco de src/lib/ics.js).
const VTIMEZONE_SAO_PAULO = [
  'BEGIN:VTIMEZONE',
  'TZID:America/Sao_Paulo',
  'BEGIN:STANDARD',
  'DTSTART:19700101T000000',
  'TZOFFSETFROM:-0300',
  'TZOFFSETTO:-0300',
  'TZNAME:-03',
  'END:STANDARD',
  'END:VTIMEZONE',
].join('\r\n');

function tituloEntrega(e) {
  const objeto = (e.objeto || '').trim();
  const prefixo = (e.prefixo || '').trim();
  if (prefixo && objeto && prefixo.toLowerCase().startsWith(objeto.toLowerCase())) return prefixo;
  return [objeto, prefixo].filter(Boolean).join(' · ') || 'Entrega';
}

// Converte uma linha de "agenda" ou "entregas" num compromisso uniforme (mesmo formato de
// compromissosUnificados em src/lib/data.js) já com os nomes dos parlamentares resolvidos.
function compromissoDeAgenda(row, nomesPorChave) {
  const chaves = row.parlamentares_keys || [];
  return {
    linkId: `agenda-${row.id}`,
    titulo: row.titulo,
    inicio: row.inicio,
    fim: row.fim,
    diaInteiro: row.dia_inteiro,
    repeteTodoAno: row.repete_todo_ano,
    local: row.local,
    convidados: row.convidados,
    observacoes: row.observacoes,
    origem: 'agenda',
    parlamentaresNomes: chaves.map((k) => nomesPorChave.get(k)).filter(Boolean),
  };
}

function compromissoDeEntrega(e) {
  return {
    linkId: `entrega-${e.id}`,
    titulo: tituloEntrega(e),
    inicio: `${e.data_cerimonia}T12:00:00-03:00`,
    fim: null,
    diaInteiro: true,
    repeteTodoAno: false,
    local: e.local_cerimonia || '',
    convidados: '',
    observacoes: e.observacoes || '',
    origem: 'entrega',
    parlamentaresNomes: e.parlamentar_nome ? [e.parlamentar_nome] : [],
  };
}

function veventDeCompromisso(c) {
  const nomes = c.parlamentaresNomes || [];
  // Entrega mostra "Entrega: <título> – <parlamentar> (<cidade>)" direto no título do evento,
  // pra quem olha só a notificação no celular já entender do que se trata (ver item 31).
  const resumo = c.origem === 'entrega'
    ? `Entrega: ${c.titulo}${nomes.length ? ` – ${nomes.join(', ')}` : ''}${c.local ? ` (${c.local})` : ''}`
    : c.titulo;
  const linhas = [
    'BEGIN:VEVENT',
    `UID:${c.linkId}@painel-captacao.aspar`,
    `DTSTAMP:${paraDataIcsUtc(new Date().toISOString())}`,
    `SUMMARY:${escaparTexto(resumo)}`,
  ];
  if (c.diaInteiro) {
    linhas.push(`DTSTART;VALUE=DATE:${paraDataIcsDiaInteiro(c.inicio)}`);
    if (c.fim) linhas.push(`DTEND;VALUE=DATE:${paraDataIcsDiaInteiro(proximoDiaIso(c.fim))}`);
  } else {
    // Com hora marcada e sem fim gravado, grava fim 1h depois (ver item 32).
    const fim = c.fim || new Date(new Date(c.inicio).getTime() + 60 * 60 * 1000).toISOString();
    linhas.push(`DTSTART;TZID=America/Sao_Paulo:${paraDataIcsLocal(c.inicio)}`);
    linhas.push(`DTEND;TZID=America/Sao_Paulo:${paraDataIcsLocal(fim)}`);
  }
  if (c.repeteTodoAno) linhas.push('RRULE:FREQ=YEARLY');
  if (c.local) linhas.push(`LOCATION:${escaparTexto(c.local)}`);
  const descricao = [
    c.observacoes,
    c.convidados ? `Convidados: ${c.convidados}` : '',
    nomes.length ? `${nomes.length > 1 ? 'Parlamentares' : 'Parlamentar'}: ${nomes.join(', ')}` : '',
    c.origem === 'entrega' ? 'Entrega (ver aba Entregas no painel)' : '',
  ].filter(Boolean).join('\n');
  if (descricao) linhas.push(`DESCRIPTION:${escaparTexto(descricao)}`);
  if (!c.diaInteiro) {
    linhas.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Lembrete', 'TRIGGER:-PT1H', 'END:VALARM');
  }
  linhas.push('END:VEVENT');
  return linhas.map(dobrarLinha).join('\r\n');
}

function icsCompleto(compromissos) {
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ASPAR CBMGO//Painel de Captação//PT',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    VTIMEZONE_SAO_PAULO,
    ...compromissos.map(veventDeCompromisso),
    'END:VCALENDAR',
  ].join('\r\n');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });

  const codigo = new URL(req.url).searchParams.get('codigo');
  if (!codigo) return new Response('Código inválido.', { status: 404, headers: CORS_HEADERS });

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL'),
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),
  );

  const { data: link, error: erroLink } = await supabase.from('agenda_link').select('codigo').eq('id', true).maybeSingle();
  if (erroLink || !link || link.codigo !== codigo) {
    return new Response('Código inválido.', { status: 404, headers: CORS_HEADERS });
  }

  const [{ data: agenda, error: erroAgenda }, { data: entregas, error: erroEntregas }, nomesPorChave] = await Promise.all([
    supabase.from('agenda').select('*'),
    supabase.from('entregas').select('*').not('data_cerimonia', 'is', null),
    carregarNomesParlamentares(),
  ]);

  if (erroAgenda || erroEntregas) {
    return new Response('Falha ao carregar a agenda.', { status: 500, headers: CORS_HEADERS });
  }

  const compromissos = [
    ...(agenda || []).map((row) => compromissoDeAgenda(row, nomesPorChave)),
    ...(entregas || []).map(compromissoDeEntrega),
  ];

  return new Response(icsCompleto(compromissos), {
    status: 200,
    headers: { ...CORS_HEADERS, 'Content-Type': 'text/calendar; charset=utf-8' },
  });
});
