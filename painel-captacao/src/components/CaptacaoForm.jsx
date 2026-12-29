import { useEffect, useMemo, useRef, useState } from 'react';
import { LuTriangleAlert } from 'react-icons/lu';
import { CriarStakeholderInline } from './StakeholderForm.jsx';
import FileField from './FileField.jsx';
import CampoTextoBase from './CampoTextoBase.jsx';
import { avisarColchetes } from './AvisoColchetes.jsx';
import { ETAPAS_CAPTACAO, ETAPA_ARQUIVADO, corEtapaCaptacao, anosLoaDisponiveis, fichasComEsseNome, resolverFichaPorAno, normalizarBusca } from '../lib/data.js';
import { TEMPLATE_DESTINACAO, preencherTemplate, valoresDaFichaFormulario, verificarAntesDeSalvar } from '../lib/textoBase.js';

export const inputClass =
  'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none transition focus:border-red-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200';
// Mesma coisa, sem w-full — pra filtros que devem caber na largura do próprio conteúdo e ficar
// lado a lado numa linha só (ver item 1 do pedido).
export const inputClassAuto = inputClass.replace('w-full ', '');
export const labelClass = 'text-[11px] font-medium uppercase tracking-wide text-slate-400';
// Pílula em todo botão do site, no computador e no celular (ver "regra geral" do pedido).
export const btnPrimary = 'rounded-full bg-red-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-red-700 disabled:opacity-50';
export const btnGhost =
  'rounded-full border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:border-red-300 hover:text-red-600 dark:border-slate-700 dark:text-slate-300';
export const btnDanger =
  'rounded-full border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 transition hover:bg-red-50 dark:border-red-900 dark:hover:bg-red-950/30';

export function fmtR(v) {
  return (v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
}

// Valor compacto em padrão brasileiro: "R$ 49,4 mi", "R$ 600 mil" — nunca "R$49.4Mi".
export function fmtRCompact(v) {
  if (!v) return 'R$ 0';
  if (v >= 1e6) return `R$ ${(v / 1e6).toFixed(1).replace('.', ',')} mi`;
  if (v >= 1e3) return `R$ ${Math.round(v / 1e3)} mil`;
  return fmtR(v);
}

// Mesma coisa, mas com duas casas — só pro número de destaque "Total efetivamente captado" e
// sua divisão Parlamentar/Ministerial, pra soma das partes sempre bater com o total exibido
// (ver item 6 do pedido).
export function fmtRCompact2(v) {
  if (!v) return 'R$ 0';
  if (v >= 1e6) return `R$ ${(v / 1e6).toFixed(2).replace('.', ',')} mi`;
  if (v >= 1e3) return `R$ ${(v / 1e3).toFixed(2).replace('.', ',')} mil`;
  return fmtR(v);
}

// Botão "copiar" reaproveitado em qualquer campo copiável (telefone, processo SEI...). `claro`
// é pra quando o fundo em volta é escuro (ex: cartão de destinação ministerial).
export function CopyButton({ value, claro }) {
  const [copiado, setCopiado] = useState(false);
  if (!value) return null;
  return (
    <button
      type="button"
      onClick={() => { navigator.clipboard?.writeText(value); setCopiado(true); setTimeout(() => setCopiado(false), 1500); }}
      className={`ml-1.5 rounded px-1 text-[10px] font-medium ${claro ? 'text-cyan-300 hover:bg-white/10' : 'text-red-500 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-500/10'}`}
    >
      {copiado ? '✓ copiado' : 'copiar'}
    </button>
  );
}

// "SEI nº ..." com botão de copiar — usado no cartão de captação e no de entrega. Não aparece
// quando vazio. Na lista fechada da destinação, se não tiver SEI, mostra o contrato (ver item 5
// do pedido).
export function SeiBadge({ processoSei, contrato, claro }) {
  if (!processoSei && !contrato) return null;
  const rotulo = processoSei ? `SEI nº ${processoSei}` : `Contrato nº ${contrato}`;
  const valor = processoSei || contrato;
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${claro ? 'border-blue-300/60 text-blue-100' : 'border-slate-200 text-slate-500 dark:border-slate-700 dark:text-slate-400'}`}>
      {rotulo}<CopyButton value={valor} claro={claro} />
    </span>
  );
}

// Uma cor por etapa em todo o site — badge, régua (CaptacaoTimeline.jsx) e cartão de valor do
// Dashboard usam esta MESMA tabela (puxada de ETAPAS_CAPTACAO/corEtapaCaptacao em lib/data.js),
// pra "Em articulação" nunca aparecer vermelho numa aba e roxo em outra (ver item 23 do
// pedido). Vermelho fica só pro botão principal e alerta.
export const CORES_BADGE_ETAPA = {
  slate: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  orange: 'bg-orange-50 text-orange-700 dark:bg-orange-500/10 dark:text-orange-300',
  purple: 'bg-purple-50 text-purple-700 dark:bg-purple-500/10 dark:text-purple-300',
  emerald: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300',
};

export function statusBadgeClass(status) {
  if (status === 'Arquivado') return 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400';
  return CORES_BADGE_ETAPA[corEtapaCaptacao(status)];
}

function nomeMilitar(m) {
  return `${m.posto} ${m.nome}`.trim();
}

// Ordem de antiguidade do CBMGO, do mais graduado pro menos graduado — os postos batem
// exatamente com os usados no Almanaque (ver supabase/schema.sql). Quem não está nessa lista
// (não deveria acontecer) fica no fim.
const ORDEM_POSTOS = [
  'Cel', 'TC', 'Maj', 'Cap', '1º Ten', '2º Ten', 'Cad 3º Ano',
  'ST', '1º Sgt', '2º Sgt', '3º Sgt', 'Cb', 'Sd 1ª Classe', 'Sd 2ª Classe',
];

function compararPorAntiguidade(a, b) {
  const ia = ORDEM_POSTOS.indexOf(a.posto);
  const ib = ORDEM_POSTOS.indexOf(b.posto);
  const posA = ia === -1 ? ORDEM_POSTOS.length : ia;
  const posB = ib === -1 ? ORDEM_POSTOS.length : ib;
  if (posA !== posB) return posA - posB;
  return a.nome.localeCompare(b.nome);
}

export const VAZIO_CAPTACAO = {
  origem: 'Parlamentar',
  orgao: '',
  anoLoa: '',
  status: 'Em articulação',
  quartelId: '',
  municipio: '',
  responsavel: '',
  stakeholder: '',
  parlamentarNome: '',
  parlamentarKey: '',
  objeto: '',
  valorPrevisto: '',
  processoSei: '',
  contrato: '',
  pncp: '',
  documentoValor: '',
  contingenciado: false,
  observacoes: '', // "Descrição" no formulário (nome do campo mantido por compatibilidade)
  observacoesTocada: false,
};

function parlamentarKeyDe(p) {
  return `${p.casa}:${p.id}`;
}

// Campo de texto com busca simples: ao clicar aparecem todos os nomes, ao digitar a lista
// filtra, e dá pra digitar um nome que não esteja nela (ex: alguém fora do Almanaque).
function ComboboxTexto({ valor, onChange, opcoes, placeholder }) {
  const [aberto, setAberto] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    function aoClicarFora(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) setAberto(false);
    }
    document.addEventListener('mousedown', aoClicarFora);
    return () => document.removeEventListener('mousedown', aoClicarFora);
  }, []);

  const filtradas = useMemo(() => {
    const termo = normalizarBusca(valor);
    return termo ? opcoes.filter((o) => normalizarBusca(o).includes(termo)) : opcoes;
  }, [valor, opcoes]);

  return (
    <div className="relative" ref={containerRef}>
      <input
        className={inputClass}
        value={valor}
        onChange={(e) => { onChange(e.target.value); setAberto(true); }}
        onFocus={() => setAberto(true)}
        placeholder={placeholder}
        autoComplete="off"
      />
      {aberto && filtradas.length > 0 && (
        <div className="absolute z-10 mt-1 max-h-56 w-full overflow-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-900">
          {filtradas.map((nome, i) => (
            <button
              key={`${nome}-${i}`}
              type="button"
              onClick={() => { onChange(nome); setAberto(false); }}
              className="block w-full truncate px-3 py-1.5 text-left text-sm text-slate-700 hover:bg-red-50 dark:text-slate-200 dark:hover:bg-red-500/10"
            >
              {nome}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// Grade de campos compartilhada entre o formulário de novo cadastro (Cadastro.jsx) e a edição
// inline de um já existente (aqui mesmo, e também no perfil do parlamentar) — só o que envolve
// anexos/envio fica de fora daqui (cada chamador cuida disso).
// `quartelFixoId`: quando quem está cadastrando é militar, o quartel já vem travado no dele —
// o campo aparece preenchido e desabilitado em vez de uma lista pra escolher (a RLS também
// rejeitaria um quartel diferente do dele, ver supabase/schema.sql).
export function CamposCaptacao({ valores, onChange, quarteis, militares, parlamentares, stakeholders, captacoes, addStakeholder, quartelFixoId, statusFixo }) {
  // Rótulo com cargo/casa quando dois parlamentares dividem o mesmo nome (ex: Gustavo Gayer
  // deputado e senador) — pra nunca gravar pelo nome sozinho, sempre pela chave certa.
  const opcoesParlamentares = useMemo(() => {
    const porNome = new Map();
    parlamentares.forEach((p) => porNome.set(p.nome, (porNome.get(p.nome) || 0) + 1));
    return parlamentares
      .map((p) => ({ key: parlamentarKeyDe(p), label: porNome.get(p.nome) > 1 ? `${p.nome} (${p.cargo})` : p.nome, nome: p.nome }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [parlamentares]);

  useEffect(() => {
    if (quartelFixoId && valores.quartelId !== quartelFixoId) onChange('quartelId', quartelFixoId);
  }, [quartelFixoId, valores.quartelId, onChange]);

  // Gustavo Gayer (e qualquer outro nome com mais de uma ficha): até a LOA 2027 grava na ficha
  // de deputado, a partir de 2028 na de senador — reavalia sozinho sempre que o ano muda.
  useEffect(() => {
    if (!valores.parlamentarNome) return;
    const fichas = fichasComEsseNome(parlamentares, valores.parlamentarNome);
    if (fichas.length <= 1) return;
    const certa = resolverFichaPorAno(fichas, valores.anoLoa);
    const chaveCerta = parlamentarKeyDe(certa);
    if (chaveCerta !== valores.parlamentarKey) onChange('parlamentarKey', chaveCerta);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valores.anoLoa, valores.parlamentarNome]);

  const anos = useMemo(() => anosLoaDisponiveis(captacoes || []), [captacoes]);

  // Responsável pode ser qualquer militar da plataforma — não só do quartel selecionado, já que
  // quem conduz a articulação nem sempre é lotado no mesmo quartel do cadastro. Ordenado por
  // antiguidade (Coronel primeiro, e assim por diante).
  const nomesMilitares = useMemo(() => militares.slice().sort(compararPorAntiguidade).map(nomeMilitar), [militares]);

  const parlamentarKey = valores.parlamentarKey || null;
  const stakeholdersDoParlamentar = useMemo(
    () => (parlamentarKey ? stakeholders.filter((s) => s.parlamentares_keys?.includes(parlamentarKey)) : []),
    [stakeholders, parlamentarKey]
  );
  const [stakeholderManual, setStakeholderManual] = useState(() => !stakeholdersDoParlamentar.some((s) => s.nome === valores.stakeholder));
  // Ex-deputado/ex-senador: já tem nome gravado mas nenhuma chave (não está mais na bancada
  // atual, não tem ficha pra escolher na lista) — edição abre direto no modo "digitar nome",
  // sem forçar escolher alguém da lista atual (ver correção do pedido).
  const [parlamentarManual, setParlamentarManual] = useState(() => valores.origem !== 'Ministerial' && !valores.parlamentarKey && !!valores.parlamentarNome);

  function selecionarQuartel(e) {
    const id = e.target.value;
    const q = quarteis.find((x) => x.id === id);
    onChange('quartelId', id);
    // Só sugere o município do quartel quando o campo ainda está vazio ou era o sugerido pelo
    // quartel anterior — se a pessoa já tiver digitado algo próprio (ex: "Campos Lindos
    // (Cristalina)"), trocar de quartel não apaga o que ela escreveu.
    if (q && (!valores.municipio || valores.municipio === valores.__municipioSugerido)) {
      onChange('municipio', q.municipio);
      onChange('__municipioSugerido', q.municipio);
    }
  }

  function selecionarParlamentar(e) {
    const key = e.target.value;
    if (key === '__outro__') {
      setParlamentarManual(true);
      onChange('parlamentarKey', '');
      return;
    }
    const p = parlamentares.find((x) => parlamentarKeyDe(x) === key);
    const doParlamentar = key ? stakeholders.filter((s) => s.parlamentares_keys?.includes(key)) : [];
    onChange('parlamentarKey', key);
    onChange('parlamentarNome', p?.nome || '');
    if (doParlamentar.length === 1) {
      setStakeholderManual(false);
      onChange('stakeholder', doParlamentar[0].nome);
    } else {
      setStakeholderManual(doParlamentar.length === 0);
      onChange('stakeholder', '');
    }
  }

  function selecionarStakeholder(e) {
    const valor = e.target.value;
    if (valor === '__outro__') {
      setStakeholderManual(true);
      onChange('stakeholder', '');
    } else {
      onChange('stakeholder', valor);
    }
  }

  return (
    <>
      <div>
        <p className={labelClass}>Origem *</p>
        <div className="flex gap-2">
          {['Parlamentar', 'Ministerial'].map((o) => (
            <button
              key={o}
              type="button"
              onClick={() => onChange('origem', o)}
              className={`rounded-full border px-3 py-1.5 text-xs font-medium ${valores.origem === o ? 'border-red-400 bg-red-50 text-red-700 dark:border-red-700 dark:bg-red-500/10 dark:text-red-300' : 'border-slate-200 text-slate-500 dark:border-slate-700'}`}
            >
              {o === 'Parlamentar' ? 'Captação parlamentar' : 'Captação ministerial'}
            </button>
          ))}
        </div>
      </div>
      <div>
        <p className={labelClass}>Ano da LOA *</p>
        <select className={inputClass} value={valores.anoLoa} onChange={(e) => onChange('anoLoa', e.target.value)}>
          <option value="">Selecione...</option>
          {anos.map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
      </div>
      {statusFixo ? (
        // Militar cadastra o primeiro contato sempre como "Em articulação" — quem muda a
        // etapa depois é a assessoria, em "Mudar etapa" (ver item 6 do pedido).
        <div>
          <p className={labelClass}>Etapa</p>
          <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">{statusFixo}</p>
        </div>
      ) : (
        <div>
          <p className={labelClass}>Etapa</p>
          <select className={inputClass} value={valores.status} onChange={(e) => onChange('status', e.target.value)}>
            {[...ETAPAS_CAPTACAO.map((e2) => e2.valor), ETAPA_ARQUIVADO].map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
        </div>
      )}
      {valores.origem === 'Ministerial' ? (
        <div className="sm:col-span-2">
          <p className={labelClass}>Órgão *</p>
          <input className={inputClass} value={valores.orgao} onChange={(e) => onChange('orgao', e.target.value)} placeholder="Ex: Ministério da Integração e do Desenvolvimento Regional" />
        </div>
      ) : (
        <div>
          <p className={labelClass}>Parlamentar *</p>
          {!parlamentarManual ? (
            <select className={inputClass} value={valores.parlamentarKey || ''} onChange={selecionarParlamentar}>
              <option value="">Selecione...</option>
              {opcoesParlamentares.map((o) => (
                <option key={o.key} value={o.key}>{o.label}</option>
              ))}
              <option value="__outro__">Outro (ex-parlamentar fora da lista)</option>
            </select>
          ) : (
            <div className="flex gap-2">
              <input className={inputClass} value={valores.parlamentarNome} onChange={(e) => onChange('parlamentarNome', e.target.value)} placeholder="Nome do parlamentar" />
              <button type="button" onClick={() => setParlamentarManual(false)} className="shrink-0 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-500 hover:border-red-300 hover:text-red-600 dark:border-slate-700 dark:text-slate-400">
                Escolher da lista
              </button>
            </div>
          )}
        </div>
      )}
      <div>
        <p className={labelClass}>Quartel</p>
        <select className={inputClass} value={valores.quartelId} onChange={selecionarQuartel} disabled={!!quartelFixoId}>
          <option value="">Nenhum</option>
          {quarteis.map((q) => (
            <option key={q.id} value={q.id}>{q.nome} — {q.municipio}</option>
          ))}
        </select>
      </div>
      <div>
        <p className={labelClass}>Município</p>
        <input className={inputClass} value={valores.municipio} onChange={(e) => onChange('municipio', e.target.value)} placeholder="Vem do quartel, mas pode editar" />
      </div>
      <div>
        <p className={labelClass}>Responsável pela articulação</p>
        <ComboboxTexto
          valor={valores.responsavel}
          onChange={(v) => onChange('responsavel', v)}
          opcoes={nomesMilitares}
          placeholder="Clique pra ver todos ou digite pra buscar..."
        />
      </div>
      <div className="sm:col-span-2">
        <p className={labelClass}>Stakeholder / contato-chave</p>
        {stakeholdersDoParlamentar.length > 0 && !stakeholderManual ? (
          <select className={inputClass} value={valores.stakeholder} onChange={selecionarStakeholder}>
            <option value="">Selecione...</option>
            {stakeholdersDoParlamentar.map((s) => (
              <option key={s.id} value={s.nome}>{s.nome}{s.cargo ? ` — ${s.cargo}` : ''}</option>
            ))}
            <option value="__outro__">Outro (digitar nome)</option>
          </select>
        ) : (
          <div className="flex gap-2">
            <input className={inputClass} value={valores.stakeholder} onChange={(e) => onChange('stakeholder', e.target.value)} placeholder="Ex: assessor, chefe de gabinete..." />
            {stakeholdersDoParlamentar.length > 0 && (
              <button type="button" onClick={() => setStakeholderManual(false)} className="shrink-0 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-500 hover:border-red-300 hover:text-red-600 dark:border-slate-700 dark:text-slate-400">
                Escolher da lista
              </button>
            )}
          </div>
        )}
        {!parlamentarKey && valores.origem === 'Parlamentar' && <p className="mt-1 text-[11px] text-slate-400">Selecione o parlamentar pra ver os stakeholders vinculados a ele.</p>}
        {addStakeholder && parlamentarKey && (
          <CriarStakeholderInline
            parlamentares={parlamentares}
            addStakeholder={addStakeholder}
            parlamentarKeyPadrao={parlamentarKey}
            quartelId={valores.quartelId || null}
            onCriado={(criado) => { setStakeholderManual(false); onChange('stakeholder', criado.nome); }}
          />
        )}
      </div>
      <div className="sm:col-span-2">
        <p className={labelClass}>Objeto da captação *</p>
        <input className={inputClass} value={valores.objeto} onChange={(e) => onChange('objeto', e.target.value)} placeholder="Ex: viatura, equipamentos, reforma do quartel..." />
      </div>
      <div>
        <p className={labelClass}>Valor destinado pelo parlamentar (R$)</p>
        <input type="number" min="0" step="0.01" className={inputClass} value={valores.valorPrevisto} onChange={(e) => onChange('valorPrevisto', e.target.value)} placeholder="0" />
      </div>
      <div>
        <p className={labelClass}>Nº do processo SEI</p>
        <input className={inputClass} value={valores.processoSei} onChange={(e) => onChange('processoSei', e.target.value)} placeholder="Ex: 202600012345678" />
      </div>
      <div>
        <p className={labelClass}>Nº do contrato</p>
        <input className={inputClass} value={valores.contrato} onChange={(e) => onChange('contrato', e.target.value)} placeholder="Ex: 123/2026" />
      </div>
      <div>
        <p className={labelClass}>Link no PNCP</p>
        <input className={inputClass} value={valores.pncp} onChange={(e) => onChange('pncp', e.target.value)} placeholder="https://pncp.gov.br/..." />
      </div>
      <div className="sm:col-span-2">
        <p className={labelClass}>Documento do valor</p>
        <input className={inputClass} value={valores.documentoValor} onChange={(e) => onChange('documentoValor', e.target.value)} placeholder="Ex: Ofício nº 123/2026, portaria, termo de convênio..." />
      </div>
      <div className="flex items-center gap-2">
        <input type="checkbox" id="captacao-contingenciado" checked={valores.contingenciado} onChange={(e) => onChange('contingenciado', e.target.checked)} />
        <label htmlFor="captacao-contingenciado" className="text-sm text-slate-600 dark:text-slate-300">Contingenciado (verba aprovada, mas travada)</label>
      </div>
      <div className="sm:col-span-2">
        <CampoTextoBase
          label="Descrição"
          rows={3}
          valor={valores.observacoes}
          tocado={valores.observacoesTocada}
          template={preencherTemplate(TEMPLATE_DESTINACAO, valoresDaFichaFormulario(valores, quarteis))}
          onMudar={(v, t) => { onChange('observacoes', v); onChange('observacoesTocada', t); }}
        />
      </div>
    </>
  );
}

export function validarCaptacao(f) {
  if (!f.origem) return 'Selecione a origem.';
  if (!f.anoLoa) return 'Selecione o ano da LOA.';
  if (!f.objeto.trim()) return 'Descreva o objeto da captação.';
  if (f.origem === 'Ministerial') {
    if (!f.orgao.trim()) return 'Informe o órgão.';
  } else if (!f.parlamentarKey && !f.parlamentarNome?.trim()) {
    return 'Selecione o parlamentar (ou digite o nome, se for ex-parlamentar).';
  }
  return null;
}

export function paraPayloadCaptacao(f, quarteis) {
  const quartel = quarteis.find((q) => q.id === f.quartelId);
  return {
    origem: f.origem,
    orgao: f.origem === 'Ministerial' ? f.orgao.trim() : '',
    anoLoa: f.anoLoa ? Number(f.anoLoa) : null,
    status: f.status || 'Em articulação',
    quartelId: f.quartelId || null,
    quartelNome: quartel?.nome || '',
    municipio: f.municipio || quartel?.municipio || '',
    responsavel: f.responsavel.trim(),
    stakeholder: f.stakeholder.trim(),
    parlamentarNome: f.origem === 'Ministerial' ? '' : f.parlamentarNome,
    parlamentarKey: f.origem === 'Ministerial' ? '' : f.parlamentarKey,
    objeto: f.objeto.trim(),
    valorPrevisto: f.valorPrevisto ? parseFloat(f.valorPrevisto) : 0,
    processoSei: f.processoSei.trim(),
    contrato: f.contrato.trim(),
    pncp: f.pncp.trim(),
    documentoValor: f.documentoValor.trim(),
    contingenciado: !!f.contingenciado,
    observacoes: f.observacoes.trim(),
  };
}

// Formulário de edição de uma captação já existente — aparece no lugar do card quando a
// pessoa clica em "Editar" (tanto no Cadastro quanto no perfil do parlamentar). Não mexe em
// anexos (só o cadastro inicial anexa arquivo).
export function EdicaoCaptacao({ captacao, quarteis, militares, parlamentares, stakeholders, captacoes, onSalvar, onCancelar, quartelFixoId }) {
  const [f, setF] = useState({
    origem: captacao.origem || 'Parlamentar',
    orgao: captacao.orgao || '',
    anoLoa: captacao.anoLoa || '',
    status: captacao.status || 'Em articulação',
    quartelId: captacao.quartelId || '',
    municipio: captacao.municipio || '',
    responsavel: captacao.responsavel || '',
    stakeholder: captacao.stakeholder || '',
    parlamentarNome: captacao.parlamentarNome,
    parlamentarKey: captacao.parlamentarKey || '',
    objeto: captacao.objeto,
    valorPrevisto: captacao.valorPrevisto || '',
    processoSei: captacao.processoSei || '',
    contrato: captacao.contrato || '',
    pncp: captacao.pncp || '',
    documentoValor: captacao.documentoValor || '',
    contingenciado: captacao.contingenciado || false,
    observacoes: captacao.observacoes || '',
    observacoesTocada: !!captacao.observacoes,
  });
  const [anexos, setAnexos] = useState(captacao.anexos || []);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState(null);

  async function salvar() {
    setErro(null);
    const problema = validarCaptacao(f);
    if (problema) { setErro(problema); return; }
    const checkObs = verificarAntesDeSalvar(f.observacoes, f.observacoesTocada, false);
    let observacoesFinal = f.observacoes;
    if (checkObs.acao === 'perguntar') {
      const resultado = await avisarColchetes({ texto: f.observacoes, rotulos: checkObs.rotulos });
      if (resultado === null) return;
      observacoesFinal = resultado;
    } else {
      observacoesFinal = checkObs.valor;
    }
    setSalvando(true);
    try {
      // Mudar a etapa por aqui também é "Mudar etapa" — mas sem o registro na linha do tempo
      // que o fluxo dedicado faz; por isso o select de etapa dentro da edição só existe pra
      // corrigir um cadastro errado, o jeito normal de avançar é pelo botão "Mudar etapa".
      await onSalvar({ ...paraPayloadCaptacao({ ...f, observacoes: observacoesFinal }, quarteis), anexos });
    } catch (err) {
      setErro(err.message || 'Falha ao salvar. Tente novamente.');
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <CamposCaptacao valores={f} onChange={(k, v) => setF((prev) => ({ ...prev, [k]: v }))} quarteis={quarteis} militares={militares} parlamentares={parlamentares} stakeholders={stakeholders} captacoes={captacoes} quartelFixoId={quartelFixoId} />
      <div className="sm:col-span-2">
        <p className={labelClass}>Documentos e fotos</p>
        <div className="mt-1">
          <FileField anexos={anexos} onChange={setAnexos} />
        </div>
      </div>
      {erro && <p className="sm:col-span-2 flex items-center gap-1.5 text-xs text-red-600"><LuTriangleAlert className="h-3.5 w-3.5" /> {erro}</p>}
      <div className="flex gap-2 sm:col-span-2">
        <button type="button" className={btnPrimary} disabled={salvando} onClick={salvar}>{salvando ? 'Salvando...' : 'Salvar alterações'}</button>
        <button type="button" className={btnGhost} onClick={onCancelar}>Cancelar</button>
      </div>
    </div>
  );
}
