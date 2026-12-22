import { useEffect, useId, useMemo, useState } from 'react';
import type { ItemCatalogo } from '../../types/estoque';

/** Compara sem acento e sem diferenciar maiúsculas ("memoria" acha "Memória"). */
const normalizar = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/**
 * Escolha do item com busca por nome, número de série ou categoria.
 * Itens sem saldo disponível aparecem na lista, mas não podem ser escolhidos.
 */
export function BuscaItem({
  itens,
  value,
  onChange,
  carregando,
}: {
  itens: ItemCatalogo[] | undefined;
  value: string;
  onChange: (id: string) => void;
  carregando: boolean;
}) {
  const id = useId();
  const listaId = `${id}-lista`;
  const [texto, setTexto] = useState('');
  const [aberta, setAberta] = useState(false);
  const [ativo, setAtivo] = useState(0);

  // Item escolhido de fora (ao editar uma retirada) mostra o nome dele. Quando o formulário é limpo
  // (item volta a ''), o nome some junto; se o item saiu porque a pessoa começou outra busca, o texto dela fica.
  const [valorAnterior, setValorAnterior] = useState(value);
  if (value !== valorAnterior) {
    const nomeAnterior = itens?.find((i) => String(i.id) === valorAnterior)?.nome;
    setValorAnterior(value);
    if (value) setTexto(itens?.find((i) => String(i.id) === value)?.nome ?? texto);
    else if (texto === nomeAnterior) setTexto('');
  }

  // Com um item já escolhido, abrir a lista mostra o catálogo todo.
  const termo = value ? '' : normalizar(texto.trim());
  const resultados = useMemo(() => {
    const lista = itens ?? [];
    if (!termo) return lista;
    return lista.filter((i) =>
      normalizar(`${i.nome} ${i.numero_serie ?? ''} ${i.categoria?.nome ?? ''}`).includes(termo),
    );
  }, [itens, termo]);

  const disponivel = (i: ItemCatalogo) => (i.saldo_disponivel ?? 0) > 0;

  const escolher = (item: ItemCatalogo) => {
    if (!disponivel(item)) return;
    onChange(String(item.id));
    setTexto(item.nome);
    setAberta(false);
  };

  useEffect(() => {
    if (aberta) document.getElementById(`${id}-opcao-${ativo}`)?.scrollIntoView({ block: 'nearest' });
  }, [aberta, ativo, id]);

  const aoTeclar = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!aberta) {
        setAberta(true);
        return;
      }
      const passo = e.key === 'ArrowDown' ? 1 : -1;
      setAtivo((atual) => Math.min(Math.max(atual + passo, 0), Math.max(resultados.length - 1, 0)));
    } else if (e.key === 'Enter' && aberta) {
      e.preventDefault(); // Enter escolhe o item, não envia a reserva
      if (resultados[ativo]) escolher(resultados[ativo]);
    } else if (e.key === 'Escape' && aberta) {
      e.preventDefault();
      setAberta(false);
    }
  };

  return (
    <div className="relative">
      <label htmlFor={id} className="block text-xs text-[#949ba6] mb-1">
        Item *
      </label>
      <input
        id={id}
        type="text"
        role="combobox"
        required
        aria-expanded={aberta}
        aria-controls={listaId}
        aria-autocomplete="list"
        aria-activedescendant={aberta && resultados[ativo] ? `${id}-opcao-${ativo}` : undefined}
        autoComplete="off"
        placeholder={carregando ? 'Carregando itens...' : 'Buscar por nome, nº de série ou categoria'}
        value={texto}
        onChange={(e) => {
          let digitado = e.target.value;
          // Com um item escolhido, digitar começa uma busca nova em vez de emendar no nome dele.
          const nomeEscolhido = itens?.find((i) => String(i.id) === value)?.nome;
          if (nomeEscolhido) {
            const entrada = e.nativeEvent as InputEvent;
            if (entrada.inputType?.startsWith('insert') && entrada.data) {
              digitado = entrada.data; // a letra (ou o texto colado) vira o começo da busca nova
            } else if (digitado.startsWith(nomeEscolhido)) {
              digitado = digitado.slice(nomeEscolhido.length);
            } else if (nomeEscolhido.startsWith(digitado)) {
              digitado = ''; // apagou parte do nome: recomeça vazio
            }
          }
          setTexto(digitado);
          if (value) onChange('');
          setAtivo(0);
          setAberta(true);
        }}
        onFocus={(e) => {
          e.target.select();
          setAberta(true);
        }}
        onClick={(e) => {
          if (value) e.currentTarget.select();
          setAberta(true);
        }}
        onBlur={() => setAberta(false)}
        onKeyDown={aoTeclar}
        className="w-full border border-[#2d3748] bg-[#090b0f] px-3 py-2 text-sm text-[#f1ede4] placeholder:text-[#5e6673] focus:outline-none focus:border-[#d4a359]"
      />
      {aberta && (
        <ul
          id={listaId}
          role="listbox"
          className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto border border-[#2d3748] bg-[#0e1218] shadow-lg"
        >
          {resultados.length === 0 && (
            <li className="px-3 py-2 text-xs text-[#5e6673]">
              {carregando ? 'Carregando itens...' : 'Nenhum item encontrado.'}
            </li>
          )}
          {resultados.map((item, indice) => {
            const livre = disponivel(item);
            return (
              <li
                key={item.id}
                id={`${id}-opcao-${indice}`}
                role="option"
                aria-selected={String(item.id) === value}
                aria-disabled={!livre}
                // mousedown antes do blur: sem isso a lista fecha antes do clique valer
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => escolher(item)}
                onMouseEnter={() => setAtivo(indice)}
                className={`flex items-center justify-between gap-3 px-3 py-2 text-sm ${
                  livre ? 'cursor-pointer text-[#f1ede4]' : 'cursor-not-allowed text-[#5e6673]'
                } ${indice === ativo ? 'bg-[#d4a359]/10' : ''}`}
              >
                <span className="min-w-0">
                  <span className="block truncate">{item.nome}</span>
                  {item.categoria?.nome && <span className="block text-[11px] text-[#5e6673]">{item.categoria.nome}</span>}
                </span>
                <span className={`shrink-0 text-[11px] ${livre ? 'text-[#34d399]' : 'text-[#5e6673]'}`}>
                  {livre ? `${item.saldo_disponivel} disp.` : 'sem saldo'}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
