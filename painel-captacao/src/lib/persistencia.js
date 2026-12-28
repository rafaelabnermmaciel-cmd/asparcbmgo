import { useEffect, useRef, useState } from 'react';
import { useNavigationType, useSearchParams } from 'react-router-dom';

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

// Filtros/busca que respeitam a origem da navegação (ver "quebrou" #2 do pedido):
// - voltando de uma ficha/destinação (botão Voltar do navegador, tipo "POP") mantém o que
//   estava salvo na sessão;
// - chegando pelo menu, sem nenhum parâmetro na URL, zera tudo;
// - chegando por um link com parâmetro (ex: "Ver destinação" do Dashboard), aplica só o que
//   veio no link e zera o resto.
// `mapaParams` liga cada parâmetro da URL (chave) ao campo correspondente do estado (valor):
// {ano: 'ano', busca: 'busca'} significa "?ano=X" vira filtros.ano.
export function useFiltrosComOrigem(chave, valorInicial, mapaParams = {}) {
  const tipoNavegacao = useNavigationType();
  const [searchParams] = useSearchParams();
  const [filtros, setFiltros] = useEstadoPersistente(chave, valorInicial);
  const decidiu = useRef(false);

  useEffect(() => {
    if (decidiu.current) return;
    decidiu.current = true;
    if (tipoNavegacao === 'POP') return; // voltando de uma ficha/destinação: mantém

    const paramsNaUrl = Object.keys(mapaParams).filter((p) => searchParams.has(p));
    if (paramsNaUrl.length === 0) {
      setFiltros(valorInicial); // veio do menu: sem filtro, no topo
      return;
    }
    const novo = { ...valorInicial };
    for (const p of paramsNaUrl) novo[mapaParams[p]] = searchParams.get(p);
    setFiltros(novo); // veio de um link com filtro: só o que está nele
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return [filtros, setFiltros];
}

// Guarda a posição da rolagem ao sair da página e só restaura quando a navegação foi um
// "POP" (voltar de uma ficha/destinação) — chegando por um link novo ou pelo menu, começa do
// topo. Só restaura depois que `pronto` (dados já carregados) fica verdadeiro, senão rolaria
// pra um ponto que ainda não existe na tela vazia/"Carregando...".
export function useRolagemPersistente(chave, pronto) {
  const tipoNavegacao = useNavigationType();
  const restaurou = useRef(false);

  useEffect(() => {
    if (!pronto || restaurou.current) return;
    restaurou.current = true;
    if (tipoNavegacao !== 'POP') return;
    let y = 0;
    try {
      y = Number(sessionStorage.getItem(chave) || 0);
    } catch {
      y = 0;
    }
    if (y > 0) requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(0, y)));
  }, [chave, pronto, tipoNavegacao]);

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
