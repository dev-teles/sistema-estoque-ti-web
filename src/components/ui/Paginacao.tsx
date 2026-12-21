import { useEffect } from 'react';
import type { PaginatedResponse } from '../../types/estoque';

interface PaginacaoProps {
  meta?: PaginatedResponse<unknown>['meta'];
  onMudar: (pagina: number) => void;
}

export function Paginacao({ meta, onMudar }: PaginacaoProps) {
  const foraDoLimite = !!meta && meta.current_page > meta.last_page;

  // A página atual pode deixar de existir (ex.: último item da última página foi inativado).
  useEffect(() => {
    if (foraDoLimite && meta) onMudar(meta.last_page);
  }, [foraDoLimite, meta, onMudar]);

  if (!meta || meta.last_page <= 1) return null;

  const { current_page: atual, last_page: ultima, total } = meta;
  const botao =
    'px-3 py-1.5 border border-[#2d3748] bg-[#090b0f] hover:border-[#d4a359] text-xs text-[#f1ede4] cursor-pointer disabled:opacity-30 disabled:cursor-default';

  return (
    <nav aria-label="Paginação" className="flex items-center justify-between gap-3 px-4 py-3 border-t border-[#1f2633]">
      <span className="text-xs text-[#949ba6]">
        Página {atual} de {ultima} • {total} registros
      </span>
      <div className="flex gap-2">
        <button type="button" className={botao} disabled={atual <= 1} onClick={() => onMudar(atual - 1)}>
          ← Anterior
        </button>
        <button type="button" className={botao} disabled={atual >= ultima} onClick={() => onMudar(atual + 1)}>
          Próxima →
        </button>
      </div>
    </nav>
  );
}
