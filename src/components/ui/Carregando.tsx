/**
 * Esqueletos de carregamento: barras cinza no formato do que vai chegar, no lugar do texto "Carregando...".
 * Pulsam devagar (ver `.esqueleto` no index.css); o leitor de tela continua ouvindo "Carregando...".
 */

const LARGURAS = ['w-3/4', 'w-1/2', 'w-2/3', 'w-5/6', 'w-2/5'];

function Barra({ indice, className = 'h-3' }: { indice: number; className?: string }) {
  return <span className={`esqueleto block ${className} ${LARGURAS[indice % LARGURAS.length]}`} />;
}

const Anuncio = () => <span className="sr-only">Carregando...</span>;

/** Linhas de tabela, uma barra por coluna. Vai dentro do `<tbody>`. */
export function LinhasCarregando({ colunas, linhas = 4 }: { colunas: number; linhas?: number }) {
  return (
    <>
      {Array.from({ length: linhas }, (_, l) => (
        <tr key={l}>
          {Array.from({ length: colunas }, (_, c) => (
            <td key={c} className="py-4 px-4">
              {l === 0 && c === 0 && <Anuncio />}
              <Barra indice={l + c} />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

/** Itens de lista com título e linha de apoio. Vai dentro de uma lista com `divide-y`. */
export function ListaCarregando({ linhas = 3, anunciar = true }: { linhas?: number; anunciar?: boolean }) {
  return (
    <>
      {Array.from({ length: linhas }, (_, l) => (
        <div key={l} className="px-5 py-4 space-y-2">
          {anunciar && l === 0 && <Anuncio />}
          <Barra indice={l} className="h-3.5" />
          <Barra indice={l + 3} className="h-2.5" />
        </div>
      ))}
    </>
  );
}

/** Página inicial: os três indicadores e os dois painéis. */
export function PainelCarregando() {
  return (
    <div className="space-y-8">
      <Anuncio />
      <h1 className="text-3xl font-bold text-[#f1ede4]">Resumo do Estoque</h1>

      <div className="grid grid-cols-1 md:grid-cols-3 border border-[#1f2633] bg-[#0e1218] divide-y md:divide-y-0 md:divide-x divide-[#1f2633]">
        {[0, 1, 2].map((i) => (
          <div key={i} className="p-6 space-y-4">
            <span className="esqueleto block w-6 h-[2px]" />
            <div className="flex items-center justify-between gap-4">
              <Barra indice={i + 1} className="h-3.5 max-w-28" />
              <span className="esqueleto block h-8 w-10" />
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {['lg:col-span-5', 'lg:col-span-7'].map((coluna, i) => (
          <section key={coluna} className={`${coluna} border border-[#1f2633] bg-[#0e1218]`}>
            <div className="px-5 py-4 border-b border-[#1f2633]">
              <Barra indice={i + 2} className="h-4 max-w-48" />
            </div>
            <div className="divide-y divide-[#1f2633]">
              <ListaCarregando linhas={i === 0 ? 3 : 6} anunciar={false} />
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
