import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, mensagemDeErro } from '../../services/api';
import type { PreviaImportacao, TipoEquipamento } from '../../types/estoque';

const TAMANHO_MAXIMO = 2 * 1024 * 1024;

const TIPOS: Record<TipoEquipamento, string> = { notebook: 'Notebook', impressora: 'Impressora', outro: 'Outro' };

function enviar<T>(url: string, arquivo: File) {
  const dados = new FormData();
  dados.append('arquivo', arquivo);
  // Sobrepõe o JSON padrão do cliente; o navegador completa o "boundary".
  return api.post<{ data: T }>(url, dados, { headers: { 'Content-Type': 'multipart/form-data' } });
}

interface Props {
  onFechar: () => void;
  onImportado: (mensagem: string) => void;
}

export function ImportarPlanilhaModal({ onFechar, onImportado }: Props) {
  const qc = useQueryClient();
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [erro, setErro] = useState('');

  const previa = useMutation({
    mutationFn: async (f: File) => (await enviar<PreviaImportacao>('/equipamentos/importar/previa', f)).data.data,
    onError: (err) => setErro(mensagemDeErro(err, 'Não foi possível ler a planilha.')),
  });

  const importar = useMutation({
    mutationKey: ['importar-equipamentos'],
    mutationFn: async (f: File) =>
      (await enviar<{ importados: number; ignorados: number }>('/equipamentos/importar', f)).data.data,
    onSuccess: ({ importados, ignorados }) => {
      qc.invalidateQueries({ queryKey: ['equipamentos'] });
      onImportado(
        `${importados} ${importados === 1 ? 'equipamento importado' : 'equipamentos importados'}` +
          (ignorados > 0 ? `, ${ignorados} ${ignorados === 1 ? 'linha ignorada' : 'linhas ignoradas'}.` : '.'),
      );
    },
    onError: (err) => setErro(mensagemDeErro(err, 'Não foi possível importar a planilha.')),
  });

  const escolher = (f: File | undefined) => {
    setErro('');
    previa.reset();
    setArquivo(null);
    if (!f) return;
    if (!f.name.toLowerCase().endsWith('.xlsx')) {
      setErro('Escolha uma planilha .xlsx.');
      return;
    }
    if (f.size > TAMANHO_MAXIMO) {
      setErro('A planilha excede o tamanho máximo permitido (2 MB).');
      return;
    }
    setArquivo(f);
    previa.mutate(f);
  };

  const dados = previa.data;
  const semSetor = dados?.novos.filter((l) => l.setor === 'Sem setor').length ?? 0;

  return (
    <div className="fixed inset-0 z-50 bg-[#090b0f]/80 backdrop-blur-xs flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-importar"
        className="bg-[#0e1218] max-w-4xl w-full max-h-[90vh] flex flex-col p-6 border border-[#2d3748] space-y-4"
      >
        <h3 id="titulo-importar" className="text-xl font-bold text-[#f1ede4] border-b border-[#1f2633] pb-3">
          Importar planilha
        </h3>

        <div>
          <label htmlFor="arquivo-planilha" className="block text-xs text-[#949ba6] mb-1">
            Arquivo .xlsx com as colunas Setor, Patrimônio e Equipamento (tudo entra na Sede Grupo RioMais)
          </label>
          <input
            id="arquivo-planilha"
            type="file"
            accept=".xlsx"
            disabled={importar.isPending}
            onChange={(e) => escolher(e.target.files?.[0])}
            className="w-full border border-[#2d3748] bg-[#090b0f] px-3 py-2 text-sm text-[#f1ede4] file:mr-3 file:border-0 file:bg-[#d4a359] file:px-3 file:py-1 file:text-xs file:font-semibold file:text-[#090b0f] file:cursor-pointer"
          />
        </div>

        {erro && (
          <div role="alert" className="border-l-2 border-[#f87171] bg-[#f87171]/10 px-3 py-2 text-xs text-[#f87171]">
            {erro}
          </div>
        )}

        {previa.isPending && <p className="py-6 text-center text-xs text-[#5e6673]">Lendo a planilha...</p>}

        {dados && (
          <>
            <p className="text-sm text-[#f1ede4]">
              <strong>{dados.encontrados}</strong> encontrados •{' '}
              <strong className="text-[#34d399]">{dados.novos.length}</strong> para importar
              {semSetor > 0 && <> ({semSetor} sem setor)</>} •{' '}
              <strong className="text-[#949ba6]">{dados.ignorados.length}</strong> ignorados
            </p>

            {dados.avisos.map((aviso) => (
              <div key={aviso} className="border-l-2 border-[#e5a93c] bg-[#e5a93c]/10 px-3 py-2 text-xs text-[#e5a93c]">
                {aviso}
              </div>
            ))}

            <div className="overflow-auto border border-[#1f2633] min-h-0">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0">
                  <tr className="border-b border-[#2d3748] bg-[#090b0f] font-semibold text-[#949ba6]">
                    <th className="py-2 px-3">Patrimônio</th>
                    <th className="py-2 px-3">Equipamento</th>
                    <th className="py-2 px-3">Tipo</th>
                    <th className="py-2 px-3">Setor</th>
                    <th className="py-2 px-3">Pessoa</th>
                    <th className="py-2 px-3">Observação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1f2633]">
                  {[...dados.ignorados, ...dados.novos].map((l) => (
                    <tr key={l.local} className={l.motivo ? 'text-[#5e6673]' : 'text-[#f1ede4]'}>
                      <td className="py-2 px-3 font-mono">{l.patrimonio ?? '—'}</td>
                      <td className="py-2 px-3">{l.modelo ?? '—'}</td>
                      <td className="py-2 px-3">{l.tipo ? TIPOS[l.tipo] : '—'}</td>
                      <td className={`py-2 px-3 ${l.setor === 'Sem setor' ? 'text-[#e5a93c]' : ''}`}>{l.setor}</td>
                      <td className="py-2 px-3">{l.pessoa ?? '—'}</td>
                      <td className="py-2 px-3">{l.motivo ? `Ignorado (${l.local}): ${l.motivo}` : l.observacao}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-[#1f2633]">
          <button
            type="button"
            disabled={importar.isPending}
            onClick={onFechar}
            className="px-4 py-2 border border-[#2d3748] text-xs text-[#949ba6] hover:text-[#f1ede4] cursor-pointer disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!arquivo || !dados?.novos.length || importar.isPending}
            onClick={() => {
              setErro('');
              if (arquivo && qc.isMutating({ mutationKey: ['importar-equipamentos'] }) === 0) importar.mutate(arquivo);
            }}
            className="px-5 py-2 bg-[#d4a359] hover:bg-[#e0b26b] text-[#090b0f] font-semibold text-xs cursor-pointer disabled:opacity-50 disabled:cursor-default"
          >
            {importar.isPending
              ? 'Importando...'
              : dados && !dados.novos.length
                ? 'Nada novo para importar'
                : `Importar${dados ? ` ${dados.novos.length}` : ''}`}
          </button>
        </div>
      </div>
    </div>
  );
}
