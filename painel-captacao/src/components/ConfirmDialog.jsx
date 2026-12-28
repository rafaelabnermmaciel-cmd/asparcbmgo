import { useEffect, useState } from 'react';
import Modal from './Modal.jsx';
import { btnPrimary, btnGhost, btnDanger } from './CaptacaoForm.jsx';

// Janela de confirmação no estilo do site, no lugar do confirm() do navegador (ver item 25).
// `confirmar()` devolve uma Promise<boolean> — uso: `if (!(await confirmar({ mensagem: '...' })))
// return;`. O <ConfirmHost/>, montado uma vez em App.jsx, é quem desenha de verdade.
let resolverAtual = null;
let abrirAtual = null;

export function confirmar({ titulo = 'Confirmar', mensagem, textoConfirmar = 'Confirmar', perigo = false }) {
  return new Promise((resolve) => {
    resolverAtual = resolve;
    abrirAtual?.({ titulo, mensagem, textoConfirmar, perigo });
  });
}

export function ConfirmHost() {
  const [estado, setEstado] = useState(null);

  useEffect(() => {
    abrirAtual = setEstado;
    return () => { abrirAtual = null; };
  }, []);

  if (!estado) return null;

  function responder(valor) {
    resolverAtual?.(valor);
    resolverAtual = null;
    setEstado(null);
  }

  return (
    <Modal
      titulo={estado.titulo}
      onFechar={() => responder(false)}
      largura="max-w-sm"
      rodape={
        <div className="flex gap-2">
          <button type="button" className={`${estado.perigo ? btnDanger : btnPrimary} min-h-[44px]`} onClick={() => responder(true)}>{estado.textoConfirmar}</button>
          <button type="button" className={`${btnGhost} min-h-[44px]`} onClick={() => responder(false)}>Cancelar</button>
        </div>
      }
    >
      <p className="text-sm text-slate-600 dark:text-slate-300">{estado.mensagem}</p>
    </Modal>
  );
}
