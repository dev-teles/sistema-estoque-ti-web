import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Paginacao } from '../../components/ui/Paginacao';
import { api, buscarTarefaAuvo, buscarTodasPaginas, mensagemDeErro } from '../../services/api';
import { formatarData } from '../../utils/format';
import { formatarVinculo, lerVinculo, listarSetores, registrarSetor } from '../../utils/alocacao';
import { SeletorClinica } from '../clinicas/SeletorClinica';
import { BuscaItem } from './BuscaItem';
import { useAceitaSetor, useClinicas } from '../../hooks/useClinicas';
import type { ItemCatalogo, PaginatedResponse, Reserva } from '../../types/estoque';
import { ListaCarregando } from '../../components/ui/Carregando';
import { Aviso } from '../../components/ui/Aviso';

/** Como o material chega a quem pediu. Na Sede é sempre retirada na sala do TI. */
const RETIRADA_TI = 'Retirada na sala do TI';
const ENTREGA_CLINICA = 'Entrega na clínica';

export function ReservasView() {
  const qc = useQueryClient();
  const [itemId, setItemId] = useState('');
  const [quantidade, setQuantidade] = useState(1);
  const [taskIdAuvo, setTaskIdAuvo] = useState('');
  const [clinicaId, setClinicaId] = useState('');
  const [setor, setSetor] = useState('');
  const [pessoa, setPessoa] = useState('');
  const [formaRetirada, setFormaRetirada] = useState('');
  // Texto que já estava na retirada além da forma de retirada (ex.: a orientação da tarefa do Auvo): a edição o mantém.
  const [orientacao, setOrientacao] = useState('');
  const [buscandoAuvo, setBuscandoAuvo] = useState(false);
  const [avisoAuvo, setAvisoAuvo] = useState('');
  const [auvoDemo, setAuvoDemo] = useState(false);
  const [pagina, setPagina] = useState(1);
  const [erro, setErro] = useState('');
  // Reserva sem clínica (ex.: vinda do Auvo) aguardando a escolha da clínica para a entrega.
  const aceitaSetor = useAceitaSetor(clinicaId);
  const naSede = aceitaSetor && !!clinicaId;
  // Na Sede é sempre retirada na sala do TI (inclusive em retirada antiga gravada sem essa informação).
  const formaEfetiva = naSede ? RETIRADA_TI : formaRetirada;
  const { data: clinicasAtivas } = useClinicas();
  const [entregando, setEntregando] = useState<Reserva | null>(null);
  // Retirada pendente carregada no formulário para edição (null: formulário de nova reserva).
  const [editando, setEditando] = useState<Reserva | null>(null);
  const [clinicaEntrega, setClinicaEntrega] = useState('');
  const [erroEntrega, setErroEntrega] = useState('');
  // Cancelar libera o saldo reservado: pede confirmação (e, se quiser, o motivo).
  const [cancelando, setCancelando] = useState<Reserva | null>(null);
  const [motivoCancelamento, setMotivoCancelamento] = useState('');

  const { data: catalogo, isLoading: carregandoCatalogo } = useQuery({
    queryKey: ['catalogo-simples'],
    queryFn: () => buscarTodasPaginas<ItemCatalogo>('/catalogo'),
  });

  const { data: respostaReservas, isError: falhouReservas } = useQuery({
    queryKey: ['reservas', pagina],
    queryFn: async () =>
      (
        await api.get<PaginatedResponse<Reserva>>('/reservas', {
          params: { status: 'reservado', per_page: 50, page: pagina },
        })
      ).data,
  });
  const reservas = respostaReservas?.data;

  // Entregues e canceladas mais recentes: mostra estorno da saída e permite reabrir cancelamento feito por engano.
  const { data: finalizadas } = useQuery({
    queryKey: ['reservas', 'finalizadas'],
    queryFn: async () =>
      (await api.get<PaginatedResponse<Reserva>>('/reservas', { params: { status: 'finalizadas', per_page: 8 } })).data
        .data,
  });

  const buscarNoAuvo = async () => {
    setErro('');
    setAvisoAuvo('');
    setBuscandoAuvo(true);
    try {
      const tarefa = await buscarTarefaAuvo(taskIdAuvo);
      setPessoa(tarefa.solicitante);
      setAuvoDemo(!!tarefa.modo_demo);
      setAvisoAuvo(
        tarefa.modo_demo
          ? 'Modo demonstração: dados fictícios, o Auvo não está configurado.'
          : `Tarefa #${tarefa.task_id} importada.`,
      );
    } catch (err: any) {
      setErro(mensagemDeErro(err, 'Tarefa não encontrada.'));
    } finally {
      setBuscandoAuvo(false);
    }
  };

  const criarReserva = useMutation({
    mutationKey: ['criar-reserva'],
    mutationFn: async () => {
      const setorValido = aceitaSetor ? setor : '';
      // Numa clínica, sem supervisora informada, o solicitante é a própria clínica.
      const nomeClinica =
        clinicasAtivas?.find((c) => String(c.id) === clinicaId)?.nome ??
        (editando?.clinica && String(editando.clinica.id) === clinicaId ? editando.clinica.nome : '');
      const solicitanteFormatado =
        formatarVinculo(aceitaSetor, setorValido, pessoa) || (aceitaSetor ? '' : nomeClinica.slice(0, 150));
      if (!itemId) {
        throw new Error('Escolha o item.');
      }
      if (!clinicaId) {
        throw new Error('Escolha a clínica ou a Sede.');
      }
      if (!solicitanteFormatado) {
        throw new Error('Informe ao menos o Setor (ou a Pessoa).');
      }
      if (!formaEfetiva) {
        throw new Error('Escolha se é retirada na sala do TI ou entrega na clínica.');
      }
      if (setorValido.trim()) {
        registrarSetor(setorValido);
      }
      const dados = {
        item_id: Number(itemId),
        quantidade,
        solicitante: solicitanteFormatado,
        clinica_id: Number(clinicaId),
        observacao: (orientacao ? `${formaEfetiva} — ${orientacao}` : formaEfetiva).slice(0, 255),
      };
      if (editando) await api.put(`/reservas/${editando.id}`, dados);
      else await api.post('/reservas', dados);
    },
    onSuccess: () => {
      if (editando) {
        setItemId('');
        setEditando(null);
      }
      qc.invalidateQueries({ queryKey: ['reservas'] });
      qc.invalidateQueries({ queryKey: ['estoque'] });
      qc.invalidateQueries({ queryKey: ['catalogo-simples'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      qc.invalidateQueries({ queryKey: ['movimentacoes'] });
      setClinicaId('');
      setSetor('');
      setPessoa('');
      setFormaRetirada('');
      setOrientacao('');
      setTaskIdAuvo('');
      setAvisoAuvo('');
      setQuantidade(1);
      setErro('');
    },
    onError: (err: any) => setErro(mensagemDeErro(err, editando ? 'Erro ao salvar a retirada.' : 'Erro ao reservar.')),
  });

  const acaoReserva = useMutation({
    mutationKey: ['acao-reserva'],
    mutationFn: async ({
      id,
      acao,
      clinica_id,
      justificativa,
    }: {
      id: number;
      acao: 'confirmar' | 'cancelar' | 'reabrir';
      clinica_id?: number;
      justificativa?: string;
    }) => {
      await api.post(`/reservas/${id}/${acao}`, clinica_id ? { clinica_id } : justificativa ? { justificativa } : undefined);
    },
    onSuccess: (_dados, vars) => {
      qc.invalidateQueries({ queryKey: ['reservas'] });
      qc.invalidateQueries({ queryKey: ['estoque'] });
      qc.invalidateQueries({ queryKey: ['catalogo-simples'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      qc.invalidateQueries({ queryKey: ['movimentacoes'] });
      setErro('');
      setEntregando(null);
      setCancelando(null);
      // Retirada entregue ou cancelada não pode mais ser editada.
      if (editando?.id === vars.id) limparFormulario();
    },
    onError: (err: any, vars) => {
      const msg = mensagemDeErro(err, 'Erro ao processar reserva.');
      setCancelando(null);
      if (vars.clinica_id) setErroEntrega(msg);
      else setErro(msg);
    },
  });

  // isMutating é síncrono: barra o clique duplo antes de o botão ser desabilitado.
  const semAcaoEmCurso = () => qc.isMutating({ mutationKey: ['acao-reserva'] }) === 0;

  const limparFormulario = () => {
    setEditando(null);
    setItemId('');
    setQuantidade(1);
    setClinicaId('');
    setSetor('');
    setPessoa('');
    setFormaRetirada('');
    setOrientacao('');
    setTaskIdAuvo('');
    setAvisoAuvo('');
    setErro('');
  };

  /** Carrega a retirada pendente no formulário. Só aparece para quem ainda aguarda retirada. */
  const iniciarEdicao = (r: Reserva) => {
    const vinculo = lerVinculo(r.solicitante);
    // Numa clínica sem supervisora, o solicitante gravado é o nome da própria clínica.
    const pessoaGravada = r.clinica && vinculo.pessoa === r.clinica.nome ? '' : vinculo.pessoa;
    setEditando(r);
    setItemId(String(r.item_id));
    setQuantidade(r.quantidade);
    setClinicaId(r.clinica_id ? String(r.clinica_id) : '');
    setSetor(vinculo.setor);
    setPessoa(pessoaGravada);
    const observacao = r.observacao ?? '';
    const forma = [RETIRADA_TI, ENTREGA_CLINICA].find((f) => observacao === f || observacao.startsWith(`${f} — `)) ?? '';
    setFormaRetirada(forma);
    setOrientacao(forma ? observacao.slice(forma.length + 3) : observacao);
    setTaskIdAuvo('');
    setAvisoAuvo('');
    setErro('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const entregar = (r: Reserva) => {
    if (!semAcaoEmCurso()) return;
    if (r.clinica) {
      acaoReserva.mutate({ id: r.id, acao: 'confirmar' });
      return;
    }
    setClinicaEntrega('');
    setErroEntrega('');
    setEntregando(r);
  };

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold text-[#f1ede4]">Retiradas</h1>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            // isMutating é síncrono: barra o clique duplo antes de o botão ser desabilitado.
            if (qc.isMutating({ mutationKey: ['criar-reserva'] }) === 0) criarReserva.mutate();
          }}
          className="lg:col-span-5 bg-[#0e1218] p-6 border border-[#1f2633] space-y-4 h-fit"
        >
          <h2 className="text-lg font-bold text-[#f1ede4] border-b border-[#1f2633] pb-3">
            {editando ? 'Editar Retirada' : 'Nova Reserva'}
          </h2>

          {!editando && (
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
                  onClick={buscarNoAuvo}
                  disabled={buscandoAuvo}
                  className="px-3.5 py-1.5 bg-[#d4a359] hover:bg-[#e0b26b] text-[#090b0f] font-semibold text-xs cursor-pointer shrink-0 disabled:opacity-50"
                >
                  {buscandoAuvo ? '...' : 'Buscar'}
                </button>
              </div>
              {avisoAuvo && <p className={`text-xs ${auvoDemo ? 'text-[#e5a93c]' : 'text-[#34d399]'}`}>{avisoAuvo}</p>}
            </div>
          )}

          <BuscaItem itens={catalogo} value={itemId} onChange={setItemId} carregando={carregandoCatalogo} />

          <SeletorClinica
            id="clinica-reserva"
            value={clinicaId}
            atual={editando?.clinica}
            onChange={(id, clinica) => {
              setClinicaId(id);
              if (clinica && !clinica.sede) setSetor('');
              // Na Sede a retirada é sempre na sala do TI; numa clínica, quem reserva escolhe.
              if (clinica?.sede) setFormaRetirada(RETIRADA_TI);
              else if (naSede) setFormaRetirada('');
            }}
            obrigatorio
          />

          <div className="p-3 bg-[#090b0f] border border-[#1f2633] space-y-2.5">
            {aceitaSetor && (
              <span className="block text-xs font-medium text-[#d4a359]">Vínculo (Setor / Pessoa)</span>
            )}

            <div className="grid grid-cols-3 gap-3">
              {aceitaSetor && (
                <div className="col-span-2">
                  <label className="block text-[11px] text-[#949ba6] mb-1">Setor</label>
                  <input
                    type="text"
                    list="setores-reservas-list"
                    placeholder="Ex: Financeiro, RH, TI..."
                    value={setor}
                    onChange={(e) => setSetor(e.target.value)}
                    className="w-full border border-[#2d3748] bg-[#0e1218] px-3 py-2 text-xs text-[#f1ede4] focus:outline-none focus:border-[#d4a359]"
                  />
                  <datalist id="setores-reservas-list">
                    {listarSetores().map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                </div>
              )}

              <div className={aceitaSetor ? '' : 'col-span-3'}>
                <label className="block text-[11px] text-[#949ba6] mb-1">Qtd.</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={quantidade}
                  onChange={(e) => setQuantidade(Number(e.target.value))}
                  className="w-full border border-[#2d3748] bg-[#0e1218] px-3 py-2 text-xs text-[#f1ede4] focus:outline-none focus:border-[#d4a359]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-[#949ba6] mb-1">
                {aceitaSetor ? 'Pessoa' : 'Supervisora'}{' '}
                <span className="text-[#5e6673]">
                  {aceitaSetor ? '(opcional — deixe vazio para atrelar só ao setor)' : '(opcional — sem ela, vale a clínica)'}
                </span>
              </label>
              <input
                type="text"
                placeholder={aceitaSetor ? 'Nome do colaborador (opcional)' : 'Nome da supervisora (opcional)'}
                value={pessoa}
                onChange={(e) => setPessoa(e.target.value)}
                className="w-full border border-[#2d3748] bg-[#0e1218] px-3 py-2 text-xs text-[#f1ede4] focus:outline-none focus:border-[#d4a359]"
              />
            </div>

            {formatarVinculo(aceitaSetor, setor, pessoa) && (
              <p className="text-[11px] text-[#34d399]">
                Registro: {formatarVinculo(aceitaSetor, setor, pessoa)}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="forma-retirada" className="block text-xs text-[#949ba6] mb-1">
              Retirada / Entrega *
            </label>
            <select
              id="forma-retirada"
              required
              value={formaEfetiva}
              onChange={(e) => setFormaRetirada(e.target.value)}
              disabled={naSede}
              className="w-full border border-[#2d3748] bg-[#090b0f] px-3 py-2 text-sm text-[#f1ede4] focus:outline-none focus:border-[#d4a359] disabled:opacity-70"
            >
              <option value="">Selecione…</option>
              <option value={RETIRADA_TI}>{RETIRADA_TI}</option>
              <option value={ENTREGA_CLINICA}>{ENTREGA_CLINICA}</option>
            </select>
            {orientacao && (
              <p className="mt-1 text-[11px] text-[#949ba6]">
                Observação mantida ao salvar: <span className="text-[#d4a359]/90">{orientacao}</span>
              </p>
            )}
          </div>

          {erro && (
            <Aviso tipo="erro">{erro}</Aviso>
          )}

          <button
            type="submit"
            disabled={criarReserva.isPending}
            className="w-full py-2.5 bg-[#d4a359] hover:bg-[#e0b26b] text-[#090b0f] font-semibold text-xs cursor-pointer transition-colors disabled:opacity-50"
          >
            {editando
              ? criarReserva.isPending
                ? 'Salvando...'
                : 'Salvar alterações'
              : criarReserva.isPending
                ? 'Reservando...'
                : 'Reservar'}
          </button>
          {editando && (
            <button
              type="button"
              disabled={criarReserva.isPending}
              onClick={limparFormulario}
              className="w-full py-2 border border-[#2d3748] bg-[#090b0f] hover:border-[#949ba6] text-xs text-[#949ba6] cursor-pointer transition-colors disabled:opacity-50"
            >
              Cancelar edição
            </button>
          )}
        </form>

        {/* Lista de Reservas */}
        <div className="lg:col-span-7 bg-[#0e1218] border border-[#1f2633] flex flex-col">
          <div className="px-5 py-4 border-b border-[#1f2633] flex items-center justify-between">
            <h2 className="text-base font-bold text-[#f1ede4]">Aguardando Retirada</h2>
            <span className="text-xs text-[#949ba6]">{respostaReservas?.meta.total ?? 0}</span>
          </div>

          <div className="divide-y divide-[#1f2633]">
            {falhouReservas ? (
              <p role="alert" className="p-10 text-center text-xs text-[#f87171]">
                Não foi possível carregar as reservas. Verifique a conexão e tente novamente.
              </p>
            ) : !reservas ? (
              <ListaCarregando />
            ) : reservas.length === 0 ? (
              <p className="p-10 text-center text-xs text-[#5e6673]">Nenhuma reserva pendente.</p>
            ) : (
              reservas.map((r) => (
                <div
                  key={r.id}
                  className={`p-5 flex flex-wrap items-center justify-between gap-4 hover:bg-[#141922] transition-colors ${
                    editando?.id === r.id ? 'border-l-2 border-[#d4a359] bg-[#141922]' : ''
                  }`}
                >
                  <div className="space-y-0.5 max-w-lg">
                    <p className="font-semibold text-sm text-[#f1ede4]">
                      <span className="text-[#d4a359] mr-1.5">{r.quantidade}x</span>
                      {r.item?.nome}
                    </p>
                    <p className="text-xs text-[#949ba6]">
                      {r.solicitante} • {formatarData(r.created_at)}
                    </p>
                    <p className={`text-xs ${r.clinica ? 'text-[#949ba6]' : 'text-[#e5a93c]'}`}>
                      {r.clinica ? r.clinica.nome : 'Sem clínica — informe na entrega'}
                    </p>
                    {r.observacao && (
                      <p className="text-xs text-[#d4a359]/90">{r.observacao}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {r.status === 'reservado' && (
                      <button
                        type="button"
                        disabled={acaoReserva.isPending || editando?.id === r.id}
                        onClick={() => iniciarEdicao(r)}
                        className="px-3 py-1.5 border border-[#d4a359]/40 bg-[#d4a359]/10 hover:bg-[#d4a359] hover:text-[#090b0f] text-xs font-semibold text-[#d4a359] transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {editando?.id === r.id ? 'Editando' : 'Editar'}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={acaoReserva.isPending}
                      onClick={() => entregar(r)}
                      className="px-3.5 py-1.5 border border-[#34d399]/40 bg-[#34d399]/10 hover:bg-[#34d399] hover:text-[#090b0f] text-[#34d399] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                    >
                      Entregar
                    </button>
                    <button
                      type="button"
                      disabled={acaoReserva.isPending}
                      onClick={() => {
                        setMotivoCancelamento('');
                        setCancelando(r);
                      }}
                      className="px-3 py-1.5 border border-[#2d3748] bg-[#090b0f] hover:border-[#f87171] hover:text-[#f87171] text-xs text-[#949ba6] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
          <Paginacao meta={respostaReservas?.meta} onMudar={setPagina} />

          {!!finalizadas?.length && (
            <div className="border-t border-[#1f2633]">
              <h3 className="px-5 pt-4 pb-2 text-xs font-semibold uppercase tracking-wider text-[#949ba6]">
                Finalizadas recentemente
              </h3>
              <div className="divide-y divide-[#1f2633]">
                {finalizadas.map((r) => (
                  <div key={r.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-xs text-[#f1ede4] truncate">
                        <span className="text-[#d4a359] mr-1">{r.quantidade}x</span>
                        {r.item?.nome} <span className="text-[#949ba6]">• {r.solicitante}</span>
                      </p>
                      <p className="text-[11px] text-[#5e6673]">
                        {r.status === 'entregue' ? 'Entregue' : 'Cancelada'}
                        {r.finalizada_em ? ` em ${formatarData(r.finalizada_em)}` : ''}
                        {r.finalizada_por ? ` por ${r.finalizada_por.name}` : ''}
                        {r.clinica ? ` • ${r.clinica.nome}` : ''}
                      </p>
                    </div>
                    {r.saida_estornada && (
                      <span className="px-2 py-0.5 border border-[#e5a93c]/40 bg-[#e5a93c]/10 text-[11px] text-[#e5a93c]">
                        Saída estornada
                      </span>
                    )}
                    {r.status === 'cancelado' && (
                      <button
                        type="button"
                        disabled={acaoReserva.isPending}
                        onClick={() => {
                          if (semAcaoEmCurso()) acaoReserva.mutate({ id: r.id, acao: 'reabrir' });
                        }}
                        title="Cancelada por engano? Volta a aguardar retirada e reserva o item de novo."
                        className="px-2.5 py-1 border border-[#2d3748] bg-[#090b0f] hover:border-[#d4a359] hover:text-[#d4a359] text-xs text-[#949ba6] transition-colors cursor-pointer disabled:opacity-50"
                      >
                        Reabrir
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Confirmação de cancelamento */}
      {cancelando && (
        <div className="fixed inset-0 z-50 janela-fundo bg-[#090b0f]/80 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (semAcaoEmCurso()) {
                acaoReserva.mutate({ id: cancelando.id, acao: 'cancelar', justificativa: motivoCancelamento.trim() || undefined });
              }
            }}
            className="bg-[#0e1218] max-w-md w-full p-6 border border-[#2d3748] space-y-4"
          >
            <h3 className="text-lg font-bold text-[#f1ede4] border-b border-[#1f2633] pb-3">Cancelar retirada?</h3>
            <p className="text-sm text-[#949ba6] leading-relaxed">
              <span className="text-[#d4a359]">{cancelando.quantidade}x</span> {cancelando.item?.nome} para{' '}
              <span className="text-[#f1ede4]">{cancelando.solicitante}</span>. O item volta a ficar disponível no
              estoque. Se foi engano, dá para reabrir em “Finalizadas recentemente”.
            </p>
            <div>
              <label htmlFor="motivo-cancelamento" className="block text-xs text-[#949ba6] mb-1">
                Motivo (opcional)
              </label>
              <input
                id="motivo-cancelamento"
                maxLength={500}
                value={motivoCancelamento}
                onChange={(e) => setMotivoCancelamento(e.target.value)}
                placeholder="Ex: setor desistiu do pedido"
                className="w-full border border-[#2d3748] bg-[#090b0f] px-3 py-2 text-sm text-[#f1ede4] focus:outline-none focus:border-[#d4a359]"
              />
            </div>
            <div className="flex justify-end gap-2.5 pt-2 border-t border-[#1f2633]">
              <button data-fechar-janela
                type="button"
                disabled={acaoReserva.isPending}
                onClick={() => setCancelando(null)}
                className="px-4 py-2 border border-[#2d3748] text-xs text-[#949ba6] hover:text-[#f1ede4] cursor-pointer"
              >
                Voltar
              </button>
              <button
                type="submit"
                disabled={acaoReserva.isPending}
                className="px-5 py-2 font-semibold text-xs cursor-pointer transition-colors disabled:opacity-50 bg-[#f87171] hover:bg-[#ef4444] text-[#090b0f]"
              >
                {acaoReserva.isPending ? 'Cancelando...' : 'Sim, Cancelar'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Entrega de reserva sem clínica */}
      {entregando && (
        <div className="fixed inset-0 z-50 janela-fundo bg-[#090b0f]/80 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!clinicaEntrega) {
                setErroEntrega('Escolha a clínica ou a Sede.');
                return;
              }
              if (semAcaoEmCurso()) {
                acaoReserva.mutate({ id: entregando.id, acao: 'confirmar', clinica_id: Number(clinicaEntrega) });
              }
            }}
            className="bg-[#0e1218] max-w-md w-full p-6 border border-[#2d3748] space-y-4"
          >
            <div className="border-b border-[#1f2633] pb-3">
              <span className="text-xs font-semibold text-[#d4a359]">Entregar</span>
              <h3 className="text-xl font-bold text-[#f1ede4] mt-0.5">
                {entregando.quantidade}x {entregando.item?.nome}
              </h3>
              <p className="text-xs text-[#949ba6]">{entregando.solicitante}</p>
            </div>

            <SeletorClinica
              id="clinica-entrega"
              value={clinicaEntrega}
              onChange={(id) => setClinicaEntrega(id)}
              obrigatorio
            />

            {erroEntrega && (
              <Aviso tipo="erro">{erroEntrega}</Aviso>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-[#1f2633]">
              <button data-fechar-janela
                type="button"
                onClick={() => setEntregando(null)}
                className="px-4 py-2 border border-[#2d3748] text-xs text-[#949ba6] hover:text-[#f1ede4] cursor-pointer"
              >
                Voltar
              </button>
              <button
                type="submit"
                disabled={acaoReserva.isPending}
                className="px-5 py-2 bg-[#d4a359] hover:bg-[#e0b26b] text-[#090b0f] font-semibold text-xs cursor-pointer disabled:opacity-50"
              >
                Confirmar entrega
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
