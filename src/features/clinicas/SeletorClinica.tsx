import { useClinicas } from '../../hooks/useClinicas';
import type { Clinica } from '../../types/estoque';

/** Escolha da clínica (ou da Sede) de destino da baixa. Lista só as ativas. */
export function SeletorClinica({
  id,
  value,
  onChange,
  obrigatorio,
}: {
  id: string;
  value: string;
  onChange: (id: string, clinica: Clinica | undefined) => void;
  obrigatorio: boolean;
}) {
  const { data: clinicas, isLoading, isError } = useClinicas();

  return (
    <div>
      <label htmlFor={id} className="block text-xs text-[#949ba6] mb-1">
        Clínica / Local {obrigatorio ? '*' : <span className="text-[#5e6673]">(opcional)</span>}
      </label>
      <select
        id={id}
        value={value}
        required={obrigatorio}
        onChange={(e) => onChange(e.target.value, clinicas?.find((c) => String(c.id) === e.target.value))}
        className="w-full border border-[#2d3748] bg-[#090b0f] px-3 py-2 text-sm text-[#f1ede4] focus:outline-none focus:border-[#d4a359]"
      >
        <option value="">{isLoading ? 'Carregando...' : 'Selecione…'}</option>
        {clinicas?.map((c) => (
          <option key={c.id} value={c.id}>
            {c.nome}
          </option>
        ))}
      </select>
      {isError && <p className="mt-1 text-[11px] text-[#f87171]">Não foi possível carregar as clínicas.</p>}
    </div>
  );
}
