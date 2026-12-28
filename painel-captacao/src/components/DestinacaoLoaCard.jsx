import { useState } from 'react';
import { Link } from 'react-router-dom';
import { LuArrowUpRight, LuArrowRightLeft } from 'react-icons/lu';
import { fmtR, inputClass, labelClass, btnGhost, statusBadgeClass } from './CaptacaoForm.jsx';
import { ETAPAS_CAPTACAO, ETAPA_ARQUIVADO } from '../lib/data.js';

// Cartão de uma destinação de emenda (LOA) — usado no perfil do parlamentar (sem nome, já que
// a página inteira já é dele, sem link — são sempre destinações de 2026, sem linha do tempo
// própria) e na página de panorama geral (com nome + link pra ficha, na captação/destinação
// certa). Visual propositalmente simples: parlamentar, objeto, valor e um comentário só.
// `onMudarEstagio`: só pra destinações de verdade (não captação) — permite mudar a etapa direto
// aqui, já que elas não têm linha do tempo própria com "Mudar etapa".
export default function DestinacaoLoaCard({ destinacao: d, esfera, parlamentar, linkId, onMudarEstagio }) {
  const [trocando, setTrocando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [casa, id] = (parlamentar ? `${parlamentar.casa}:${parlamentar.id}` : '').split(':');
  // "?destinacao=<linkId>" avisa a ficha do parlamentar pra rolar sozinha até o cartão certo
  // (e abrir a linha do tempo, se for uma captação) — ver ParlamentarPerfil.jsx.
  const linkFicha = parlamentar && casa && id ? `/${esfera}/parlamentares/${casa}/${id}${linkId ? `?destinacao=${linkId}` : ''}` : null;
  const estagioAtual = d.estagio || '';

  async function mudar(novoEstagio) {
    setSalvando(true);
    try {
      await onMudarEstagio(novoEstagio);
      setTrocando(false);
    } catch (err) {
      alert(err.message || 'Falha ao mudar a etapa. Tente novamente.');
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          {parlamentar && linkFicha && (
            <Link to={linkFicha} className="text-sm font-semibold text-slate-900 hover:text-red-600 dark:text-white">
              {parlamentar.nome}
            </Link>
          )}
          <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
            {d.objeto || 'Sem objeto definido'} {d.municipio && <span className="font-normal text-slate-400">· {d.municipio}</span>}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {d.valor ? fmtR(d.valor) : 'Sem valor definido'} <span className="text-slate-300">· LOA {d.ano_loa}</span>
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
          {estagioAtual && <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${statusBadgeClass(estagioAtual)}`}>{estagioAtual}</span>}
          {d.contingenciado && <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-700 dark:bg-amber-500/10 dark:text-amber-400">Contingenciado</span>}
        </div>
      </div>
      {d.observacoes && <p className="mt-2 text-xs text-slate-500">{d.observacoes}</p>}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {linkFicha && (
          <Link to={linkFicha} className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:underline">
            Ver na ficha do parlamentar <LuArrowUpRight className="h-3 w-3" />
          </Link>
        )}
        {onMudarEstagio && (
          <button type="button" onClick={() => setTrocando((v) => !v)} className={`ml-auto flex items-center gap-1 ${btnGhost}`}>
            <LuArrowRightLeft className="h-3 w-3" /> Mudar etapa
          </button>
        )}
      </div>
      {trocando && (
        <div className="mt-2 flex flex-wrap gap-1.5 rounded-lg bg-slate-50 p-2 dark:bg-slate-800/60">
          {[...ETAPAS_CAPTACAO.map((e) => e.valor), ETAPA_ARQUIVADO].filter((v) => v !== estagioAtual).map((v) => (
            <button key={v} type="button" disabled={salvando} onClick={() => mudar(v)} className={`rounded-full px-2.5 py-1 text-[11px] font-medium hover:opacity-80 ${statusBadgeClass(v)}`}>
              {v}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
