import { useEffect } from 'react';
import { LuX } from 'react-icons/lu';

// Janela central no computador, tela cheia no celular — usada pelo formulário de compromisso
// (ver itens 15/16 do pedido). Cabeçalho fixo com X, corpo rolável, rodapé fixo (pro botão de
// salvar nunca sumir atrás do teclado no celular). Fecha no X, no Esc e clicando fora —
// "onFechar" é quem decide (pode confirmar antes de fechar, se houver algo digitado).
export default function Modal({ titulo, onFechar, children, rodape, largura = 'max-w-lg' }) {
  useEffect(() => {
    function aoTeclar(e) {
      if (e.key === 'Escape') onFechar();
    }
    document.addEventListener('keydown', aoTeclar);
    return () => document.removeEventListener('keydown', aoTeclar);
  }, [onFechar]);

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/40 sm:items-center sm:p-4" onClick={onFechar}>
      <div
        onClick={(e) => e.stopPropagation()}
        className={`flex h-full w-full flex-col bg-white dark:bg-slate-900 sm:h-auto sm:max-h-[85vh] sm:rounded-2xl sm:shadow-xl ${largura}`}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800">
          <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{titulo}</p>
          <button type="button" onClick={onFechar} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white">
            <LuX className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-4">{children}</div>
        {rodape && <div className="shrink-0 border-t border-slate-100 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-slate-800 sm:pb-3">{rodape}</div>}
      </div>
    </div>
  );
}
