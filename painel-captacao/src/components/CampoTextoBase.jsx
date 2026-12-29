import { useEffect, useRef } from 'react';
import { temColchete } from '../lib/textoBase.js';
import { inputClass, labelClass } from './CaptacaoForm.jsx';

const COLCHETE_RE = /\[[^\]\n]*\]/g;

function acharColchete(texto, apartirDe = 0) {
  COLCHETE_RE.lastIndex = apartirDe;
  return COLCHETE_RE.exec(texto || '');
}

// Campo de Descrição/Observações com texto-base (ver pedido): vazio, entra sozinho ao clicar;
// "Próximo campo" (e a tecla Tab) pulam de colchete em colchete, voltando a funcionar normal
// depois do último; campo que já tem texto ganha "Usar texto-base" (acrescenta no final) e
// "Limpar" (zera, pra escrever do zero); ao trocar o `template` de fora (tipo do andamento,
// situação da entrega...), só ressincroniza enquanto a pessoa não tiver mexido — nunca apaga o
// que ela escreveu. Único componente, reaproveitado em toda tela que escreve Descrição ou
// Observações.
export default function CampoTextoBase({ label, valor, tocado, template, onMudar, required, rows = 3, placeholder, claro, className }) {
  const ref = useRef(null);

  // Ver "como funciona" do pedido: trocar o tipo/situação só troca o texto-base se a pessoa
  // ainda não tiver mexido nele (tocado === false) — e só ressincroniza quem já tinha o
  // texto-base sozinho no campo (valor vazio nunca preenche sozinho, só ao focar).
  useEffect(() => {
    if (!tocado && valor) onMudar(template, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [template]);

  function selecionar(inicio, fim) {
    requestAnimationFrame(() => {
      ref.current?.focus();
      ref.current?.setSelectionRange(inicio, fim);
    });
  }

  function aoFocar() {
    if (valor) return;
    onMudar(template, false);
    const m = acharColchete(template);
    if (m) selecionar(m.index, m.index + m[0].length);
  }

  function aoDigitar(e) {
    onMudar(e.target.value, true);
  }

  function proximoCampo() {
    const el = ref.current;
    const apartirDe = el ? el.selectionEnd : 0;
    const m = acharColchete(valor, apartirDe) || acharColchete(valor, 0);
    if (m) selecionar(m.index, m.index + m[0].length);
  }

  function aoTeclar(e) {
    if (e.key !== 'Tab' || e.shiftKey) return;
    const el = ref.current;
    const m = acharColchete(valor, el ? el.selectionEnd : 0);
    if (!m) return; // sem colchete depois do cursor — Tab funciona normal (sai do campo)
    e.preventDefault();
    selecionar(m.index, m.index + m[0].length);
  }

  function usarTextoBase() {
    const separador = valor && !valor.endsWith('\n') ? '\n' : '';
    const novoValor = valor + separador + template;
    onMudar(novoValor, tocado);
    const offset = valor.length + separador.length;
    const m = acharColchete(template);
    if (m) selecionar(offset + m.index, offset + m.index + m[0].length);
  }

  function limpar() {
    onMudar('', true);
  }

  const mostrarProximo = temColchete(valor);
  const corBotao = claro ? 'text-blue-200 hover:text-cyan-300' : 'text-slate-400 hover:text-red-600 dark:text-slate-500 dark:hover:text-red-400';
  const corProximo = claro ? 'text-cyan-300' : 'text-red-600 dark:text-red-400';

  return (
    <div>
      {label && (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <p className={claro ? 'text-[11px] font-medium uppercase tracking-wide text-blue-200' : labelClass}>{label}{required ? ' *' : ''}</p>
          <div className="flex items-center gap-3">
            {mostrarProximo && (
              <button type="button" onClick={proximoCampo} className={`text-[11px] font-medium hover:underline ${corProximo}`}>
                Próximo campo
              </button>
            )}
            {valor && (
              <button type="button" onClick={usarTextoBase} className={`text-[11px] font-medium ${corBotao}`}>
                Usar texto-base
              </button>
            )}
            {valor && (
              <button type="button" onClick={limpar} className={`text-[11px] font-medium ${corBotao}`}>
                Limpar
              </button>
            )}
          </div>
        </div>
      )}
      <textarea
        ref={ref}
        rows={rows}
        className={`${className || inputClass} mt-1`}
        value={valor}
        onFocus={aoFocar}
        onChange={aoDigitar}
        onKeyDown={aoTeclar}
        placeholder={placeholder}
      />
    </div>
  );
}
