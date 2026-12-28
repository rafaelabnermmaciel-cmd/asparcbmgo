import { Component } from 'react';
import { tentarRecarregarUmaVez } from '../lib/versao.js';

// Pega qualquer erro de carregamento de uma página (lazy()) que aconteça durante a navegação —
// o caso mais comum é alguém com o site aberto numa aba, sai uma versão nova, e o arquivo da
// página antiga já não existe mais no servidor. Recarrega sozinho uma vez (ver lib/versao.js);
// se mesmo assim continuar falhando, mostra um aviso em vez de deixar a tela em branco.
export default class ErrorBoundary extends Component {
  state = { falhou: false };

  static getDerivedStateFromError() {
    return { falhou: true };
  }

  componentDidCatch() {
    tentarRecarregarUmaVez();
  }

  render() {
    if (this.state.falhou) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-50 px-4 text-center dark:bg-slate-950">
          <p className="text-sm text-slate-600 dark:text-slate-300">Saiu uma versão nova. Atualize a página.</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-red-700"
          >
            Atualizar
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
