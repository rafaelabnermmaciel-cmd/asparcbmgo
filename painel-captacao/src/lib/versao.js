// Depois que uma nova versão do site é publicada, quem já estava com a página aberta tem os
// arquivos antigos (hash do build anterior) na memória — clicar em outra página tenta buscar um
// arquivo que não existe mais no servidor e quebra o carregamento (erro do React.lazy() ou o
// evento "vite:preloadError" do Vite). Recarrega a página sozinho, uma vez só (a flag na
// sessionStorage evita ficar recarregando em loop se o problema continuar), e quem chamar isso
// decide o que mostrar se já tiver tentado antes.
const CHAVE = 'painel-captacao:recarregou-por-erro-de-carregamento';

export function tentarRecarregarUmaVez() {
  try {
    if (sessionStorage.getItem(CHAVE)) return false;
    sessionStorage.setItem(CHAVE, '1');
  } catch {
    return false; // sessionStorage bloqueada (ex: aba anônima) — não arrisca loop, só avisa
  }
  window.location.reload();
  return true;
}
