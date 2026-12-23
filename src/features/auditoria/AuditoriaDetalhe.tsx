import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, mensagemDeErro } from '../../services/api';
import { formatarData } from '../../utils/format';
import { Aviso } from '../../components/ui/Aviso';
import { LinhasCarregando } from '../../components/ui/Carregando';
import type { Auditoria, ItemAuditoria, Reconciliacao } from '../../types/estoque';
import { Diferenca, SituacaoAuditoria } from './SituacaoAuditoria';
import { guardarRascunho, lerRascunho, type Rascunho } from '../../utils/rascunhoAuditoria';
import { useAuth } from '../../hooks/useAuth';

type AuditoriaDetalhada = Auditoria & { itens: ItemAuditoria[] };

const MAXIMO = 1_000_000;

const texto = (n: number | null | undefined) => (n === null || n === undefined ? '' : String(n));
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/**
 * Uma auditoria: em andamento, a contagem cega (sem o saldo do sistema), a conferência das diferenças e o
 * fechamento; finalizada, o resultado só para leitura.
 */
export function AuditoriaDetalhe({ auditoriaId, onVoltar }: { auditoriaId: number; onVoltar: () => void }) {
  const qc = useQueryClient();
  const usuarioId = useAuth().user?.id ?? 0;
  // O que foi digitado e ainda não foi salvo, por item. Volta do navegador ao reabrir a auditoria.
  const [rascunho, setRascunho] = useState<Rascunho>(() => lerRascunho(usuarioId, auditoriaId));
  const [conferindo, setConferindo] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [aviso, setAviso] = useState('');
  const [erro, setErro] = useState('');
  const [erroFinalizar, setErroFinalizar] = useState('');

  const { data: auditoria, isLoading, isError } = useQuery({
    queryKey: ['auditoria', auditoriaId],
    queryFn: async () => (await api.get<{ data: AuditoriaDetalhada }>(`/auditorias/${auditoriaId}`)).data.data,
  });
  const emAndamento = auditoria?.status === 'em_andamento';

  // Guarda a contagem por salvar a cada mudança. Numa auditoria finalizada (aqui ou por outra pessoa) não há o que guardar.
  useEffect(() => {
    guardarRascunho(usuarioId, auditoriaId, auditoria && !emAndamento ? {} : rascunho);
  }, [usuarioId, auditoriaId, auditoria, emAndamento, rascunho]);
  const itens = auditoria?.itens ?? [];

  const {
    data: reconciliacao,
    isFetching: carregandoConferencia,
    isError: falhouConferencia,
    refetch: reconferir,
  } = useQuery({
    queryKey: ['auditoria', auditoriaId, 'reconciliacao'],
    queryFn: async () =>
      (await api.get<{ data: Reconciliacao }>(`/auditorias/${auditoriaId}/reconciliacao`)).data.data,
    enabled: conferindo && emAndamento,
  });

  const valorDe = (item: ItemAuditoria) => rascunho[item.item_id] ?? texto(item.quantidade_contada);
  const pendentes = itens.filter((i) => rascunho[i.item_id] !== undefined && rascunho[i.item_id] !== texto(i.quantidade_contada));

  const salvar = useMutation({
    mutationKey: ['salvar-contagem'],
    mutationFn: async () => {
      const enviados = Object.fromEntries(pendentes.map((i) => [i.item_id, rascunho[i.item_id]]));
      await api.post(`/auditorias/${auditoriaId}/contagem`, {
        contagens: Object.entries(enviados).map(([id, valor]) => ({ item_id: Number(id), quantidade_contada: Number(valor) })),
      });
      return enviados;
    },
    onSuccess: async (enviados) => {
      // Espera a contagem nova chegar antes de limpar o que foi digitado: os campos não piscam com o valor antigo.
      await qc.invalidateQueries({ queryKey: ['auditoria', auditoriaId] });
      qc.invalidateQueries({ queryKey: ['auditorias'] });
      // Só sai do rascunho o que foi enviado: o que foi digitado durante o envio continua por salvar.
      setRascunho((r) => Object.fromEntries(Object.entries(r).filter(([id, valor]) => enviados[Number(id)] !== valor)));
      setAviso(`Contagem salva: ${plural(Object.keys(enviados).length, 'item', 'itens')}.`);
    },
    onError: (err) => setErro(mensagemDeErro(err, 'Não foi possível salvar a contagem.')),
  });

  const finalizar = useMutation({
    mutationKey: ['finalizar-auditoria'],
    mutationFn: async () =>
      (await api.post<{ ajustes: unknown[] }>(`/auditorias/${auditoriaId}/finalizar`)).data,
    onSuccess: async (resposta) => {
      // Os ajustes mudam saldos, o histórico e o Início.
      for (const key of ['estoque', 'dashboard', 'movimentacoes', 'catalogo-simples', 'reservas', 'auditorias']) {
        qc.invalidateQueries({ queryKey: [key] });
      }
      await qc.invalidateQueries({ queryKey: ['auditoria', auditoriaId] });
      setConfirmando(false);
      setConferindo(false);
      setAviso(`Auditoria finalizada: ${plural(resposta.ajustes.length, 'ajuste', 'ajustes')} no estoque.`);
    },
    onError: (err) => setErroFinalizar(mensagemDeErro(err, 'Não foi possível finalizar a auditoria.')),
  });

  const digitar = (itemId: number, valor: string) => {
    setRascunho((r) => ({ ...r, [itemId]: valor.trim() }));
    setConferindo(false); // a conferência aberta ficaria com números velhos
    setErro('');
  };

  const salvarContagem = () => {
    setAviso('');
    for (const i of pendentes) {
      const valor = rascunho[i.item_id];
      if (valor === '') {
        setErro(`"${i.nome}" já foi contado: digite a quantidade certa em vez de deixar em branco.`);
        return;
      }
      if (!/^\d+$/.test(valor) || Number(valor) > MAXIMO) {
        setErro(`Quantidade inválida em "${i.nome}": use um número inteiro de 0 a ${MAXIMO.toLocaleString('pt-BR')}.`);
        return;
      }
    }
    if (qc.isMutating({ mutationKey: ['salvar-contagem'] }) === 0) salvar.mutate();
  };

  const voltar = (
    <button type="button" onClick={onVoltar} className="text-xs text-[#949ba6] hover:text-[#d4a359] cursor-pointer">
      ← Voltar às auditorias
    </button>
  );

  if (isError) {
    return (
      <div className="space-y-4">
        {voltar}
        <Aviso tipo="erro">Não foi possível abrir a auditoria.</Aviso>
      </div>
    );
  }

  const categoria = auditoria?.categoria?.nome ?? '';
  const contados = itens.filter((i) => i.quantidade_contada !== null).length;
  const ajustes = itens.filter((i) => (i.diferenca ?? 0) !== 0).length;

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        {voltar}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-[#f1ede4]">Auditoria{categoria && ` · ${categoria}`}</h1>
            {auditoria && (
              <p className="text-xs text-[#949ba6] mt-1">
                Iniciada em {formatarData(auditoria.created_at)}
                {auditoria.iniciador && ` por ${auditoria.iniciador.name}`}
                {auditoria.finalizada_em && ` • finalizada em ${formatarData(auditoria.finalizada_em)}`}
                {auditoria.finalizador && ` por ${auditoria.finalizador.name}`}
              </p>
            )}
            {auditoria?.observacao && <p className="text-xs text-[#f1ede4] mt-1">{auditoria.observacao}</p>}
          </div>
          {auditoria && <SituacaoAuditoria status={auditoria.status} />}
        </div>
      </div>

      {emAndamento && (
        <p className="border-l-2 border-[#e5a93c] bg-[#e5a93c]/10 px-3 py-2 text-xs text-[#e5a93c]">
          Saídas, retiradas e estornos de {categoria} estão bloqueados até a auditoria ser finalizada. Entradas
          continuam valendo e não contam como diferença.
        </p>
      )}

      {aviso && <Aviso tipo="sucesso">{aviso}</Aviso>}

      {(isLoading || emAndamento) && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            salvarContagem();
          }}
          className="border border-[#1f2633] bg-[#0e1218]"
        >
          <div className="px-5 py-4 border-b border-[#1f2633]">
            <h2 className="text-sm font-semibold text-[#f1ede4]">Contagem</h2>
            <p className="text-xs text-[#949ba6] mt-0.5">
              Conte o que há fisicamente e digite a quantidade. O saldo do sistema só aparece na conferência. Item
              em branco não foi contado e fica como está.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#2d3748] bg-[#090b0f] text-xs font-semibold text-[#949ba6]">
                  <th className="py-3 px-4">Item</th>
                  <th className="py-3 px-4 w-44">Quantidade contada</th>
                  <th className="py-3 px-4">Contado por</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1f2633]">
                {isLoading && <LinhasCarregando colunas={3} />}
                {!isLoading && itens.length === 0 && (
                  <tr>
                    <td colSpan={3} className="p-8 text-center text-xs text-[#5e6673]">
                      Esta categoria não tem itens para contar.
                    </td>
                  </tr>
                )}
                {itens.map((i) => {
                  const alterado = pendentes.includes(i);
                  return (
                    <tr key={i.item_id} className={alterado ? 'bg-[#d4a359]/5' : undefined}>
                      <td className="py-2.5 px-4 text-[#f1ede4]">
                        {i.nome}
                        {i.unidade_medida && <span className="ml-1.5 text-[11px] text-[#5e6673]">{i.unidade_medida}</span>}
                      </td>
                      <td className="py-2.5 px-4">
                        <input
                          type="text"
                          inputMode="numeric"
                          aria-label={`Quantidade contada de ${i.nome}`}
                          value={valorDe(i)}
                          onChange={(e) => digitar(i.item_id, e.target.value)}
                          placeholder="—"
                          className={`w-28 border bg-[#090b0f] px-3 py-1.5 text-sm text-right text-[#f1ede4] placeholder:text-[#5e6673] focus:outline-none focus:border-[#d4a359] ${
                            alterado ? 'border-[#d4a359]/60' : 'border-[#2d3748]'
                          }`}
                        />
                      </td>
                      <td className="py-2.5 px-4 text-xs text-[#949ba6]">
                        {alterado ? <span className="text-[#d4a359]">não salvo</span> : (i.contado_por ?? '—')}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="px-5 py-4 border-t border-[#1f2633] space-y-3">
            {erro && <Aviso tipo="erro">{erro}</Aviso>}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-[#949ba6]">
                {!isLoading && `${plural(contados, 'item contado', 'itens contados')} de ${itens.length}`}
                {pendentes.length > 0 && ` • ${plural(pendentes.length, 'alteração', 'alterações')} por salvar`}
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={pendentes.length > 0 || isLoading}
                  title={pendentes.length > 0 ? 'Salve a contagem antes de conferir' : undefined}
                  onClick={() => {
                    setAviso('');
                    setConferindo(true);
                  }}
                  className="px-4 py-2 border border-[#2d3748] hover:border-[#d4a359] hover:text-[#d4a359] text-[#f1ede4] text-xs font-semibold cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-default disabled:hover:border-[#2d3748] disabled:hover:text-[#f1ede4]"
                >
                  Conferir diferenças
                </button>
                <button
                  type="submit"
                  disabled={pendentes.length === 0 || salvar.isPending}
                  className="px-4 py-2 bg-[#d4a359] hover:bg-[#e0b26b] text-[#090b0f] font-semibold text-xs cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-default"
                >
                  {salvar.isPending ? 'Salvando...' : 'Salvar contagem'}
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      {emAndamento && conferindo && (
        <section className="border border-[#1f2633] bg-[#0e1218] aviso-entra">
          <div className="px-5 py-4 border-b border-[#1f2633] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#f1ede4]">Conferência</h2>
              {reconciliacao && (
                <p className="text-xs text-[#949ba6] mt-0.5">
                  {plural(reconciliacao.resumo.itens_contados, 'item contado', 'itens contados')} de{' '}
                  {reconciliacao.resumo.itens_categoria} •{' '}
                  {reconciliacao.resumo.itens_divergentes} com diferença
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setConferindo(false)}
              className="text-xs text-[#949ba6] hover:text-[#f1ede4] cursor-pointer"
            >
              Fechar
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#2d3748] bg-[#090b0f] text-xs font-semibold text-[#949ba6]">
                  <th className="py-3 px-4">Item</th>
                  <th className="py-3 px-4 text-right">Sistema</th>
                  <th className="py-3 px-4 text-right">Reservado</th>
                  <th className="py-3 px-4 text-right">Contado</th>
                  <th className="py-3 px-4 text-right">Diferença</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1f2633]">
                {carregandoConferencia && !reconciliacao && <LinhasCarregando colunas={5} linhas={3} />}
                {falhouConferencia && (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-xs text-[#f87171]">
                      Não foi possível carregar a conferência.
                    </td>
                  </tr>
                )}
                {reconciliacao?.itens.map((l) => (
                  <tr key={l.item_id} className={l.diferenca ? 'bg-[#f87171]/5' : undefined}>
                    <td className="py-2.5 px-4 text-[#f1ede4]">{l.nome}</td>
                    <td className="py-2.5 px-4 text-right text-[#f1ede4]">{l.saldo_sistema}</td>
                    <td className="py-2.5 px-4 text-right text-[#949ba6]">{l.saldo_reservado}</td>
                    <td className="py-2.5 px-4 text-right text-[#f1ede4]">{l.quantidade_contada ?? '—'}</td>
                    <td className="py-2.5 px-4 text-right">
                      <Diferenca valor={l.diferenca} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {reconciliacao && (
            <div className="px-5 py-4 border-t border-[#1f2633] flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-[#949ba6]">
                Para corrigir, mude a contagem acima e salve de novo. Ao finalizar, cada diferença vira um ajuste no
                estoque.
              </p>
              <button
                type="button"
                disabled={carregandoConferencia}
                onClick={async () => {
                  setErroFinalizar('');
                  // Outra pessoa pode ter mudado a contagem depois da conferência: o resumo da janela tem de ser o de agora.
                  const { isError } = await reconferir();
                  if (!isError) setConfirmando(true);
                }}
                className="px-4 py-2 bg-[#d4a359] hover:bg-[#e0b26b] text-[#090b0f] font-semibold text-xs cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-default"
              >
                Finalizar auditoria
              </button>
            </div>
          )}
        </section>
      )}

      {auditoria && !emAndamento && (
        <section className="border border-[#1f2633] bg-[#0e1218]">
          <div className="px-5 py-4 border-b border-[#1f2633]">
            <h2 className="text-sm font-semibold text-[#f1ede4]">Resultado</h2>
            <p className="text-xs text-[#949ba6] mt-0.5">
              {plural(contados, 'item contado', 'itens contados')} de {itens.length} •{' '}
              {plural(ajustes, 'ajuste', 'ajustes')} no estoque
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#2d3748] bg-[#090b0f] text-xs font-semibold text-[#949ba6]">
                  <th className="py-3 px-4">Item</th>
                  <th className="py-3 px-4 text-right">Sistema</th>
                  <th className="py-3 px-4 text-right">Contado</th>
                  <th className="py-3 px-4 text-right">Diferença</th>
                  <th className="py-3 px-4">Contado por</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1f2633]">
                {itens.length === 0 && (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-xs text-[#5e6673]">
                      A categoria não tinha itens.
                    </td>
                  </tr>
                )}
                {itens.map((i) => (
                  <tr key={i.item_id} className={i.diferenca ? 'bg-[#f87171]/5' : undefined}>
                    <td className="py-2.5 px-4 text-[#f1ede4]">{i.nome}</td>
                    <td className="py-2.5 px-4 text-right text-[#f1ede4]">{i.saldo_sistema ?? '—'}</td>
                    <td className="py-2.5 px-4 text-right text-[#f1ede4]">{i.quantidade_contada ?? '—'}</td>
                    <td className="py-2.5 px-4 text-right">
                      <Diferenca valor={i.quantidade_contada === null ? null : (i.diferenca ?? 0)} />
                    </td>
                    <td className="py-2.5 px-4 text-xs text-[#949ba6]">{i.contado_por ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {confirmando && reconciliacao && (
        <div className="fixed inset-0 z-50 janela-fundo bg-[#090b0f]/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="titulo-finalizar" className="bg-[#0e1218] max-w-md w-full p-6 border border-[#2d3748] space-y-4">
            <div className="border-b border-[#1f2633] pb-3">
              <span className="text-xs font-semibold text-[#d4a359]">Finalizar</span>
              <h3 id="titulo-finalizar" className="text-xl font-bold text-[#f1ede4] mt-0.5">
                Auditoria de {categoria}
              </h3>
            </div>
            <p className="text-sm text-[#f1ede4]">
              {reconciliacao.resumo.itens_contados === 0
                ? 'Nenhum item foi contado: a auditoria será encerrada sem ajustes.'
                : reconciliacao.resumo.itens_divergentes === 0
                  ? 'Nenhuma diferença encontrada: a auditoria será encerrada sem ajustes.'
                  : `Serão gerados ${plural(reconciliacao.resumo.itens_divergentes, 'ajuste', 'ajustes')} no estoque, um por item com diferença.`}{' '}
              A categoria volta a aceitar saídas.
            </p>
            <p className="text-xs text-[#f87171]">Isso não pode ser desfeito.</p>

            {erroFinalizar && <Aviso tipo="erro">{erroFinalizar}</Aviso>}

            <div className="flex justify-end gap-2 pt-2 border-t border-[#1f2633]">
              <button data-fechar-janela
                type="button"
                onClick={() => setConfirmando(false)}
                className="px-4 py-2 border border-[#2d3748] text-xs text-[#949ba6] hover:text-[#f1ede4] cursor-pointer"
              >
                Voltar
              </button>
              <button
                type="button"
                disabled={finalizar.isPending}
                onClick={() => {
                  if (qc.isMutating({ mutationKey: ['finalizar-auditoria'] }) === 0) finalizar.mutate();
                }}
                className="px-4 py-2 bg-[#d4a359] hover:bg-[#e0b26b] text-[#090b0f] font-semibold text-xs cursor-pointer disabled:opacity-50"
              >
                {finalizar.isPending ? 'Finalizando...' : 'Finalizar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
