import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import './index.css'
import App from './App.jsx'
import { ThemeProvider } from './lib/theme.jsx'
import AuthGate from './components/AuthGate.jsx'
import { tentarRecarregarUmaVez } from './lib/versao.js'

// Depois que uma versão nova é publicada, um arquivo de página (lazy()) que quem já está com
// o site aberto tenta buscar pode não existir mais no servidor — o Vite avisa disso pelo
// evento "vite:preloadError". Recarrega sozinho uma vez (ver lib/versao.js); se continuar
// falhando (ex: sessionStorage bloqueada), mostra um aviso em vez de deixar a tela em branco —
// sem depender do React, porque esse erro pode acontecer antes da página terminar de montar.
window.addEventListener('vite:preloadError', (evento) => {
  evento.preventDefault();
  if (tentarRecarregarUmaVez()) return;
  const raiz = document.getElementById('root');
  if (raiz) {
    raiz.innerHTML = `
      <div style="display:flex;min-height:100vh;flex-direction:column;align-items:center;justify-content:center;gap:16px;background:#f8fafc;padding:16px;text-align:center;font-family:system-ui,sans-serif;">
        <p style="font-size:14px;color:#475569;">Saiu uma versão nova. Atualize a página.</p>
        <button onclick="location.reload()" style="border-radius:8px;background:#dc2626;color:#fff;font-size:14px;font-weight:500;padding:8px 16px;border:none;cursor:pointer;">Atualizar</button>
      </div>`;
  }
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ThemeProvider>
      <AuthGate>
        <HashRouter>
          <App />
        </HashRouter>
      </AuthGate>
    </ThemeProvider>
  </StrictMode>,
)
