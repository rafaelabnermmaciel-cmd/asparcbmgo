import { LuPhone } from 'react-icons/lu';
import { FaWhatsapp } from 'react-icons/fa';

// Sempre "(62) 99999-9999" (celular, 11 dígitos) ou "(62) 9999-9999" (fixo, 10 dígitos) —
// nunca o que a pessoa digitou (ver item 21/18 do pedido).
export function formatarTelefone(v) {
  const d = (v || '').replace(/\D/g, '').slice(0, 11);
  if (!d) return '';
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export function ehCelular(v) {
  return (v || '').replace(/\D/g, '').length === 11;
}

// Ícones de ligar (sempre) e WhatsApp (só quando o número tem cara de celular, 11 dígitos) —
// telefone fixo não ganha botão de WhatsApp (ver item 18/21 do pedido).
export function BotoesTelefone({ telefone, className = '' }) {
  const digitos = (telefone || '').replace(/\D/g, '');
  if (!digitos) return null;
  const botao = 'flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition hover:border-red-300 hover:text-red-600 dark:border-slate-700 dark:text-slate-300';
  return (
    <span className={`flex shrink-0 items-center gap-1.5 ${className}`}>
      <a href={`tel:${digitos}`} title="Ligar" aria-label="Ligar" className={botao}>
        <LuPhone className="h-4 w-4" />
      </a>
      {ehCelular(telefone) && (
        <a href={`https://wa.me/55${digitos}`} target="_blank" rel="noopener noreferrer" title="WhatsApp" aria-label="WhatsApp" className={`${botao} hover:border-emerald-400 hover:text-emerald-600`}>
          <FaWhatsapp className="h-4 w-4" />
        </a>
      )}
    </span>
  );
}
