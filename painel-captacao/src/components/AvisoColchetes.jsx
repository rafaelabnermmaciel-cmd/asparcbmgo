import { useEffect, useState } from 'react';
import Modal from './Modal.jsx';
import { btnPrimary, btnGhost } from './CaptacaoForm.jsx';
import { removerFrasesComColchete } from '../lib/textoBase.js';

// "Faltou preencher: X, Y" com "Voltar e preencher" / "Salvar sem essas partes" + prévia (ver
// item 2 do pedido do texto-base) — mesmo padrão do ConfirmDialog.jsx. `avisarColchetes()`
// devolve uma Promise: null se a pessoa escolheu voltar, ou o texto já sem as frases com
// colchete se escolheu salvar assim mesmo.
let resolverAtual = null;
let abrirAtual = null;

export function avisarColchetes({ texto, rotulos }) {
  return new Promise((resolve) => {
    resolverAtual = resolve;
    abrirAtual?.({ texto, rotulos });
  });
}

export function AvisoColchetesHost() {
  const [estado, setEstado] = useState(null);
  const [previa, setPrevia] = useState(false);

  useEffect(() => {
    abrirAtual = (novoEstado) => { setEstado(novoEstado); setPrevia(false); };
    return () => { abrirAtual = null; };
  }, []);

  if (!estado) return null;

  function responder(valor) {
    resolverAtual?.(valor);
    resolverAtual = null;
    setEstado(null);
  }

  const textoSemColchete = removerFrasesComColchete(estado.texto);

  return (
    <Modal
      titulo="Faltou preencher"
      onFechar={() => responder(null)}
      largura="max-w-md"
      rodape={
        !previa ? (
          <div className="flex flex-wrap gap-2">
            <button type="button" className={`${btnPrimary} min-h-[44px]`} onClick={() => responder(null)}>Voltar e preencher</button>
            <button type="button" className={`${btnGhost} min-h-[44px]`} onClick={() => setPrevia(true)}>Salvar sem essas partes</button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <button type="button" className={`${btnPrimary} min-h-[44px]`} onClick={() => responder(textoSemColchete)}>Confirmar e salvar</button>
            <button type="button" className={`${btnGhost} min-h-[44px]`} onClick={() => setPrevia(false)}>Voltar</button>
          </div>
        )
      }
    >
      {!previa ? (
        <p className="text-sm text-slate-600 dark:text-slate-300">Faltou preencher: {estado.rotulos.join(', ')}.</p>
      ) : (
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Vai ficar assim</p>
          <p className="mt-1 whitespace-pre-line text-sm text-slate-700 dark:text-slate-200">{textoSemColchete || '(vazio)'}</p>
        </div>
      )}
    </Modal>
  );
}
