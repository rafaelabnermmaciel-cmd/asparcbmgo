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
