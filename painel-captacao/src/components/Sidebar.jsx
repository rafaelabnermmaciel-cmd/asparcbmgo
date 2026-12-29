import { NavLink, Link } from 'react-router-dom';
import { LuHouse, LuLandmark, LuUsers, LuClipboardPlus, LuClock, LuTruck, LuSettings, LuArrowLeftRight, LuLogOut, LuBanknote, LuCalendarDays } from 'react-icons/lu';
import { useAuthContext } from '../lib/auth.js';
import { useQuarteis, useUsuariosAprovados } from '../lib/data.js';
import { limparFiltrosDoMenu } from '../lib/persistencia.js';
import ThemeToggle from './ThemeToggle.jsx';
import brasaoCbmgo from '../assets/brasao-aspar.png';

const TITULO_ESFERA = {
  federal: 'Captação Federal',
  estadual: 'Captação Estadual',
};

// "Acesso restrito" (quartéis/militares/aprovação de contas) é dado global, administrado só
// pela assessoria parlamentar — um militar nem vê o link no menu (a página em si também se
// protege, ver Gerenciamento.jsx, caso alguém digite a URL direto).
// Ordem pedida: Dashboard, Agenda (só assessoria), Parlamentares, Destinações, Entregas,
// Stakeholders, Cadastrar primeiro contato, Adicionar andamento, Acesso restrito.
export function buildNav(esfera, tipo, pendentes = 0) {
  const base = `/${esfera}`;
  const itens = [
    { to: base, label: 'Dashboard', icon: LuHouse, end: true },
  ];
  if (tipo === 'assessoria') itens.push({ to: `${base}/agenda`, label: 'Agenda', icon: LuCalendarDays });
  itens.push(
    { to: `${base}/parlamentares`, label: 'Parlamentares', mobileLabel: 'Parlamento', icon: LuLandmark },
    { to: `${base}/destinacoes`, label: 'Destinações', icon: LuBanknote, onClick: () => limparFiltrosDoMenu(`filtros:destinacoes:${esfera}`) },
  );
  // Entregas, assessores e comissões (dentro da ficha do parlamentar) são só da assessoria
  // parlamentar — o militar não vê (ver item 6 do pedido).
  if (tipo === 'assessoria') itens.push({ to: `${base}/entregas`, label: 'Entregas', icon: LuTruck });
  itens.push(
    { to: `${base}/stakeholders`, label: 'Stakeholders', icon: LuUsers },
    { to: `${base}/cadastro`, label: 'Cadastrar primeiro contato', mobileLabel: 'Cadastrar', icon: LuClipboardPlus },
    { to: `${base}/andamentos`, label: 'Adicionar andamento', mobileLabel: 'Andamento', icon: LuClock },
  );
  if (tipo === 'assessoria') itens.push({ to: `${base}/gerenciamento`, label: 'Acesso restrito', icon: LuSettings, badge: pendentes > 0 ? pendentes : null });
  return itens;
}

function NavItem({ to, label, icon: Icon, end, onClick, badge }) {
  return (
    <NavLink
      to={to}
      end={end}
      onClick={onClick}
      className={({ isActive }) =>
        `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
          isActive
            ? 'bg-red-600 text-white shadow-sm shadow-red-600/20'
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-white'
        }`
      }
    >
      <Icon className="h-[18px] w-[18px] shrink-0" />
      <span className="flex-1">{label}</span>
      {badge > 0 && <span className="flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-amber-500 px-1 text-[11px] font-semibold text-white">{badge}</span>}
    </NavLink>
  );
}

export default function Sidebar({ esfera }) {
  const { email, nome, tipo, quartelId, sair } = useAuthContext();
  const { quarteis } = useQuarteis();
  // Quantas contas esperam aprovação — mostrado como bolinha no "Acesso restrito" (ver item 7
  // do pedido). Só a assessoria vê o link, então só ela precisa desse número.
  const { usuarios } = useUsuariosAprovados();
  const pendentes = tipo === 'assessoria' ? usuarios.filter((u) => !u.aprovado && !u.recusado).length : 0;
  const quartel = quarteis.find((q) => q.id === quartelId);

  return (
    <aside className="sticky top-0 hidden h-screen w-72 shrink-0 flex-col overflow-y-auto border-r border-slate-200 bg-white/80 px-4 py-6 backdrop-blur lg:flex dark:border-slate-800 dark:bg-slate-950/80 print:hidden">
      <div className="mb-8 flex items-center gap-2.5 px-2">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0f1f3d]">
          <img src={brasaoCbmgo} alt="Brasão da ASPAR" className="h-9 w-9 object-contain" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold leading-tight text-slate-900 dark:text-white">{TITULO_ESFERA[esfera] || 'Captação'} - CBMGO</p>
          <p className="text-[11px] text-slate-400">Quartéis · Goiás</p>
        </div>
      </div>
      <Link to="/" className="mb-5 flex items-center gap-1.5 px-2 text-xs font-medium text-slate-400 hover:text-red-600 dark:hover:text-red-400">
        <LuArrowLeftRight className="h-3.5 w-3.5" /> Trocar esfera
      </Link>
      <nav className="flex flex-1 flex-col gap-1">
        {buildNav(esfera, tipo, pendentes).map((item) => (
          <NavItem key={item.to} {...item} />
        ))}
      </nav>
      <div className="mt-auto flex flex-col gap-3 px-2">
        <ThemeToggle />
        <div className="rounded-xl border border-slate-100 p-2.5 text-xs dark:border-slate-800">
          <p className="truncate font-medium text-slate-700 dark:text-slate-200">{nome || email}</p>
          <p className="truncate text-slate-400">{tipo === 'assessoria' ? 'Assessoria parlamentar' : quartel?.nome || 'Militar'}</p>
          <button type="button" onClick={sair} className="mt-1.5 flex items-center gap-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400">
            <LuLogOut className="h-3 w-3" /> Sair
          </button>
        </div>
      </div>
    </aside>
  );
}
