import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, mensagemDeErro } from '../../services/api';
import { useClinicas } from '../../hooks/useClinicas';
import type { Clinica } from '../../types/estoque';
import { ListaCarregando } from '../../components/ui/Carregando';
import { Aviso } from '../../components/ui/Aviso';

const inputClass =
  'w-full border border-[#2d3748] bg-[#090b0f] px-3 py-2 text-xs text-[#f1ede4] placeholder:text-[#5e6673] focus:outline-none focus:border-[#d4a359]';

/** Gestão das clínicas (só o admin): adicionar, renomear e ativar/desativar. Não há exclusão. */
export function ClinicasModal({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const { data: clinicas, isLoading } = useClinicas(true);
  const [nome, setNome] = useState('');
  const [endereco, setEndereco] = useState('');
  const [editando, setEditando] = useState<{ id: number; nome: string; endereco: string } | null>(null);
  const [erro, setErro] = useState('');
  // Desativar pede um segundo clique: a clínica some das retiradas, das saídas e dos equipamentos novos.
  const [desativando, setDesativando] = useState<number | null>(null);

  const aoSalvar = () => {
    // Histórico, reservas e equipamentos mostram o nome da clínica.
    for (const key of ['clinicas', 'movimentacoes', 'reservas', 'equipamentos']) {
      qc.invalidateQueries({ queryKey: [key] });
    }
    setErro('');
  };

  const criar = useMutation({
    mutationKey: ['salvar-clinica'],
    mutationFn: async () => {
      await api.post('/clinicas', { nome, endereco: endereco || null });
    },
    onSuccess: () => {
      aoSalvar();
      setNome('');
      setEndereco('');
    },
    onError: (err: any) => setErro(mensagemDeErro(err, 'Erro ao cadastrar clínica.')),
  });

  const atualizar = useMutation({
    mutationKey: ['salvar-clinica'],
    mutationFn: async ({ id, dados }: { id: number; dados: Partial<Pick<Clinica, 'nome' | 'endereco' | 'ativa'>> }) => {
      await api.put(`/clinicas/${id}`, dados);
    },
    onSuccess: () => {
      aoSalvar();
      setEditando(null);
      setDesativando(null);
    },
    onError: (err: any) => {
      setDesativando(null);
      setErro(mensagemDeErro(err, 'Erro ao salvar clínica.'));
    },
  });

  const livre = () => qc.isMutating({ mutationKey: ['salvar-clinica'] }) === 0;

  return (
    <div className="fixed inset-0 z-50 janela-fundo bg-[#090b0f]/80 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-[#0e1218] max-w-lg w-full max-h-[85vh] flex flex-col p-6 border border-[#2d3748] space-y-4">
        <h3 className="text-xl font-bold text-[#f1ede4] border-b border-[#1f2633] pb-3">Clínicas</h3>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (livre()) criar.mutate();
          }}
          className="p-3 bg-[#090b0f] border border-[#1f2633] space-y-2"
        >
          <span className="text-xs font-medium text-[#d4a359]">Nova clínica</span>
          <input
            type="text"
            required
            maxLength={150}
            aria-label="Nome da clínica"
            placeholder="Nome (ex: Clínica Centro)"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            className={inputClass}
          />
          <div className="flex gap-2">
            <input
              type="text"
              maxLength={255}
              aria-label="Endereço ou bairro"
              placeholder="Endereço ou bairro (opcional)"
              value={endereco}
              onChange={(e) => setEndereco(e.target.value)}
              className={inputClass}
            />
            <button
              type="submit"
              disabled={criar.isPending}
              className="px-4 py-2 bg-[#d4a359] hover:bg-[#e0b26b] text-[#090b0f] font-semibold text-xs cursor-pointer shrink-0 disabled:opacity-50"
            >
              Adicionar
            </button>
          </div>
        </form>

        {erro && (
          <Aviso tipo="erro">{erro}</Aviso>
        )}

        <div className="divide-y divide-[#1f2633] overflow-y-auto">
          {isLoading ? (
            <ListaCarregando />
          ) : (
            clinicas?.map((c) =>
              editando?.id === c.id ? (
                <form
                  key={c.id}
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (livre()) {
                      atualizar.mutate({ id: c.id, dados: { nome: editando.nome, endereco: editando.endereco || null } });
                    }
                  }}
                  className="py-3 space-y-2"
                >
                  <input
                    type="text"
                    required
                    maxLength={150}
                    aria-label="Nome da clínica"
                    value={editando.nome}
                    onChange={(e) => setEditando({ ...editando, nome: e.target.value })}
                    className={inputClass}
                  />
                  <input
                    type="text"
                    maxLength={255}
                    aria-label="Endereço ou bairro"
                    placeholder="Endereço ou bairro (opcional)"
                    value={editando.endereco}
                    onChange={(e) => setEditando({ ...editando, endereco: e.target.value })}
                    className={inputClass}
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditando(null)}
                      className="px-3 py-1.5 border border-[#2d3748] text-xs text-[#949ba6] hover:text-[#f1ede4] cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={atualizar.isPending}
                      className="px-3 py-1.5 bg-[#d4a359] hover:bg-[#e0b26b] text-[#090b0f] font-semibold text-xs cursor-pointer disabled:opacity-50"
                    >
                      Salvar
                    </button>
                  </div>
                </form>
              ) : (
                <div key={c.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className={`text-sm font-semibold truncate ${c.ativa ? 'text-[#f1ede4]' : 'text-[#5e6673]'}`}>
                      {c.nome}
                      {c.sede && <span className="ml-2 text-[11px] font-medium text-[#d4a359]">Sede</span>}
                      {!c.ativa && <span className="ml-2 text-[11px] font-medium text-[#5e6673]">Desativada</span>}
                    </p>
                    {c.endereco && <p className="text-xs text-[#949ba6] truncate">{c.endereco}</p>}
                    {desativando === c.id && (
                      <p className="text-xs text-[#f87171] mt-0.5">
                        Novas retiradas, saídas e equipamentos não poderão usar esta clínica.
                      </p>
                    )}
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setErro('');
                        setEditando({ id: c.id, nome: c.nome, endereco: c.endereco ?? '' });
                      }}
                      className="px-3 py-1.5 border border-[#2d3748] hover:border-[#d4a359] text-[#949ba6] hover:text-[#d4a359] text-xs cursor-pointer"
                    >
                      Editar
                    </button>
                    {!c.sede && desativando === c.id && (
                      <button
                        type="button"
                        onClick={() => setDesativando(null)}
                        className="px-3 py-1.5 border border-[#2d3748] text-[#949ba6] hover:text-[#f1ede4] text-xs cursor-pointer"
                      >
                        Voltar
                      </button>
                    )}
                    {!c.sede && (
                      <button
                        type="button"
                        disabled={atualizar.isPending}
                        onClick={() => {
                          if (c.ativa && desativando !== c.id) {
                            setErro('');
                            setDesativando(c.id);
                            return;
                          }
                          if (livre()) atualizar.mutate({ id: c.id, dados: { ativa: !c.ativa } });
                        }}
                        className={`px-3 py-1.5 border text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                          c.ativa
                            ? 'border-[#f87171]/40 bg-[#f87171]/10 text-[#f87171]'
                            : 'border-[#34d399]/40 bg-[#34d399]/10 text-[#34d399]'
                        }`}
                      >
                        {!c.ativa ? 'Ativar' : desativando === c.id ? 'Confirmar desativação' : 'Desativar'}
                      </button>
                    )}
                  </div>
                </div>
              ),
            )
          )}
        </div>

        <div className="flex justify-end pt-2 border-t border-[#1f2633]">
          <button data-fechar-janela
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-[#2d3748] text-xs text-[#949ba6] hover:text-[#f1ede4] cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
