import { Suspense, lazy } from 'react';
import { Routes, Route } from 'react-router-dom';
import { LuTriangleAlert } from 'react-icons/lu';
import EsferaLayout from './components/EsferaLayout.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import { ToastHost } from './components/Toast.jsx';
import { ConfirmHost } from './components/ConfirmDialog.jsx';
import { AvisoColchetesHost } from './components/AvisoColchetes.jsx';
import { supabaseConfigurado } from './lib/supabase.js';

const SeletorEsfera = lazy(() => import('./pages/SeletorEsfera.jsx'));
const Dashboard = lazy(() => import('./pages/Dashboard.jsx'));
const Parlamentares = lazy(() => import('./pages/Parlamentares.jsx'));
const ParlamentarPerfil = lazy(() => import('./pages/ParlamentarPerfil.jsx'));
const Stakeholders = lazy(() => import('./pages/Stakeholders.jsx'));
const Cadastro = lazy(() => import('./pages/Cadastro.jsx'));
const Andamentos = lazy(() => import('./pages/Andamentos.jsx'));
const Gerenciamento = lazy(() => import('./pages/Gerenciamento.jsx'));
const Destinacoes = lazy(() => import('./pages/Destinacoes.jsx'));
const Entregas = lazy(() => import('./pages/Entregas.jsx'));
const Agenda = lazy(() => import('./pages/Agenda.jsx'));

function AvisoNaoConfigurado() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-16 text-center">
      <LuTriangleAlert className="mx-auto h-10 w-10 text-amber-500" />
      <h1 className="mt-4 text-xl font-semibold text-slate-900 dark:text-white">Site ainda não configurado</h1>
      <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
        Falta preencher a URL e a chave do projeto Supabase em <code className="rounded bg-slate-100 px-1.5 py-0.5 dark:bg-slate-800">src/lib/supabase-config.js</code>.
        Siga o passo a passo em <code className="rounded bg-slate-100 px-1.5 py-0.5 dark:bg-slate-800">SETUP.md</code>.
      </p>
    </div>
  );
}

export default function App() {
  if (!supabaseConfigurado) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
        <AvisoNaoConfigurado />
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <Suspense fallback={null}>
        <Routes>
          <Route path="/" element={<SeletorEsfera />} />
          <Route path="/:esfera" element={<EsferaLayout />}>
            <Route index element={<Dashboard />} />
            <Route path="parlamentares" element={<Parlamentares />} />
            <Route path="parlamentares/:casa/:id" element={<ParlamentarPerfil />} />
            <Route path="stakeholders" element={<Stakeholders />} />
            <Route path="cadastro" element={<Cadastro />} />
            <Route path="andamentos" element={<Andamentos />} />
            <Route path="destinacoes" element={<Destinacoes />} />
            <Route path="entregas" element={<Entregas />} />
            <Route path="agenda" element={<Agenda />} />
            <Route path="gerenciamento" element={<Gerenciamento />} />
          </Route>
        </Routes>
      </Suspense>
      <ToastHost />
      <ConfirmHost />
      <AvisoColchetesHost />
    </ErrorBoundary>
  );
}
