import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useParlamentaresGO, useStakeholders, filtrarStakeholdersPorEsfera, normalizarBusca } from '../lib/data.js';
import ScrollReveal from '../components/ScrollReveal.jsx';
import EmptyState from '../components/EmptyState.jsx';
import { inputClassAuto } from '../components/CaptacaoForm.jsx';
import { formatarTelefone, BotoesTelefone } from '../components/Telefone.jsx';
import InfoDica from '../components/InfoDica.jsx';

// Aba só de consulta — o cadastro de um stakeholder novo acontece direto em "Cadastrar
// primeiro contato" ou em "Adicionar andamento" (botão "+ Novo stakeholder" perto do campo de
// stakeholder), pra não precisar sair do que já está fazendo. Aqui só lista quem já existe.
export default function Stakeholders() {
  const { esfera } = useParams();
  const { parlamentares } = useParlamentaresGO();
  const { stakeholders: todosStakeholders } = useStakeholders();
  const stakeholders = useMemo(() => filtrarStakeholdersPorEsfera(todosStakeholders, parlamentares, esfera), [todosStakeholders, parlamentares, esfera]);

  const [busca, setBusca] = useState('');
  const [filtroParlamentar, setFiltroParlamentar] = useState('');

  function nomesParlamentaresDe(s) {
    return (s.parlamentares_keys || [])
      .map((key) => parlamentares.find((p) => `${p.casa}:${p.id}` === key)?.nome)
      .filter(Boolean)
      .join(', ');
  }

  const parlamentaresComStakeholder = useMemo(() => {
    const chaves = new Set();
    for (const s of stakeholders) (s.parlamentares_keys || []).forEach((k) => chaves.add(k));
    return parlamentares
      .filter((p) => chaves.has(`${p.casa}:${p.id}`))
      .sort((a, b) => (a.nome || '').localeCompare(b.nome || ''));
  }, [stakeholders, parlamentares]);

  const filtrados = useMemo(() => {
    const term = normalizarBusca(busca);
    return stakeholders
      .filter((s) => !filtroParlamentar || (s.parlamentares_keys || []).includes(filtroParlamentar))
      .filter((s) => !term || normalizarBusca([s.nome, s.cargo, s.projeto, s.observacoes, nomesParlamentaresDe(s)].filter(Boolean).join(' ')).includes(term));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stakeholders, busca, filtroParlamentar]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 pb-24 sm:px-6 lg:px-10 lg:pb-8">
      <ScrollReveal>
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Stakeholders</h1>
        <p className="mt-1 flex items-center gap-1 text-sm text-slate-400">
          Pessoas (ex: um prefeito) que articulam com um ou mais parlamentares ao mesmo tempo.
          <InfoDica>
            O cadastro de um novo stakeholder é feito direto em "Cadastrar primeiro contato" ou em "Adicionar andamento" — aqui é só pra consultar quem já está cadastrado.
          </InfoDica>
        </p>
      </ScrollReveal>

      <ScrollReveal delay={0.03} className="mt-5 flex flex-wrap items-center gap-2">
        <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar stakeholder..." className={`${inputClassAuto} min-w-[180px] flex-1`} />
        <select className={inputClassAuto} value={filtroParlamentar} onChange={(e) => setFiltroParlamentar(e.target.value)}>
          <option value="">Todos os parlamentares</option>
          {parlamentaresComStakeholder.map((p) => (
            <option key={`${p.casa}:${p.id}`} value={`${p.casa}:${p.id}`}>{p.nome}</option>
          ))}
        </select>
      </ScrollReveal>

      <ScrollReveal delay={0.06} className="mt-5">
        {filtrados.length ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {filtrados.map((s) => (
              <div key={s.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{s.nome}{s.cargo ? <span className="font-normal text-slate-400"> · {s.cargo}</span> : ''}</p>
                <p className="mt-0.5 text-xs text-slate-500">Vinculado a: {nomesParlamentaresDe(s) || '—'}</p>
                {s.projeto && <p className="mt-0.5 text-xs text-slate-400">Projeto: {s.projeto}</p>}
                {s.telefone && (
                  <div className="mt-1.5 flex items-center gap-2">
                    <span className="text-xs text-slate-500">{formatarTelefone(s.telefone)}</span>
                    <BotoesTelefone telefone={s.telefone} />
                  </div>
                )}
                {s.observacoes && <p className="mt-1 text-xs text-slate-400">{s.observacoes}</p>}
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title="Nenhum stakeholder encontrado" description='Ajuste a busca ou o filtro, ou cadastre pela aba "Cadastrar primeiro contato" ou "Adicionar andamento".' />
        )}
      </ScrollReveal>
    </div>
  );
}
