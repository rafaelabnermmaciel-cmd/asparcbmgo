import { useEffect, useState } from 'react';

// Aviso curto na tela ("Salvo", ou um erro) no lugar do alert() do navegador — ver item 25 do
// pedido. `mostrarToast` pode ser chamado de qualquer lugar (não é um hook): o <ToastHost/>,
// montado uma vez em App.jsx, é quem realmente desenha.
let ouvintes = [];

export function mostrarToast(mensagem, tipo = 'sucesso') {
  ouvintes.forEach((fn) => fn({ mensagem, tipo }));
}

const CORES_TOAST = {
  sucesso: 'bg-slate-900 dark:bg-slate-700 text-white',
  erro: 'bg-red-600 text-white',
};

export function ToastHost() {
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    function aoMostrar({ mensagem, tipo }) {
      const id = Date.now() + Math.random();
      setToasts((t) => [...t, { id, mensagem, tipo }]);
      setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200);
    }
    ouvintes.push(aoMostrar);
    return () => { ouvintes = ouvintes.filter((f) => f !== aoMostrar); };
  }, []);

  if (!toasts.length) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[100] flex flex-col items-center gap-2 px-4 sm:bottom-6">
      {toasts.map((t) => (
        <div key={t.id} className={`pointer-events-auto max-w-sm rounded-full px-4 py-2.5 text-center text-sm font-medium shadow-lg ${CORES_TOAST[t.tipo] || CORES_TOAST.sucesso}`}>
          {t.mensagem}
        </div>
      ))}
    </div>
  );
}
