import { useState } from 'react';
import { NavLink, Link } from 'react-router-dom';
import { LuEllipsis, LuArrowLeftRight, LuX } from 'react-icons/lu';
import { buildNav } from './Sidebar.jsx';
import { useAuthContext } from '../lib/auth.js';
import { useUsuariosAprovados } from '../lib/data.js';

// No celular o nome não pode quebrar no meio de uma palavra ("Dashboa-rd") — cada item cabe
// numa única linha, por isso os rótulos mais longos (ver MOBILE_LABEL abaixo) ganham uma
// versão curta só pra essa barra.
const MOBILE_LABEL = {
  Dashboard: 'Início',
  Agenda: 'Agenda',
  Parlamentares: 'Parlamento',
  Stakeholders: 'Stakeholder',
  Destinações: 'Destinações',
  Entregas: 'Entregas',
  'Cadastrar primeiro contato': 'Cadastrar',
  'Adicionar andamento': 'Andamento',
  'Acesso restrito': 'Acesso',
};

function ItemNav({ to, label, icon: Icon, end, onClick, badge }) {
  return (
    <NavLink
      to={to}
      end={end}
      onClick={onClick}
      className={({ isActive }) =>
        `relative flex min-w-0 flex-1 flex-col items-center gap-0.5 px-0.5 py-2.5 text-center text-[10px] font-medium leading-tight transition ${
          isActive ? 'text-red-600 dark:text-red-400' : 'text-slate-500 dark:text-slate-500'
        }`
      }
    >
      <span className="relative">
        <Icon className="h-5 w-5 shrink-0" />
        {badge > 0 && <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-500 px-0.5 text-[9px] font-semibold text-white">{badge}</span>}
      </span>
      <span className="w-full whitespace-nowrap text-[9.5px]">{MOBILE_LABEL[label] || label}</span>
    </NavLink>
  );
}

const PRINCIPAIS_NA_BARRA = 4;

// Só os 4 primeiros itens ficam fixos na barra — o resto entra atrás de "Mais", num painel
// que sobe de baixo, pra nenhum rótulo quebrar no meio da palavra (ver item 2 do pedido).
export default function MobileNav({ esfera }) {
  const { tipo } = useAuthContext();
  const [abertoMais, setAbertoMais] = useState(false);
  const { usuarios } = useUsuariosAprovados();
  const pendentes = tipo === 'assessoria' ? usuarios.filter((u) => !u.aprovado && !u.recusado).length : 0;
  const itens = buildNav(esfera, tipo, pendentes);
  // Barra: Início, Agenda, Parlamento, Destinações — o resto fica em "Mais", na mesma ordem
  // (ver item 2 do pedido). Quem não é assessoria não tem Agenda na lista, então a barra desliza
  // pros 4 seguintes sozinha.
  const principais = itens.slice(0, PRINCIPAIS_NA_BARRA);
  const resto = itens.slice(PRINCIPAIS_NA_BARRA);

  return (
    <>
      {abertoMais && (
        <div className="fixed inset-0 z-40 bg-black/30 lg:hidden" onClick={() => setAbertoMais(false)}>
          <div
            className="absolute inset-x-0 bottom-[calc(60px+env(safe-area-inset-bottom))] rounded-t-2xl border-t border-slate-200 bg-white p-2 shadow-xl dark:border-slate-800 dark:bg-slate-950"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-1 flex items-center justify-between px-2 py-1">
              <span className="text-xs font-semibold text-slate-500">Mais</span>
              <button type="button" onClick={() => setAbertoMais(false)} className="text-slate-400"><LuX className="h-4 w-4" /></button>
            </div>
            {resto.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => { item.onClick?.(); setAbertoMais(false); }}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium ${isActive ? 'bg-red-600 text-white' : 'text-slate-600 dark:text-slate-300'}`
                }
              >
                <item.icon className="h-[18px] w-[18px] shrink-0" /> <span className="flex-1">{item.label}</span>
                {item.badge > 0 && <span className="flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-amber-500 px-1 text-[11px] font-semibold text-white">{item.badge}</span>}
              </NavLink>
            ))}
            <Link to="/" onClick={() => setAbertoMais(false)} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-300">
              <LuArrowLeftRight className="h-[18px] w-[18px] shrink-0" /> Trocar esfera
            </Link>
          </div>
        </div>
      )}
      <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden dark:border-slate-800 dark:bg-slate-950/95 print:hidden">
        {principais.map((item) => (
          <ItemNav key={item.to} {...item} />
        ))}
        {resto.length > 0 && (
          <button
            type="button"
            onClick={() => setAbertoMais((v) => !v)}
            className={`flex min-w-0 flex-1 flex-col items-center gap-0.5 px-0.5 py-2.5 text-center text-[10px] font-medium leading-tight transition ${abertoMais ? 'text-red-600 dark:text-red-400' : 'text-slate-500 dark:text-slate-500'}`}
          >
            <LuEllipsis className="h-5 w-5 shrink-0" />
            <span className="w-full whitespace-nowrap text-[9.5px]">Mais</span>
          </button>
        )}
      </nav>
    </>
  );
}
