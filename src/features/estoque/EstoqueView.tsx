import { useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Paginacao } from '../../components/ui/Paginacao';
import { api, buscarTarefaAuvo, buscarTodasPaginas, mensagemDeErro } from '../../services/api';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { formatarVinculo, listarSetores, registrarSetor } from '../../utils/alocacao';
import { ClinicasModal } from '../clinicas/ClinicasModal';
import { SeletorClinica } from '../clinicas/SeletorClinica';
import { useAceitaSetor } from '../../hooks/useClinicas';
import { useAuth } from '../../hooks/useAuth';
import type { Categoria, ItemCatalogo, PaginatedResponse, UnidadeEstoque } from '../../types/estoque';
import { LinhasCarregando, ListaCarregando } from '../../components/ui/Carregando';
import { Aviso } from '../../components/ui/Aviso';

export function EstoqueView() {
  const qc = useQueryClient();
  const ehAdmin = useAuth().user?.role === 'admin';
  const [search, setSearch] = useState('');
  const [categoriaId, setCategoriaId] = useState('');
  const [status, setStatus] = useState('');
  const [pagina, setPagina] = useState(1);

  const [itemAcao, setItemAcao] = useState<{
    unidade: UnidadeEstoque;
    tipo: 'entrada' | 'saida';
  } | null>(null);
  const [quantidade, setQuantidade] = useState(1);
  const [motivo, setMotivo] = useState<'consumo' | 'transferencia' | 'dano'>('consumo');
  const [taskIdAuvo, setTaskIdAuvo] = useState('');
  const [buscandoAuvo, setBuscandoAuvo] = useState(false);
  const [clinicaId, setClinicaId] = useState('');
  const [setorDestino, setSetorDestino] = useState('');
  const [pessoaDestino, setPessoaDestino] = useState('');
  const [justificativa, setJustificativa] = useState('');
  // Valor unitário da entrada (opcional): alimenta "Valor Entradas (R$)" do fechamento mensal.
  const [valorUnitario, setValorUnitario] = useState('');
  const [msgErro, setMsgErro] = useState('');
  const [modalClinicas, setModalClinicas] = useState(false);
  const aceitaSetor = useAceitaSetor(clinicaId);
  const [auvoDemo, setAuvoDemo] = useState(false);

  const [modalNovoItem, setModalNovoItem] = useState(false);
  const [itemEditando, setItemEditando] = useState<UnidadeEstoque | null>(null);
  const [novoNome, setNovoNome] = useState('');
  const [novoNumeroSerie, setNovoNumeroSerie] = useState('');
  const [novaCatId, setNovaCatId] = useState('');
  const [novoMinimo, setNovoMinimo] = useState(5);
  const [erroNovoItem, setErroNovoItem] = useState('');
  const [criandoCategoria, setCriandoCategoria] = useState(false);
  const [nomeNovaCategoria, setNomeNovaCategoria] = useState('');
  const [confirmandoInativar, setConfirmandoInativar] = useState(false);
  const [modalInativos, setModalInativos] = useState(false);
  const [erroInativos, setErroInativos] = useState('');

  // Identifica a abertura atual do modal, para descartar buscas do Auvo feitas para outro item.
  const aberturaModal = useRef(0);

  const abrirModalMovimento = (unidade: UnidadeEstoque, tipo: 'entrada' | 'saida') => {
    aberturaModal.current += 1;
    setBuscandoAuvo(false);
    setItemAcao({ unidade, tipo });
    setQuantidade(1);
    setValorUnitario('');
    setMotivo('consumo');
    setTaskIdAuvo('');
    setClinicaId('');
    setSetorDestino('');
    setPessoaDestino('');
    setJustificativa('');
    setMsgErro('');
    setAuvoDemo(false);
  };

  const abrirModalItem = (unidade: UnidadeEstoque | null) => {
    setItemEditando(unidade);
    setNovoNome(unidade ? unidade.item.nome : '');
    setNovoNumeroSerie(unidade?.item.numero_serie ?? '');
    setNovaCatId(unidade ? String(unidade.item.categoria_id || unidade.item.categoria?.id || '') : '');
    setNovoMinimo(unidade ? unidade.item.quantidade_minima : 5);
    setErroNovoItem('');
    setCriandoCategoria(false);
    setNomeNovaCategoria('');
    setConfirmandoInativar(false);
    setModalNovoItem(true);
  };

  const { data: categorias } = useQuery({
    queryKey: ['categorias'],
    queryFn: async () => (await api.get<{ data: Categoria[] }>('/categorias')).data.data,
  });

  const criarCategoria = useMutation({
    mutationFn: async () => {
      const res = await api.post<{ data: Categoria }>('/categorias', { nome: nomeNovaCategoria });
      return res.data.data;
    },
    onSuccess: (cat) => {
      qc.invalidateQueries({ queryKey: ['categorias'] });
      setNovaCatId(String(cat.id));
      setNomeNovaCategoria('');
      setCriandoCategoria(false);
      setErroNovoItem('');
    },
    onError: (err: any) => {
      setErroNovoItem(mensagemDeErro(err, 'Erro ao criar categoria.'));
    },
  });

  const { data: estoque, isLoading, isError } = useQuery({
    queryKey: ['estoque', search, categoriaId, status, pagina],
    queryFn: async () =>
      (
        await api.get<PaginatedResponse<UnidadeEstoque>>('/estoque', {
          params: {
            search: search || undefined,
            categoria_id: categoriaId || undefined,
            status: status || undefined,
            per_page: 50,
            page: pagina,
          },
        })
      ).data,
  });

  const handleBuscarAuvo = async () => {
    if (!taskIdAuvo.replace(/\D/g, '')) return;
    const abertura = aberturaModal.current;
    setBuscandoAuvo(true);
    setMsgErro('');
    try {
      const tarefa = await buscarTarefaAuvo(taskIdAuvo);
      if (abertura !== aberturaModal.current) return;
      setAuvoDemo(!!tarefa.modo_demo);
      setPessoaDestino(tarefa.solicitante);
      if (tarefa.orientacao) {
        setJustificativa(tarefa.orientacao);
      }
    } catch (err: any) {
      if (abertura === aberturaModal.current) {
        setMsgErro(mensagemDeErro(err, 'Tarefa não encontrada no Auvo.'));
      }
    } finally {
      if (abertura === aberturaModal.current) setBuscandoAuvo(false);
    }
  };

  const mutacaoMovimento = useMutation({
    mutationKey: ['movimento-estoque'],
    mutationFn: async () => {
      if (!itemAcao) return;
      const item_id = itemAcao.unidade.item.id;
      if (itemAcao.tipo === 'entrada') {
        await api.post('/estoque/entrada', {
          item_id,
          quantidade,
          valor_unitario: valorUnitario ? Number(valorUnitario.replace(',', '.')) : undefined,
          justificativa: justificativa || undefined,
        });
      } else {
        const setor = aceitaSetor ? setorDestino : '';
        const destinoFormatado = formatarVinculo(aceitaSetor, setor, pessoaDestino);
        if (motivo !== 'dano' && !clinicaId) {
          throw new Error('Escolha a clínica ou a Sede.');
        }
        if (setor.trim()) {
          registrarSetor(setor);
        }
        await api.post('/estoque/saida', {
          item_id,
          quantidade,
          motivo,
          clinica_id: Number(clinicaId) || undefined,
          destino: destinoFormatado || undefined,
          justificativa: justificativa || undefined,
        });
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['estoque'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      qc.invalidateQueries({ queryKey: ['movimentacoes'] });
      qc.invalidateQueries({ queryKey: ['catalogo-simples'] });
      setItemAcao(null);
      setQuantidade(1);
      setTaskIdAuvo('');
      setClinicaId('');
      setSetorDestino('');
      setPessoaDestino('');
      setJustificativa('');
      setMsgErro('');
    },
    onError: (err: any) => {
      setMsgErro(mensagemDeErro(err, 'Erro ao salvar.'));
    },
  });

  const criarItem = useMutation({
    mutationKey: ['salvar-item'],
    mutationFn: async () => {
      const payload = {
        nome: novoNome,
        numero_serie: novoNumeroSerie || null,
        categoria_id: Number(novaCatId),
        quantidade_minima: novoMinimo,
      };
      if (itemEditando) {
        await api.put(`/catalogo/${itemEditando.item.id}`, payload);
      } else {
        await api.post('/catalogo', { ...payload, lead_time_dias: 7 });
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['estoque'] });
      qc.invalidateQueries({ queryKey: ['catalogo-simples'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      // Histórico e reservas mostram o nome do item.
      qc.invalidateQueries({ queryKey: ['movimentacoes'] });
      qc.invalidateQueries({ queryKey: ['reservas'] });
      setNovoNome('');
      setNovoNumeroSerie('');
      setErroNovoItem('');
      setItemEditando(null);
      setModalNovoItem(false);
    },
    onError: (err: any) => {
      setErroNovoItem(mensagemDeErro(err, 'Erro ao salvar item.'));
    },
  });

  const inativarItem = useMutation({
    mutationFn: async (id: number) => {
      await api.delete(`/catalogo/${id}`);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['estoque'] });
      qc.invalidateQueries({ queryKey: ['catalogo-simples'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      setItemEditando(null);
      setModalNovoItem(false);
    },
    onError: (err: any) => {
      setConfirmandoInativar(false);
      setErroNovoItem(mensagemDeErro(err, 'Erro ao inativar item.'));
    },
  });

  const { data: inativos, isLoading: carregandoInativos } = useQuery({
    queryKey: ['catalogo-inativos'],
    enabled: modalInativos,
    staleTime: 0,
    queryFn: () => buscarTodasPaginas<ItemCatalogo>('/catalogo?apenas_inativos=1'),
  });

  const restaurarItem = useMutation({
    mutationFn: async (id: number) => {
      await api.post(`/catalogo/${id}/restaurar`);
    },
    onSuccess: () => {
      for (const key of ['catalogo-inativos', 'catalogo-simples', 'estoque', 'dashboard']) {
        qc.invalidateQueries({ queryKey: [key] });
      }
      setErroInativos('');
    },
    onError: (err: any) => setErroInativos(mensagemDeErro(err, 'Erro ao restaurar item.')),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold text-[#f1ede4]">Estoque e Itens</h1>

        <div className="flex gap-2">
          {/* Cadastro de clínicas é só do Admin (a API recusa o Operador de TI). */}
          {ehAdmin && (
            <button
              type="button"
              onClick={() => setModalClinicas(true)}
              className="px-4 py-2 border border-[#2d3748] hover:border-[#d4a359] text-[#949ba6] hover:text-[#d4a359] text-xs cursor-pointer transition-colors"
            >
              Clínicas
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setErroInativos('');
              setModalInativos(true);
            }}
            className="px-4 py-2 border border-[#2d3748] hover:border-[#d4a359] text-[#949ba6] hover:text-[#d4a359] text-xs cursor-pointer transition-colors"
          >
            Itens inativos
          </button>
          <button
            type="button"
            onClick={() => abrirModalItem(null)}
            className="px-4 py-2 bg-[#d4a359] hover:bg-[#e0b26b] text-[#090b0f] font-semibold text-xs cursor-pointer transition-colors"
          >
            + Novo Item
          </button>
        </div>
      </div>

      {/* Filtros */}
      <div className="bg-[#0e1218] p-3.5 border border-[#1f2633] grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-6">
          <input
            type="search"
            aria-label="Buscar item"
            placeholder="Buscar item ou nº de série (ex: 2136)..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPagina(1);
            }}
            className="w-full border border-[#2d3748] bg-[#090b0f] px-3.5 py-2 text-sm text-[#f1ede4] placeholder:text-[#5e6673] focus:outline-none focus:border-[#d4a359]"
          />
        </div>

        <div className="md:col-span-3">
          <select
            aria-label="Categoria"
            value={categoriaId}
            onChange={(e) => {
              setCategoriaId(e.target.value);
              setPagina(1);
            }}
            className="w-full border border-[#2d3748] bg-[#090b0f] px-3 py-2 text-sm text-[#f1ede4] focus:outline-none focus:border-[#d4a359]"
          >
            <option value="">Todas as categorias</option>
            {categorias?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3">
          <select
            aria-label="Status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPagina(1);
            }}
            className="w-full border border-[#2d3748] bg-[#090b0f] px-3 py-2 text-sm text-[#f1ede4] focus:outline-none focus:border-[#d4a359]"
          >
            <option value="">Todos os status</option>
            <option value="regular">Em dia</option>
            <option value="alerta">Estoque baixo</option>
            <option value="critico">Em falta</option>
          </select>
        </div>
      </div>

      {/* Tabela */}
      <div className="bg-[#0e1218] border border-[#1f2633] overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-[#2d3748] bg-[#090b0f] text-xs font-semibold text-[#949ba6]">
              <th className="py-3 px-4">Item</th>
              <th className="py-3 px-4">Categoria</th>
              <th className="py-3 px-4 text-right">Disponível</th>
              <th className="py-3 px-4 text-right">Mínimo</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1f2633]">
            {isLoading ? (
              <LinhasCarregando colunas={6} />
            ) : isError || !estoque?.data.length ? (
              <tr>
                <td colSpan={6} className={`p-8 text-center text-xs ${isError ? 'text-[#f87171]' : 'text-[#5e6673]'}`}>
                  {isError
                    ? 'Não foi possível carregar o estoque. Verifique a conexão e tente novamente.'
                    : 'Nenhum item encontrado.'}
                </td>
              </tr>
            ) : (
              estoque.data.map((u) => (
                <tr key={u.id} className="hover:bg-[#141922] transition-colors">
                  <td className="py-3.5 px-4 font-semibold text-[#f1ede4]">
                    <div>{u.item.nome}</div>
                    {u.item.numero_serie && (
                      <span className="inline-block mt-0.5 text-[11px] font-mono text-[#d4a359]">
                        Nº Série: {u.item.numero_serie}
                      </span>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-[#949ba6]">
                    {u.item.categoria?.nome}
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <span className="font-bold text-[#f1ede4]">{u.saldo_disponivel}</span>
                    {u.saldo_reservado ? (
                      <span className="block text-[11px] text-[#d4a359]">
                        +{u.saldo_reservado} reservado
                      </span>
                    ) : null}
                  </td>
                  <td className="py-3.5 px-4 text-right text-[#5e6673]">
                    {u.item.quantidade_minima}
                  </td>
                  <td className="py-3.5 px-4">
                    <StatusBadge status={u.status_reposicao} />
                  </td>
                  <td className="py-3.5 px-4 text-right space-x-2 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => abrirModalMovimento(u, 'entrada')}
                      className="px-3 py-1.5 border border-[#34d399]/40 bg-[#34d399]/10 hover:bg-[#34d399] hover:text-[#090b0f] text-[#34d399] font-semibold text-xs transition-colors cursor-pointer"
                    >
                      + Entrada
                    </button>
                    <button
                      type="button"
                      onClick={() => abrirModalMovimento(u, 'saida')}
                      disabled={u.saldo_disponivel <= 0}
                      className="px-3 py-1.5 border border-[#2d3748] bg-[#090b0f] hover:border-[#f1ede4] text-[#f1ede4] font-semibold text-xs transition-colors cursor-pointer disabled:opacity-30"
                    >
                      − Saída
                    </button>
                    <button
                      type="button"
                      onClick={() => abrirModalItem(u)}
                      className="px-2.5 py-1.5 border border-[#2d3748] bg-[#090b0f] hover:border-[#d4a359] hover:text-[#d4a359] text-[#949ba6] text-xs transition-colors cursor-pointer"
                    >
                      Editar
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        <Paginacao meta={estoque?.meta} onMudar={setPagina} />
      </div>

      {/* Modal Entrada / Saída */}
      {itemAcao && (
        <div className="fixed inset-0 z-50 janela-fundo bg-[#090b0f]/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#0e1218] max-w-md w-full max-h-[calc(100vh-2rem)] overflow-y-auto p-6 border border-[#2d3748] space-y-4">
            <div className="border-b border-[#1f2633] pb-3">
              <span className="text-xs font-semibold text-[#d4a359]">
                {itemAcao.tipo === 'entrada' ? 'Entrada' : 'Saída'}
              </span>
              <h3 className="text-xl font-bold text-[#f1ede4] mt-0.5">
                {itemAcao.unidade.item.nome}
              </h3>
              <p className="text-xs text-[#949ba6]">
                Disponível: {itemAcao.unidade.saldo_disponivel}
              </p>
            </div>

            {itemAcao.tipo === 'saida' && (
              <div className="p-3 bg-[#090b0f] border border-[#1f2633] space-y-2">
                <label className="block text-xs font-medium text-[#d4a359]">
                  Tarefa Auvo (opcional)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Nº da tarefa"
                    value={taskIdAuvo}
                    onChange={(e) => setTaskIdAuvo(e.target.value)}
                    className="min-w-0 flex-1 border border-[#2d3748] bg-[#0e1218] px-3 py-1.5 text-xs text-[#f1ede4] focus:outline-none focus:border-[#d4a359]"
                  />
                  <button
                    type="button"
                    onClick={handleBuscarAuvo}
                    disabled={buscandoAuvo}
                    className="px-3 py-1.5 bg-[#d4a359] hover:bg-[#e0b26b] text-[#090b0f] font-semibold text-xs cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    {buscandoAuvo ? '...' : 'Buscar'}
                  </button>
                </div>
                {auvoDemo && (
                  <p className="text-xs text-[#e5a93c]">
                    Modo demonstração: dados fictícios, o Auvo não está configurado.
                  </p>
                )}
              </div>
            )}

            <div>
              <label className="block text-xs text-[#949ba6] mb-1">Quantidade</label>
              <input
                type="number"
                min={1}
                value={quantidade}
                onChange={(e) => setQuantidade(Number(e.target.value))}
                className="w-full border border-[#2d3748] bg-[#090b0f] px-3 py-2 text-sm text-[#f1ede4] focus:outline-none focus:border-[#d4a359]"
              />
            </div>

            {itemAcao.tipo === 'entrada' && (
              <div>
                <label htmlFor="valor-unitario" className="block text-xs text-[#949ba6] mb-1">
                  Valor unitário (R$, opcional)
                </label>
                <input
                  id="valor-unitario"
                  type="number"
                  min={0}
                  step="0.01"
                  inputMode="decimal"
                  placeholder="Ex: 49,90"
                  value={valorUnitario}
                  onChange={(e) => setValorUnitario(e.target.value)}
                  className="w-full border border-[#2d3748] bg-[#090b0f] px-3 py-2 text-sm text-[#f1ede4] focus:outline-none focus:border-[#d4a359]"
                />
              </div>
            )}

            {itemAcao.tipo === 'saida' && (
              <>
                <div>
                  <label className="block text-xs text-[#949ba6] mb-1">Motivo</label>
                  <select
                    value={motivo}
                    onChange={(e) => setMotivo(e.target.value as any)}
                    className="w-full border border-[#2d3748] bg-[#090b0f] px-3 py-2 text-sm text-[#f1ede4] focus:outline-none focus:border-[#d4a359]"
                  >
                    <option value="consumo">Uso / Entrega</option>
                    <option value="transferencia">Transferência</option>
                    <option value="dano">Defeito / Descarte</option>
                  </select>
                </div>
                <SeletorClinica
                  id="clinica-saida"
                  value={clinicaId}
                  onChange={(id, clinica) => {
                    setClinicaId(id);
                    if (clinica && !clinica.sede) setSetorDestino('');
                  }}
                  obrigatorio={motivo !== 'dano'}
                />
                <div className="p-3 bg-[#090b0f] border border-[#1f2633] space-y-2.5">
                  {aceitaSetor && (
                    <span className="block text-xs font-medium text-[#d4a359]">
                      Vincular a Setor / Pessoa <span className="text-[#5e6673]">(opcional)</span>
                    </span>
                  )}

                  {aceitaSetor && (
                    <div>
                      <label className="block text-[11px] text-[#949ba6] mb-1">Setor</label>
                      <input
                        type="text"
                        list="setores-estoque-list"
                        value={setorDestino}
                        onChange={(e) => setSetorDestino(e.target.value)}
                        placeholder="Ex: Financeiro, RH, Recepção, TI..."
                        className="w-full border border-[#2d3748] bg-[#0e1218] px-3 py-2 text-xs text-[#f1ede4] focus:outline-none focus:border-[#d4a359]"
                      />
                      <datalist id="setores-estoque-list">
                        {listarSetores().map((s) => (
                          <option key={s} value={s} />
                        ))}
                      </datalist>
                    </div>
                  )}

                  <div>
                    <label className="block text-[11px] text-[#949ba6] mb-1">
                      {aceitaSetor ? 'Pessoa' : 'Supervisora'}{' '}
                      <span className="text-[#5e6673]">
                        {aceitaSetor ? '(opcional — deixe vazio para atrelar só ao setor)' : '(opcional)'}
                      </span>
                    </label>
                    <input
                      type="text"
                      value={pessoaDestino}
                      onChange={(e) => setPessoaDestino(e.target.value)}
                      placeholder={aceitaSetor ? 'Nome do colaborador (opcional)' : 'Nome da supervisora (opcional)'}
                      className="w-full border border-[#2d3748] bg-[#0e1218] px-3 py-2 text-xs text-[#f1ede4] focus:outline-none focus:border-[#d4a359]"
                    />
                  </div>

                  {formatarVinculo(aceitaSetor, setorDestino, pessoaDestino) && (
                    <p className="text-[11px] text-[#34d399]">
                      Registro: {formatarVinculo(aceitaSetor, setorDestino, pessoaDestino)}
                    </p>
                  )}
                </div>
              </>
            )}

            <div>
              <label className="block text-xs text-[#949ba6] mb-1">
                Observação {itemAcao.tipo === 'saida' && motivo === 'dano' ? '*' : ''}
              </label>
              <input
                type="text"
                required={itemAcao.tipo === 'saida' && motivo === 'dano'}
                value={justificativa}
                onChange={(e) => setJustificativa(e.target.value)}
                placeholder={
                  itemAcao.tipo === 'saida' && motivo === 'dano'
                    ? 'Obrigatório para defeito/descarte'
                    : 'Opcional'
                }
                className="w-full border border-[#2d3748] bg-[#090b0f] px-3 py-2 text-sm text-[#f1ede4] focus:outline-none focus:border-[#d4a359]"
              />
            </div>

            {msgErro && (
              <Aviso tipo="erro">{msgErro}</Aviso>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-[#1f2633]">
              <button data-fechar-janela
                type="button"
                onClick={() => setItemAcao(null)}
                className="px-4 py-2 border border-[#2d3748] text-xs text-[#949ba6] hover:text-[#f1ede4] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  // isMutating é síncrono: barra o clique duplo antes de o botão ser desabilitado.
                  if (qc.isMutating({ mutationKey: ['movimento-estoque'] }) === 0) mutacaoMovimento.mutate();
                }}
                disabled={mutacaoMovimento.isPending}
                className="px-5 py-2 bg-[#d4a359] hover:bg-[#e0b26b] text-[#090b0f] font-semibold text-xs cursor-pointer"
              >
                Salvar
              </button>
            </div>
          </div>
        </div>
      )}

      {modalClinicas && <ClinicasModal onClose={() => setModalClinicas(false)} />}

      {/* Modal Novo Item */}
      {modalNovoItem && (
        <div className="fixed inset-0 z-50 janela-fundo bg-[#090b0f]/80 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (qc.isMutating({ mutationKey: ['salvar-item'] }) === 0) criarItem.mutate();
            }}
            className="bg-[#0e1218] max-w-md w-full p-6 border border-[#2d3748] space-y-4"
          >
            <h3 className="text-xl font-bold text-[#f1ede4] border-b border-[#1f2633] pb-3">
              {itemEditando ? 'Editar Item' : 'Novo Item'}
            </h3>

            <div>
              <label className="block text-xs text-[#949ba6] mb-1">Nome</label>
              <input
                type="text"
                required
                placeholder="Ex: Monitor 24 Pol"
                value={novoNome}
                onChange={(e) => setNovoNome(e.target.value)}
                className="w-full border border-[#2d3748] bg-[#090b0f] px-3 py-2 text-sm text-[#f1ede4] focus:outline-none focus:border-[#d4a359]"
              />
            </div>

            <div>
              <label className="block text-xs text-[#949ba6] mb-1">
                Número de Série (4 dígitos, opcional)
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                pattern="\d{4}"
                title="Use exatamente 4 dígitos (ex: 2136)."
                placeholder="Ex: 2136"
                value={novoNumeroSerie}
                onChange={(e) => setNovoNumeroSerie(e.target.value.replace(/\D/g, '').slice(0, 4))}
                className="w-full border border-[#2d3748] bg-[#090b0f] px-3 py-2 text-sm font-mono text-[#f1ede4] focus:outline-none focus:border-[#d4a359]"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="block text-xs text-[#949ba6]">Categoria</label>
                <button
                  type="button"
                  onClick={() => setCriandoCategoria((v) => !v)}
                  className="text-xs font-semibold text-[#d4a359] hover:underline cursor-pointer"
                >
                  {criandoCategoria ? 'Cancelar' : '+ Nova Categoria'}
                </button>
              </div>

              {criandoCategoria ? (
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Nome da nova categoria"
                    value={nomeNovaCategoria}
                    onChange={(e) => setNomeNovaCategoria(e.target.value)}
                    className="min-w-0 flex-1 border border-[#2d3748] bg-[#090b0f] px-3 py-2 text-sm text-[#f1ede4] focus:outline-none focus:border-[#d4a359]"
                  />
                  <button
                    type="button"
                    disabled={!nomeNovaCategoria.trim() || criarCategoria.isPending}
                    onClick={() => criarCategoria.mutate()}
                    className="px-3.5 py-2 bg-[#d4a359] hover:bg-[#e0b26b] text-[#090b0f] font-semibold text-xs cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    Criar
                  </button>
                </div>
              ) : (
                <select
                  required
                  value={novaCatId}
                  onChange={(e) => setNovaCatId(e.target.value)}
                  className="w-full border border-[#2d3748] bg-[#090b0f] px-3 py-2 text-sm text-[#f1ede4] focus:outline-none focus:border-[#d4a359]"
                >
                  <option value="">Selecione...</option>
                  {categorias?.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="block text-xs text-[#949ba6] mb-1">Estoque mínimo</label>
              <input
                type="number"
                min={0}
                value={novoMinimo}
                onChange={(e) => setNovoMinimo(Number(e.target.value))}
                className="w-full border border-[#2d3748] bg-[#090b0f] px-3 py-2 text-sm text-[#f1ede4] focus:outline-none focus:border-[#d4a359]"
              />
            </div>

            {erroNovoItem && (
              <Aviso tipo="erro">{erroNovoItem}</Aviso>
            )}

            {itemEditando && confirmandoInativar && (itemEditando.saldo_reservado ?? 0) > 0 && (
              <div className="border-l-2 border-[#f87171] bg-[#f87171]/10 px-3 py-2 text-xs text-[#f87171] aviso-entra">
                Este item tem {itemEditando.saldo_reservado} reservado(s) em Retiradas. Entregue ou cancele essas
                retiradas antes de inativá-lo.
              </div>
            )}

            {itemEditando && confirmandoInativar && !itemEditando.saldo_reservado && (
              <div className="border-l-2 border-[#e5a93c] bg-[#e5a93c]/10 px-3 py-2 text-xs text-[#e5a93c] aviso-entra">
                {itemEditando.saldo_fisico > 0
                  ? `Este item ainda tem ${itemEditando.saldo_fisico} em estoque e deixará de aparecer nas listas. `
                  : 'O item deixará de aparecer nas listas. '}
                Você pode restaurá-lo em “Itens inativos”.
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#1f2633]">
              {itemEditando ? (
                <button
                  type="button"
                  // Com retirada pendente a API recusa a inativação: o aviso acima já explica o que fazer.
                  disabled={inativarItem.isPending || (confirmandoInativar && (itemEditando.saldo_reservado ?? 0) > 0)}
                  onClick={() =>
                    confirmandoInativar ? inativarItem.mutate(itemEditando.item.id) : setConfirmandoInativar(true)
                  }
                  className="px-3 py-2 border border-[#f87171]/40 bg-[#f87171]/10 hover:bg-[#f87171] hover:text-[#090b0f] text-xs font-semibold text-[#f87171] cursor-pointer disabled:opacity-50"
                >
                  {confirmandoInativar ? 'Confirmar inativação' : 'Inativar item'}
                </button>
              ) : (
                <span />
              )}

              <div className="flex gap-2">
                <button data-fechar-janela
                  type="button"
                  onClick={() => {
                    setItemEditando(null);
                    setModalNovoItem(false);
                  }}
                  className="px-4 py-2 border border-[#2d3748] text-xs text-[#949ba6] hover:text-[#f1ede4] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={criarItem.isPending}
                  className="px-5 py-2 bg-[#d4a359] hover:bg-[#e0b26b] text-[#090b0f] font-semibold text-xs cursor-pointer"
                >
                  Salvar
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Modal Itens Inativos */}
      {modalInativos && (
        <div className="fixed inset-0 z-50 janela-fundo bg-[#090b0f]/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#0e1218] max-w-md w-full max-h-[80vh] flex flex-col p-6 border border-[#2d3748] space-y-4">
            <h3 className="text-xl font-bold text-[#f1ede4] border-b border-[#1f2633] pb-3">Itens inativos</h3>

            {erroInativos && (
              <Aviso tipo="erro">{erroInativos}</Aviso>
            )}

            <div className="divide-y divide-[#1f2633] overflow-y-auto">
              {carregandoInativos ? (
                <ListaCarregando />
              ) : !inativos?.length ? (
                <p className="py-6 text-center text-xs text-[#5e6673]">Nenhum item inativo.</p>
              ) : (
                inativos.map((i) => (
                  <div key={i.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#f1ede4] truncate">{i.nome}</p>
                      <p className="text-xs text-[#949ba6]">
                        {i.categoria?.nome} • {i.saldo_fisico ?? 0} em estoque
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={restaurarItem.isPending}
                      onClick={() => restaurarItem.mutate(i.id)}
                      className="px-3 py-1.5 border border-[#34d399]/40 bg-[#34d399]/10 text-[#34d399] text-xs font-semibold cursor-pointer shrink-0 disabled:opacity-50"
                    >
                      Restaurar
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="flex justify-end pt-2 border-t border-[#1f2633]">
              <button data-fechar-janela
                type="button"
                onClick={() => setModalInativos(false)}
                className="px-4 py-2 border border-[#2d3748] text-xs text-[#949ba6] hover:text-[#f1ede4] cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
