import { useState } from 'react';
import { LuInfo, LuX } from 'react-icons/lu';

// Ícone "i" que abre uma explicação ao tocar, no lugar de um parágrafo comprido sempre visível
// embaixo do título/cartão (ver item 10 do pedido). `claro` é pra quando o fundo em volta é
// escuro (cartão ministerial).
export default function InfoDica({ children, claro }) {
  const [aberto, setAberto] = useState(false);
  return (
    <span className="relative inline-flex">
      <button
        type="button"
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setAberto((v) => !v); }}
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${claro ? 'text-blue-200 hover:bg-white/10' : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
        aria-label="Mais informações"
      >
        <LuInfo className="h-4 w-4" />
      </button>
      {aberto && (
        <>
          {/* Ao lado de um total clicável (Link/button), a própria bolha e o fundo que a fecha
              não podem deixar o clique "vazar" pro card inteiro e navegar sozinho (ver item 6
              do complemento: "i" dentro do total do Dashboard). */}
          <div className="fixed inset-0 z-30" onClick={(e) => { e.preventDefault(); e.stopPropagation(); setAberto(false); }} />
          <div className="absolute left-0 top-7 z-40 w-72 rounded-xl border border-slate-200 bg-white p-3 text-xs leading-relaxed text-slate-600 shadow-lg dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300" onClick={(e) => e.stopPropagation()}>
            <button type="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); setAberto(false); }} className="absolute right-2 top-2 text-slate-400 hover:text-slate-700 dark:hover:text-white">
              <LuX className="h-3.5 w-3.5" />
            </button>
            <div className="pr-4">{children}</div>
          </div>
        </>
      )}
    </span>
  );
}
