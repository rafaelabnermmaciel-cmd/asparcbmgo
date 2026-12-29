import { CopyButton } from './CaptacaoForm.jsx';
import InfoDica from './InfoDica.jsx';
import { useAuthContext } from '../lib/auth.js';

// Bloco "Onde conferir" — documento do valor, SEI, contrato e link do PNCP, cada um só quando
// preenchido. Aparece na destinação aberta, na ficha do parlamentar (mesmo cartão) e na
// entrega ligada a ela (ver item 5 do pedido). `claro` é pra fundo escuro (cartão ministerial).
export default function OndeConferir({ captacao: c, claro }) {
  const { tipo } = useAuthContext();
  const ehAssessoria = tipo === 'assessoria';
  // "Falta o documento do valor" só pra quem cadastrou a partir de 2024 e só a assessoria vê.
  const faltaDocumento = ehAssessoria && !c.documentoValor && c.anoLoa && Number(c.anoLoa) >= 2024;

  if (!c.documentoValor && !c.processoSei && !c.contrato && !c.pncp && !faltaDocumento) return null;

  const corTexto = claro ? 'text-white' : 'text-slate-700 dark:text-slate-200';
  const corLabel = claro ? 'text-blue-200' : 'text-slate-400';

  return (
    <div className={`mt-3 rounded-xl p-3 ${claro ? 'bg-white/10' : 'bg-slate-50 dark:bg-slate-800/60'}`}>
      <p className={`text-[11px] font-medium uppercase tracking-wide ${corLabel}`}>Onde conferir</p>
      <div className="mt-1.5 flex flex-col gap-1.5 text-sm">
        {c.documentoValor && <p className={corTexto}>Documento do valor: {c.documentoValor}</p>}
        {c.processoSei && (
          <p className={`flex flex-wrap items-center gap-0.5 ${corTexto}`}>
            SEI nº {c.processoSei}<CopyButton value={c.processoSei} claro={claro} />
            <InfoDica claro={claro}>SEI é o Sistema Eletrônico de Informações, onde tramitam os processos do Governo de Goiás.</InfoDica>
          </p>
        )}
        {c.contrato && (
          <p className={`flex flex-wrap items-center gap-0.5 ${corTexto}`}>
            Contrato nº {c.contrato}<CopyButton value={c.contrato} claro={claro} />
          </p>
        )}
        {c.pncp && (
          <p className="flex flex-wrap items-center gap-1">
            <a
              href={c.pncp}
              target="_blank"
              rel="noopener noreferrer"
              className={`font-medium underline ${claro ? 'text-cyan-300' : 'text-red-600 dark:text-red-400'}`}
            >
              Ver no PNCP ↗
            </a>
            <InfoDica claro={claro}>
              PNCP é o Portal Nacional de Contratações Públicas, site oficial do governo federal onde prefeituras e estados publicam licitações e contratos. A consulta é aberta a qualquer pessoa.
            </InfoDica>
          </p>
        )}
        {faltaDocumento && (
          <p className={`text-xs font-medium ${claro ? 'text-amber-200' : 'text-amber-600 dark:text-amber-400'}`}>Falta o documento do valor</p>
        )}
      </div>
    </div>
  );
}
