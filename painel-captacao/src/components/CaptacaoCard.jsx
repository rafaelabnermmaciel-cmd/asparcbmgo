import { useState } from 'react';
import { Link } from 'react-router-dom';
import { LuPencil, LuTrash2, LuChevronDown, LuChevronUp } from 'react-icons/lu';
import { fmtR, statusBadgeClass, btnDanger, SeiBadge, EdicaoCaptacao } from './CaptacaoForm.jsx';
import { LinhaDoTempo, MudarEtapaBotao, AlertaParado } from './CaptacaoTimeline.jsx';

// Cartão único de captação, reaproveitado em todas as telas que mostram uma captação (ficha do
// parlamentar, Adicionar andamento, Destinações) — mesmo cabeçalho, mesmo "Mudar etapa" sempre
// visível no topo, mesma linha do tempo quando expandido. "Todos os anos têm o mesmo cartão, a
// mesma linha do tempo e os mesmos botões" (ver pedido).
export default function CaptacaoCard({
  captacao: c,
  eventos, addEvento, updateEvento, removeEvento,
  updateCaptacao, removeCaptacao,
  quarteis, militares, parlamentares, stakeholders, captacoes, addStakeholder,
  quartelFixoId,
  mostrarParlamentar = true,
  linkFichaTo,
  domId,
  destaque = false,
  abertaInicial = false,
  esfera,
  entregas,
}) {
  const entregaLigada = entregas?.find((e) => e.captacao_id === c.id);
  const [aberta, setAberta] = useState(abertaInicial);
  const [editando, setEditando] = useState(false);

  const quemOuOrgao = c.origem === 'Ministerial' ? c.orgao || 'Órgão não informado' : c.parlamentarNome;

  async function excluir() {
    if (!confirm(`Excluir a captação "${c.objeto}"? Essa ação não pode ser desfeita.`)) return;
    try {
      await removeCaptacao(c.id);
    } catch (err) {
      alert(err.message || 'Falha ao excluir. Tente novamente.');
    }
  }

  return (
    <div id={domId} className={`rounded-xl border border-slate-100 transition dark:border-slate-800 ${destaque ? 'ring-2 ring-red-400 ring-offset-2 dark:ring-offset-slate-950' : ''}`}>
      <div className="flex w-full flex-wrap items-start justify-between gap-2 p-3">
        <button type="button" onClick={() => { setAberta((v) => !v); setEditando(false); }} className="min-w-0 flex-1 text-left">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
            {c.objeto} <span className="font-normal text-slate-400">· {c.municipio || c.quartelNome || '—'}</span>
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {mostrarParlamentar && <>{quemOuOrgao} · </>}
            {c.quartelNome ? `${c.quartelNome} · ` : ''}
            {c.origem === 'Ministerial'
              ? (c.valorPrevisto ? `${fmtR(c.valorPrevisto)}${/estimad/i.test(c.observacoes || '') ? ' (valor estimado)' : ''}` : 'Valor a informar')
              : (c.valorPrevisto ? `${fmtR(c.valorPrevisto)} previsto` : 'sem valor definido ainda')}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-medium ${statusBadgeClass(c.status)}`}>{c.status}</span>
            {c.origem === 'Ministerial' && <span className="inline-block rounded-full border border-indigo-200 px-2 py-0.5 text-[11px] font-medium text-indigo-600 dark:border-indigo-800 dark:text-indigo-400">Ministerial</span>}
            {c.contingenciado && <span className="inline-block rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:bg-amber-500/10 dark:text-amber-400">Contingenciado</span>}
            <SeiBadge processoSei={c.processoSei} />
            <AlertaParado captacao={c} eventos={eventos} />
          </div>
        </button>
        <div className="flex shrink-0 items-center gap-1.5">
          <MudarEtapaBotao compact captacao={c} onMudarStatus={(status) => updateCaptacao(c.id, { status })} addEvento={addEvento} />
          <button type="button" onClick={() => setAberta((v) => !v)} className="text-slate-400">
            {aberta ? <LuChevronUp className="h-4 w-4" /> : <LuChevronDown className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {aberta && (
        <div className="border-t border-slate-100 p-3 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-3">
            {linkFichaTo && (
              <Link to={linkFichaTo} className="text-xs font-medium text-red-600 hover:underline">Ver na ficha do parlamentar →</Link>
            )}
            {entregaLigada && esfera && (
              <Link to={`/${esfera}/entregas?busca=${encodeURIComponent(entregaLigada.prefixo || entregaLigada.objeto || '')}`} className="text-xs font-medium text-red-600 hover:underline">Ver entrega →</Link>
            )}
          </div>
          {editando ? (
            <EdicaoCaptacao
              captacao={c}
              quarteis={quarteis}
              militares={militares}
              parlamentares={parlamentares}
              stakeholders={stakeholders}
              captacoes={captacoes}
              quartelFixoId={quartelFixoId}
              onCancelar={() => setEditando(false)}
              onSalvar={async (payload) => { await updateCaptacao(c.id, payload); setEditando(false); }}
            />
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {c.responsavel && <InfoMini label="Responsável" value={c.responsavel} />}
                {c.stakeholder && <InfoMini label="Stakeholder / contato-chave" value={c.stakeholder} />}
                {c.observacoes && <InfoMini label="Descrição" value={c.observacoes} />}
              </div>
              <div className="mt-3 flex gap-2">
                <button type="button" onClick={() => setEditando(true)} className="flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-500 hover:border-red-300 hover:text-red-600 dark:border-slate-700 dark:text-slate-400">
                  <LuPencil className="h-3 w-3" /> Editar
                </button>
                <button type="button" onClick={excluir} className={`flex items-center gap-1 ${btnDanger}`}>
                  <LuTrash2 className="h-3 w-3" /> Excluir
                </button>
              </div>
              <LinhaDoTempo
                captacao={c}
                eventos={eventos}
                addEvento={addEvento}
                updateEvento={updateEvento}
                removeEvento={removeEvento}
                onMudarStatus={(status) => updateCaptacao(c.id, { status })}
                parlamentares={parlamentares}
                addStakeholder={addStakeholder}
              />
            </>
          )}
        </div>
      )}
    </div>
  );
}

function InfoMini({ label, value }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">{label}</p>
      <p className="mt-1 break-words text-sm font-medium text-slate-700 dark:text-slate-200">{value}</p>
    </div>
  );
}
