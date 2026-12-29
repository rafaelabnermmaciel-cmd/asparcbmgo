import { useEffect } from 'react';
import { LuX } from 'react-icons/lu';

// Lista completa de algo (ex: "Precisam de atenção, ver todos") — janela central no
// computador, painel que sobe de baixo no celular, mesmo padrão do filtro da Agenda (ver item
// 9 do pedido). Diferente do Modal.jsx (que é tela cheia no celular): aqui o conteúdo é uma
// lista que deve parecer uma gaveta, não uma tela nova.
export default function PainelLista({ titulo, onFechar, children, largura = 'max-w-lg' }) {
  useEffect(() => {
    function aoTeclar(e) {
      if (e.key === 'Escape') onFechar();
    }
    document.addEventListener('keydown', aoTeclar);
    return () => document.removeEventListener('keydown', aoTeclar);
  }, [onFechar]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onClick={onFechar}>
      <div
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[85vh] w-full flex-col rounded-t-2xl bg-white dark:bg-slate-900 sm:max-h-[80vh] sm:rounded-2xl sm:shadow-xl ${largura}`}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800">
          <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{titulo}</p>
          <button type="button" onClick={onFechar} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white">
            <LuX className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:pb-4">{children}</div>
      </div>
    </div>
  );
}
