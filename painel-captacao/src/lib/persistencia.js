import { useEffect, useRef, useState } from 'react';

// Guarda um pedaço de estado (filtros, busca, ordenação...) na sessão do navegador, pra
// sobreviver quando a pessoa sai pra uma ficha/destinação e volta (ver item 24 do pedido) —
// nunca entre abas diferentes nem depois de fechar o navegador (sessionStorage).
export function useEstadoPersistente(chave, valorInicial) {
  const [estado, setEstado] = useState(() => {
    try {
      const salvo = sessionStorage.getItem(chave);
      return salvo ? { ...valorInicial, ...JSON.parse(salvo) } : valorInicial;
    } catch {
      return valorInicial;
    }
  });

  useEffect(() => {
    try {
      sessionStorage.setItem(chave, JSON.stringify(estado));
    } catch {
      // sessionStorage indisponível (modo privado etc.) — segue sem persistir.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado]);

  return [estado, setEstado];
}

// Guarda a posição da rolagem ao sair da página e restaura quando `pronto` (dados já
// carregados) fica verdadeiro — nunca antes, senão rolaria pra um ponto que ainda não existe
// na tela vazia/"Carregando...".
export function useRolagemPersistente(chave, pronto) {
  const restaurou = useRef(false);

  useEffect(() => {
    if (!pronto || restaurou.current) return;
    restaurou.current = true;
    let y = 0;
    try {
      y = Number(sessionStorage.getItem(chave) || 0);
    } catch {
      y = 0;
    }
    if (y > 0) requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(0, y)));
  }, [chave, pronto]);

  useEffect(() => {
    function salvar() {
      try {
        sessionStorage.setItem(chave, String(window.scrollY));
      } catch {
        // ignora
      }
    }
    window.addEventListener('beforeunload', salvar);
    return () => {
      salvar();
      window.removeEventListener('beforeunload', salvar);
    };
  }, [chave]);
}
