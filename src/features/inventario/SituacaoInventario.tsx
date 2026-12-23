import type { StatusAuditoria } from '../../types/estoque';

const SITUACAO: Record<StatusAuditoria, { texto: string; cls: string; dot: string }> = {
  em_andamento: { texto: 'Em andamento', cls: 'border-[#e5a93c]/40 bg-[#e5a93c]/10 text-[#e5a93c]', dot: 'bg-[#e5a93c]' },
  finalizada: { texto: 'Finalizado', cls: 'border-[#34d399]/30 bg-[#34d399]/10 text-[#34d399]', dot: 'bg-[#34d399]' },
};

export function SituacaoInventario({ status }: { status: StatusAuditoria }) {
  const s = SITUACAO[status];
  return (
    <span className={`inline-flex items-center gap-2 px-2.5 py-1 border text-xs font-medium ${s.cls}`}>
      <span className={`w-1.5 h-1.5 ${s.dot}`} />
      {s.texto}
    </span>
  );
}

/** Diferença com sinal e cor: sobra em verde, falta em vermelho, sem diferença apagada. */
export function Diferenca({ valor }: { valor: number | null | undefined }) {
  if (valor === null || valor === undefined) return <span className="text-xs text-[#5e6673]">não contado</span>;
  if (valor === 0) return <span className="text-[#949ba6]">0</span>;
  return <span className={`font-semibold ${valor > 0 ? 'text-[#34d399]' : 'text-[#f87171]'}`}>{valor > 0 ? `+${valor}` : `−${-valor}`}</span>;
}
