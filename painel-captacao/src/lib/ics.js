// Gera arquivos .ics (iCalendar) no próprio navegador — usado pelo botão "Adicionar ao
// celular" de cada compromisso (funciona mesmo sem a Edge Function, ver item 6c do pedido). A
// mesma lógica de VEVENT é replicada em Deno pela Edge Function agenda-ics (supabase/functions/
// agenda-ics/index.ts), pra devolver a agenda inteira pra quem assina pelo celular.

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

// DTEND de evento de dia inteiro é exclusivo no iCalendar (o dia seguinte ao último dia do
// evento) — soma exatos 24h em tempo absoluto, nunca em hora local, pra não variar com o fuso
// de quem gera o arquivo.
function proximoDiaIso(iso) {
  return new Date(new Date(iso).getTime() + 24 * 60 * 60 * 1000).toISOString();
}

function paraDataIcsUtc(iso) {
  return new Date(iso).toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
}

function escaparTexto(s) {
  return String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

// O formato iCalendar exige quebrar linha com mais de 75 bytes, continuando a próxima com um
// espaço — na prática só observações compridas chegam perto disso.
function dobrarLinha(linha) {
  if (linha.length <= 75) return linha;
  const partes = [];
  let resto = linha;
  while (resto.length > 75) {
    partes.push(resto.slice(0, 75));
    resto = ` ${resto.slice(75)}`;
  }
  partes.push(resto);
  return partes.join('\r\n');
}

// Brasil fixou o fuso em -03:00 o ano inteiro desde novembro/2019 (lei que acabou com o
// horário de verão) — um só bloco STANDARD já cobre qualquer data presente ou futura.
export const VTIMEZONE_SAO_PAULO = [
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

// Um compromisso (agenda ou entrega, ver compromissosUnificados em lib/data.js) vira um
// VEVENT. "repeteTodoAno" (aniversário) grava RRULE anual; quem tem hora marcada (não é dia
// inteiro) ganha lembrete 1h antes.
export function veventDeCompromisso(c) {
  const linhas = [
    'BEGIN:VEVENT',
    `UID:${c.linkId}@painel-captacao.aspar`,
    `DTSTAMP:${paraDataIcsUtc(new Date().toISOString())}`,
    `SUMMARY:${escaparTexto(c.titulo)}`,
  ];
  if (c.diaInteiro) {
    linhas.push(`DTSTART;VALUE=DATE:${paraDataIcsDiaInteiro(c.inicio)}`);
    if (c.fim) linhas.push(`DTEND;VALUE=DATE:${paraDataIcsDiaInteiro(proximoDiaIso(c.fim))}`);
  } else {
    linhas.push(`DTSTART;TZID=America/Sao_Paulo:${paraDataIcsLocal(c.inicio)}`);
    if (c.fim) linhas.push(`DTEND;TZID=America/Sao_Paulo:${paraDataIcsLocal(c.fim)}`);
  }
  if (c.repeteTodoAno) linhas.push('RRULE:FREQ=YEARLY');
  if (c.local) linhas.push(`LOCATION:${escaparTexto(c.local)}`);
  const nomes = c.parlamentaresNomes || [];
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

export function icsCompleto(compromissos) {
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

export function baixarIcs(nomeArquivo, conteudo) {
  const blob = new Blob([conteudo], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nomeArquivo;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
