import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, buscarTodasPaginas, mensagemDeErro } from '../../services/api';
import { formatarData } from '../../utils/format';
import { Paginacao } from '../../components/ui/Paginacao';
import { Aviso } from '../../components/ui/Aviso';
import { LinhasCarregando } from '../../components/ui/Carregando';
import type { Auditoria, Categoria, PaginatedResponse, StatusAuditoria } from '../../types/estoque';
import { AuditoriaDetalhe } from './AuditoriaDetalhe';
import { SituacaoAuditoria } from './SituacaoAuditoria';

const CAMPO =
  'w-full border border-[#2d3748] bg-[#090b0f] px-3 py-2 text-sm text-[#f1ede4] placeholder:text-[#5e6673] focus:outline-none focus:border-[#d4a359]';

/** Auditorias de estoque por categoria: a lista, o início de uma nova e, ao abrir uma, a contagem ou o resultado. */
export function AuditoriaView() {
  const qc = useQueryClient();
  const [status, setStatus] = useState<'' | StatusAuditoria>('');
  const [pagina, setPagina] = useState(1);
  const [abertoId, setAbertoId] = useState<number | null>(null);
  const [iniciando, setIniciando] = useState(false);
  const [categoriaId, setCategoriaId] = useState('');
  const [observacao, setObservacao] = useState('');
  const [erroInicio, setErroInicio] = useState('');

  const { data: resposta, isLoading, isError } = useQuery({
    queryKey: ['auditorias', status, pagina],
    queryFn: async () =>
      (
        await api.get<PaginatedResponse<Auditoria>>('/auditorias', {
          params: { status: status || undefined, per_page: 20, page: pagina },
        })
      ).data,
  });
  const auditorias = resposta?.data ?? [];

  const { data: categorias = [] } = useQuery({
    queryKey: ['categorias'],
    queryFn: async () => (await api.get<{ data: Categoria[] }>('/categorias')).data.data,
  });

  // Uma categoria só pode ter uma auditoria aberta: as que já têm ficam indisponíveis na janela.
  const { data: abertos = [] } = useQuery({
    queryKey: ['auditorias', 'abertas'],
    queryFn: () => buscarTodasPaginas<Auditoria>('/auditorias', { status: 'em_andamento' }),
  });
  const categoriasAbertas = new Set(abertos.map((a) => a.categoria_id));

  const iniciar = useMutation({
    mutationKey: ['iniciar-auditoria'],
    mutationFn: async () =>
      (
        await api.post<{ data: Auditoria }>('/auditorias/iniciar', {
          categoria_id: Number(categoriaId),
          observacao: observacao.trim() || null,
        })
      ).data.data,
    onSuccess: (auditoria) => {
      qc.invalidateQueries({ queryKey: ['auditorias'] });
      fecharJanela();
      setAbertoId(auditoria.id);
    },
    onError: (err) => setErroInicio(mensagemDeErro(err, 'Não foi possível iniciar a auditoria.')),
  });

  const abrirJanela = () => {
    setCategoriaId('');
    setObservacao('');
    setErroInicio('');
    setIniciando(true);
  };

  const fecharJanela = () => setIniciando(false);

  if (abertoId !== null) {
    return <AuditoriaDetalhe auditoriaId={abertoId} onVoltar={() => setAbertoId(null)} />;
  }

  const categoriaEscolhida = categorias.find((c) => String(c.id) === categoriaId);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-[#f1ede4]">Auditoria</h1>
          <p className="text-xs text-[#949ba6] mt-1">
            Conte o estoque de uma categoria, compare com o sistema e ajuste os saldos.
          </p>
        </div>
        <button
          type="button"
          onClick={abrirJanela}
          className="px-4 py-2 bg-[#d4a359] hover:bg-[#e0b26b] text-[#090b0f] font-semibold text-xs cursor-pointer transition-colors"
        >
          + Iniciar auditoria
        </button>
      </div>

      <div className="bg-[#0e1218] p-3.5 border border-[#1f2633] flex flex-wrap items-center gap-3">
        <label htmlFor="filtro-situacao" className="text-xs text-[#949ba6]">
          Situação
        </label>
        <select
          id="filtro-situacao"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as '' | StatusAuditoria);
            setPagina(1);
          }}
          className={`${CAMPO} max-w-56`}
        >
          <option value="">Todas</option>
          <option value="em_andamento">Em andamento</option>
          <option value="finalizada">Finalizadas</option>
        </select>
      </div>

      <div className="border border-[#1f2633] bg-[#0e1218] overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-[#2d3748] bg-[#090b0f] text-xs font-semibold text-[#949ba6]">
              <th className="py-3 px-4">Categoria</th>
              <th className="py-3 px-4">Situação</th>
              <th className="py-3 px-4">Iniciada</th>
              <th className="py-3 px-4 text-right">Itens contados</th>
              <th className="py-3 px-4">Finalizada</th>
              <th className="py-3 px-4 text-right">Ação</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1f2633]">
            {isLoading && <LinhasCarregando colunas={6} />}
            {isError && (
              <tr>
                <td colSpan={6} className="p-8 text-center text-xs text-[#f87171]">
                  Não foi possível carregar as auditorias.
                </td>
              </tr>
            )}
            {!isLoading && !isError && auditorias.length === 0 && (
              <tr>
                <td colSpan={6} className="p-8 text-center text-xs text-[#5e6673]">
                  {status ? 'Nenhuma auditoria nesta situação.' : 'Nenhuma auditoria ainda. Comece por "Iniciar auditoria".'}
                </td>
              </tr>
            )}
            {auditorias.map((a) => (
              <tr key={a.id} className="hover:bg-[#141922] transition-colors">
                <td className="py-3 px-4">
                  <span className="font-semibold text-[#f1ede4]">{a.categoria?.nome ?? '—'}</span>
                  {a.observacao && <p className="text-[11px] text-[#949ba6] mt-0.5">{a.observacao}</p>}
                </td>
                <td className="py-3 px-4">
                  <SituacaoAuditoria status={a.status} />
                </td>
                <td className="py-3 px-4 text-xs text-[#949ba6]">
                  {formatarData(a.created_at)}
                  {a.iniciador && <p>{a.iniciador.name}</p>}
                </td>
                <td className="py-3 px-4 text-right text-[#f1ede4]">{a.contagens_count ?? 0}</td>
                <td className="py-3 px-4 text-xs text-[#949ba6]">
                  {a.finalizada_em ? formatarData(a.finalizada_em) : '—'}
                  {a.finalizador && <p>{a.finalizador.name}</p>}
                </td>
                <td className="py-3 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => setAbertoId(a.id)}
                    className="px-3 py-1.5 border border-[#2d3748] hover:border-[#d4a359] hover:text-[#d4a359] text-xs text-[#f1ede4] cursor-pointer transition-colors"
                  >
                    {a.status === 'em_andamento' ? 'Contar' : 'Ver resultado'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <Paginacao meta={resposta?.meta} onMudar={setPagina} />
      </div>

      {iniciando && (
        <div className="fixed inset-0 z-50 janela-fundo bg-[#090b0f]/80 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!categoriaId) {
                setErroInicio('Escolha a categoria.');
                return;
              }
              if (qc.isMutating({ mutationKey: ['iniciar-auditoria'] }) === 0) iniciar.mutate();
            }}
            className="bg-[#0e1218] max-w-md w-full p-6 border border-[#2d3748] space-y-4"
          >
            <div className="border-b border-[#1f2633] pb-3">
              <span className="text-xs font-semibold text-[#d4a359]">Nova auditoria</span>
              <h3 className="text-xl font-bold text-[#f1ede4] mt-0.5">Iniciar auditoria</h3>
            </div>

            <div>
              <label htmlFor="auditoria-categoria" className="block text-xs text-[#949ba6] mb-1">
                Categoria
              </label>
              <select
                id="auditoria-categoria"
                value={categoriaId}
                onChange={(e) => {
                  setCategoriaId(e.target.value);
                  setErroInicio('');
                }}
                className={CAMPO}
              >
                <option value="">Escolha a categoria</option>
                {categorias.map((c) => (
                  <option key={c.id} value={c.id} disabled={categoriasAbertas.has(c.id)}>
                    {categoriasAbertas.has(c.id) ? `${c.nome} (auditoria aberta)` : c.nome}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="auditoria-observacao" className="block text-xs text-[#949ba6] mb-1">
                Observação (opcional)
              </label>
              <input
                id="auditoria-observacao"
                value={observacao}
                maxLength={255}
                onChange={(e) => setObservacao(e.target.value)}
                placeholder="Ex.: contagem de fim de ano"
                className={CAMPO}
              />
            </div>

            <p className="border-l-2 border-[#e5a93c] bg-[#e5a93c]/10 px-3 py-2 text-xs text-[#e5a93c]">
              Enquanto a auditoria estiver aberta, saídas, retiradas e estornos
              {categoriaEscolhida ? ` de ${categoriaEscolhida.nome}` : ' da categoria'} ficam bloqueados, e nenhum item
              pode ser criado, movido, inativado ou restaurado nela. Entradas continuam valendo.
            </p>

            {erroInicio && <Aviso tipo="erro">{erroInicio}</Aviso>}

            <div className="flex justify-end gap-2 pt-2 border-t border-[#1f2633]">
              <button data-fechar-janela
                type="button"
                onClick={fecharJanela}
                className="px-4 py-2 border border-[#2d3748] text-xs text-[#949ba6] hover:text-[#f1ede4] cursor-pointer"
              >
                Voltar
              </button>
              <button
                type="submit"
                disabled={iniciar.isPending}
                className="px-4 py-2 bg-[#d4a359] hover:bg-[#e0b26b] text-[#090b0f] font-semibold text-xs cursor-pointer disabled:opacity-50"
              >
                {iniciar.isPending ? 'Iniciando...' : 'Iniciar'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
