import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, buscarTodasPaginas, mensagemDeErro } from '../../services/api';
import { useClinicas } from '../../hooks/useClinicas';
import { useAuth } from '../../hooks/useAuth';
import { SeletorClinica } from '../clinicas/SeletorClinica';
import { listarSetores, registrarSetor } from '../../utils/alocacao';
import { hojeLocalIso } from '../../utils/format';
import { ImportarPlanilhaModal } from './ImportarPlanilhaModal';
import type {
  Equipamento,
  StatusEquipamento,
  TipoEquipamento,
} from '../../types/estoque';
import { LinhasCarregando } from '../../components/ui/Carregando';
import { Aviso } from '../../components/ui/Aviso';

const TIPO_CONFIG: Record<TipoEquipamento, { label: string; cor: string }> = {
  notebook: {
    label: 'Notebook',
    cor: 'border-[#60a5fa]/40 bg-[#60a5fa]/10 text-[#60a5fa]',
  },
  impressora: {
    label: 'Impressora',
    cor: 'border-[#d4a359]/40 bg-[#d4a359]/10 text-[#d4a359]',
  },
  outro: {
    label: 'Outro',
    cor: 'border-[#949ba6]/40 bg-[#949ba6]/10 text-[#949ba6]',
  },
};

const STATUS_CONFIG: Record<StatusEquipamento, { label: string; cor: string; dot: string }> = {
  em_uso: {
    label: 'Em uso',
    cor: 'border-[#34d399]/40 bg-[#34d399]/10 text-[#34d399]',
    dot: 'bg-[#34d399]',
  },
  disponivel: {
    label: 'Disponível (TI)',
    cor: 'border-[#60a5fa]/40 bg-[#60a5fa]/10 text-[#60a5fa]',
    dot: 'bg-[#60a5fa]',
  },
  manutencao: {
    label: 'Manutenção',
    cor: 'border-[#e5a93c]/40 bg-[#e5a93c]/10 text-[#e5a93c]',
    dot: 'bg-[#e5a93c]',
  },
  baixado: {
    label: 'Baixado',
    cor: 'border-[#f87171]/40 bg-[#f87171]/10 text-[#f87171]',
    dot: 'bg-[#f87171]',
  },
};

const SEM_SETOR = 'Sem setor';

/** Equipamento numa clínica: não tem setor do prédio, e a pessoa é a supervisora. */
const naClinica = (eq: Equipamento) => !!eq.clinica && !eq.clinica.sede;

/** Mesma regra do filtro "sem_responsavel" da API. */
const semResponsavel = (eq: Pick<Equipamento, 'pessoa' | 'status' | 'tipo' | 'setor'>) =>
  !eq.pessoa && eq.status === 'em_uso' && (eq.tipo === 'notebook' || eq.setor === SEM_SETOR);

/** Texto exibido quando não há pessoa vinculada. */
const textoSemPessoa = (eq: Equipamento) => {
  if (semResponsavel(eq)) return 'Sem responsável';
  if (eq.status !== 'em_uso') return '—';
  return naClinica(eq) ? 'Uso da clínica' : 'Uso do setor';
};

/** Pessoa (na Sede) ou supervisora (numa clínica), como aparece na lista e na planilha. */
const textoPessoa = (eq: Equipamento) => {
  if (!eq.pessoa) return textoSemPessoa(eq);
  return naClinica(eq) ? `Supervisora: ${eq.pessoa}` : eq.pessoa;
};

export function EquipamentosView() {
  const qc = useQueryClient();
  const ehAdmin = useAuth().user?.role === 'admin';
  const [search, setSearch] = useState('');
  const [filtroTipo, setFiltroTipo] = useState('');
  const [filtroSetor, setFiltroSetor] = useState('');
  const [filtroLocal, setFiltroLocal] = useState('');
  const [filtroStatus, setFiltroStatus] = useState('');
  const [soSemResponsavel, setSoSemResponsavel] = useState(false);

  // Modal Cadastro / Edição / Transferência
  const [modalAberto, setModalAberto] = useState(false);
  const [editando, setEditando] = useState<Equipamento | null>(null);
  const [tipo, setTipo] = useState<TipoEquipamento>('notebook');
  const [modelo, setModelo] = useState('');
  const [numeroSerie, setNumeroSerie] = useState('');
  const [patrimonio, setPatrimonio] = useState('');
  const [clinicaId, setClinicaId] = useState('');
  const [setor, setSetor] = useState('');
  const [pessoa, setPessoa] = useState('');
  const [status, setStatus] = useState<StatusEquipamento>('em_uso');
  const [observacao, setObservacao] = useState('');
  const [erroForm, setErroForm] = useState('');

  // Modal Confirmação de Exclusão
  const [excluindo, setExcluindo] = useState<Equipamento | null>(null);

  // Modal Importação de planilha
  const [importando, setImportando] = useState(false);
  const [aviso, setAviso] = useState('');

  const { data: equipamentos = [], isLoading, isError } = useQuery({
    queryKey: ['equipamentos', search, filtroTipo, filtroLocal, filtroSetor, filtroStatus, soSemResponsavel],
    queryFn: () =>
      buscarTodasPaginas<Equipamento>('/equipamentos', {
        search: search || undefined,
        tipo: filtroTipo || undefined,
        clinica_id: filtroLocal || undefined,
        setor: filtroSetor || undefined,
        status: filtroStatus || undefined,
        sem_responsavel: soSemResponsavel ? 1 : undefined,
      }),
  });

  const { data: setores = [] } = useQuery({
    queryKey: ['equipamentos', 'setores'],
    queryFn: async () =>
      (await api.get<{ setores: string[] }>('/equipamentos', { params: { per_page: 1 } })).data.setores,
  });

  // Filtro: todas as clínicas, inclusive desativadas (ainda podem ter equipamentos).
  const { data: todasClinicas = [] } = useClinicas(true);
  const filtroEmClinica = todasClinicas.some((c) => String(c.id) === filtroLocal && !c.sede);

  // Formulário: setor do prédio só na Sede (ou enquanto nenhum local foi escolhido); numa clínica, supervisora.
  const { data: clinicasAtivas = [] } = useClinicas();
  const localDoForm =
    clinicasAtivas.find((c) => String(c.id) === clinicaId) ??
    (editando?.clinica && String(editando.clinica.id) === clinicaId ? editando.clinica : undefined);
  const formNaSede = !clinicaId || !!localDoForm?.sede;

  const setoresExistentes = Array.from(
    new Set([...listarSetores(), ...setores]),
  ).sort((a, b) => a.localeCompare(b, 'pt-BR'));

  const abrirModal = (eq: Equipamento | null) => {
    setEditando(eq);
    setTipo(eq?.tipo ?? 'notebook');
    setModelo(eq?.modelo ?? '');
    setNumeroSerie(eq?.numero_serie ?? '');
    setPatrimonio(eq?.patrimonio ?? '');
    setClinicaId(eq?.clinica_id ? String(eq.clinica_id) : '');
    setSetor(eq?.setor ?? '');
    setPessoa(eq?.pessoa ?? '');
    setStatus(eq?.status ?? 'em_uso');
    setObservacao(eq?.observacao ?? '');
    setErroForm('');
    setModalAberto(true);
  };

  const salvarEquipamento = useMutation({
    mutationFn: async () => {
      if (!/^\d{4}$/.test(patrimonio.trim())) {
        throw new Error('O número de patrimônio deve ter exatamente 4 dígitos (ex: 2136).');
      }
      if (formNaSede && setor.trim()) {
        registrarSetor(setor);
      }
      const payload = {
        tipo,
        modelo: modelo.trim(),
        patrimonio: patrimonio.trim(),
        numero_serie: numeroSerie.trim() || null,
        clinica_id: Number(clinicaId),
        setor: formNaSede ? setor.trim() : null,
        pessoa: pessoa.trim() || null,
        status,
        observacao: observacao.trim() || null,
      };
      if (editando) {
        await api.put(`/equipamentos/${editando.id}`, payload);
      } else {
        await api.post('/equipamentos', payload);
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['equipamentos'] });
      setModalAberto(false);
      setEditando(null);
      setErroForm('');
    },
    onError: (err: any) => {
      setErroForm(mensagemDeErro(err, 'Erro ao salvar equipamento.'));
    },
  });

  const removerEquipamento = useMutation({
    mutationFn: async (id: number) => {
      await api.delete(`/equipamentos/${id}`);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['equipamentos'] });
      setExcluindo(null);
    },
    onError: () => qc.invalidateQueries({ queryKey: ['equipamentos'] }),
  });

  const exportarExcel = async () => {
    const hoje = hojeLocalIso();
    const totalCols = 9;
    const rows: any[][] = [
      [
        { v: 'SISTEMA DE GESTÃO DE ESTOQUE DE TI — EQUIPAMENTOS POR LOCAL, SETOR E PESSOA', s: 'title' },
        ...Array(totalCols - 1).fill({ v: '', s: 'title' }),
      ],
      [
        {
          v: `Emitido em: ${new Date().toLocaleString('pt-BR')}   |   Total Listado: ${equipamentos.length} equipamento(s)`,
          s: 'subtitle',
        },
        ...Array(totalCols - 1).fill({ v: '', s: 'subtitle' }),
      ],
      [
        { v: 'TOTAL LISTADO', s: 'kpiLabel' },
        { v: '', s: 'kpiLabel' },
        { v: 'NOTEBOOKS', s: 'kpiLabel' },
        { v: 'IMPRESSORAS', s: 'kpiLabel' },
        { v: 'EM USO', s: 'kpiLabel' },
        { v: 'DISPONÍVEL / MANUT.', s: 'kpiLabel' },
        null,
        null,
        null,
      ],
      [
        { v: equipamentos.length, t: 'n', s: 'kpiValueInt' },
        { v: '', s: 'kpiValueInt' },
        { v: equipamentos.filter((e) => e.tipo === 'notebook').length, t: 'n', s: 'kpiValueInt' },
        { v: equipamentos.filter((e) => e.tipo === 'impressora').length, t: 'n', s: 'kpiValueInt' },
        { v: equipamentos.filter((e) => e.status === 'em_uso').length, t: 'n', s: 'kpiValueInt' },
        {
          v: equipamentos.filter((e) => e.status === 'disponivel' || e.status === 'manutencao').length,
          t: 'n',
          s: 'kpiValueInt',
        },
        null,
        null,
        null,
      ],
      [],
      [
        { v: 'Tipo', s: 'headerCenter' },
        { v: 'Equipamento / Modelo', s: 'header' },
        { v: 'Patrimônio', s: 'headerCenter' },
        { v: 'Número de Série', s: 'header' },
        { v: 'Local', s: 'header' },
        { v: 'Setor', s: 'header' },
        { v: 'Pessoa / Supervisora', s: 'header' },
        { v: 'Status', s: 'headerCenter' },
        { v: 'Observação', s: 'header' },
      ],
    ];

    equipamentos.forEach((eq, idx) => {
      const alt = idx % 2 === 1;
      const statusStyle =
        eq.status === 'em_uso'
          ? 'statusRegular'
          : eq.status === 'manutencao'
            ? 'statusAlerta'
            : eq.status === 'baixado'
              ? 'statusCritico'
              : 'statusPedido';
      rows.push([
        { v: TIPO_CONFIG[eq.tipo]?.label ?? eq.tipo, s: alt ? 'textCenterAlt' : 'textCenter' },
        { v: eq.modelo, s: alt ? 'textBoldAlt' : 'textBold' },
        { v: eq.patrimonio, s: alt ? 'textCenterAlt' : 'textCenter' },
        { v: eq.numero_serie || '—', s: alt ? 'textAlt' : 'text' },
        { v: eq.clinica?.nome ?? '—', s: alt ? 'textAlt' : 'text' },
        { v: eq.setor || '—', s: alt ? 'textBoldAlt' : 'textBold' },
        { v: textoPessoa(eq), s: alt ? 'textAlt' : 'text' },
        { v: STATUS_CONFIG[eq.status]?.label ?? eq.status, s: statusStyle },
        { v: eq.observacao || '', s: alt ? 'textAlt' : 'text' },
      ]);
    });

    // O gerador de planilhas só é baixado no primeiro download.
    let baixarPlanilhaXlsx;
    try {
      ({ baixarPlanilhaXlsx } = await import('../../utils/relatoriosExcel'));
    } catch {
      window.alert('Não foi possível gerar a planilha. Recarregue a página e tente de novo.');
      return;
    }
    baixarPlanilhaXlsx(`equipamentos_${hoje}.xlsx`, {
      sheetName: 'Equipamentos',
      colWidths: [15, 32, 15, 24, 24, 22, 30, 18, 32],
      rows,
      merges: ['A1:I1', 'A2:I2', 'A3:B3', 'A4:B4'],
      freezeRow: 6,
      autoFilterRef: `A6:I${Math.max(7, 6 + equipamentos.length)}`,
      landscape: true,
    });
  };

  const totalNotebooks = equipamentos.filter((e) => e.tipo === 'notebook').length;
  const totalImpressoras = equipamentos.filter((e) => e.tipo === 'impressora').length;
  const totalEmUso = equipamentos.filter((e) => e.status === 'em_uso' && e.setor !== SEM_SETOR).length;
  const totalSemSetor = equipamentos.filter((e) => e.status === 'em_uso' && e.setor === SEM_SETOR).length;
  const totalOutros = equipamentos.length - totalNotebooks - totalImpressoras;
  const totalManutencao = equipamentos.filter((e) => e.status === 'manutencao').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-[#f1ede4]">Equipamentos (Patrimônio)</h1>
          <p className="text-xs text-[#949ba6] mt-1">
            Notebooks, impressoras e outros com patrimônio de 4 dígitos: na Sede por setor e pessoa, nas clínicas por supervisora.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={equipamentos.length === 0}
            onClick={exportarExcel}
            className="px-3.5 py-2 border border-[#2d3748] bg-[#0e1218] hover:border-[#d4a359] hover:text-[#d4a359] text-[#f1ede4] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40"
          >
            ⬇ Exportar Planilha (.xlsx)
          </button>
          <button
            type="button"
            onClick={() => {
              setAviso('');
              setImportando(true);
            }}
            className="px-3.5 py-2 border border-[#2d3748] bg-[#0e1218] hover:border-[#d4a359] hover:text-[#d4a359] text-[#f1ede4] text-xs font-semibold transition-colors cursor-pointer"
          >
            ⬆ Importar Planilha (.xlsx)
          </button>
          <button
            type="button"
            onClick={() => abrirModal(null)}
            className="px-4 py-2 bg-[#d4a359] hover:bg-[#e0b26b] text-[#090b0f] font-semibold text-xs cursor-pointer transition-colors"
          >
            + Novo Equipamento
          </button>
        </div>
      </div>

      {aviso && (
        <Aviso tipo="sucesso">{aviso}</Aviso>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-5 border border-[#1f2633] bg-[#0e1218] divide-y md:divide-y-0 md:divide-x divide-[#1f2633]">
        <div className="p-4 col-span-2 md:col-span-1">
          <span className="text-xs text-[#949ba6]">Total</span>
          <p className="text-2xl font-bold text-[#f1ede4] mt-1">{equipamentos.length}</p>
          {totalOutros > 0 && (
            <p className="text-[11px] text-[#949ba6]">
              inclui {totalOutros} {totalOutros === 1 ? 'outro' : 'outros'}
            </p>
          )}
        </div>
        <div className="p-4">
          <span className="text-xs text-[#949ba6]">Notebooks</span>
          <p className="text-2xl font-bold text-[#60a5fa] mt-1">{totalNotebooks}</p>
        </div>
        <div className="p-4">
          <span className="text-xs text-[#949ba6]">Impressoras</span>
          <p className="text-2xl font-bold text-[#d4a359] mt-1">{totalImpressoras}</p>
        </div>
        <div className="p-4">
          <span className="text-xs text-[#949ba6]">Em uso</span>
          <p className="text-2xl font-bold text-[#34d399] mt-1">{totalEmUso}</p>
          {totalSemSetor > 0 && <p className="text-[11px] text-[#e5a93c]">+ {totalSemSetor} sem setor</p>}
        </div>
        <div className="p-4">
          <span className="text-xs text-[#949ba6]">Em manutenção</span>
          <p className="text-2xl font-bold text-[#e5a93c] mt-1">{totalManutencao}</p>
        </div>
      </div>

      {/* Filtros */}
      <div className="bg-[#0e1218] p-3.5 border border-[#1f2633] space-y-3">
        <input
          type="search"
          aria-label="Buscar equipamento"
          placeholder="Buscar por patrimônio (ex: 2136), pessoa, supervisora, setor, clínica, modelo ou nº de série..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full border border-[#2d3748] bg-[#090b0f] px-3.5 py-2 text-sm text-[#f1ede4] placeholder:text-[#5e6673] focus:outline-none focus:border-[#d4a359]"
        />

        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <div>
            <select
              aria-label="Filtrar por tipo"
              value={filtroTipo}
              onChange={(e) => setFiltroTipo(e.target.value)}
              className="w-full border border-[#2d3748] bg-[#090b0f] px-3 py-2 text-sm text-[#f1ede4] focus:outline-none focus:border-[#d4a359]"
            >
              <option value="">Todos os tipos</option>
              <option value="notebook">Notebooks</option>
              <option value="impressora">Impressoras</option>
              <option value="outro">Outros</option>
            </select>
          </div>

          <div>
            <select
              aria-label="Filtrar por local"
              value={filtroLocal}
              onChange={(e) => {
                setFiltroLocal(e.target.value);
                // Clínica não tem setor do prédio.
                if (todasClinicas.some((c) => String(c.id) === e.target.value && !c.sede)) setFiltroSetor('');
              }}
              className="w-full border border-[#2d3748] bg-[#090b0f] px-3 py-2 text-sm text-[#f1ede4] focus:outline-none focus:border-[#d4a359]"
            >
              <option value="">Todos os locais</option>
              {todasClinicas.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.ativa ? c.nome : `${c.nome} (desativada)`}
                </option>
              ))}
            </select>
          </div>

          <div>
            <select
              aria-label="Filtrar por setor"
              value={filtroSetor}
              disabled={filtroEmClinica}
              onChange={(e) => setFiltroSetor(e.target.value)}
              className="w-full border border-[#2d3748] bg-[#090b0f] px-3 py-2 text-sm text-[#f1ede4] focus:outline-none focus:border-[#d4a359] disabled:opacity-40"
            >
              <option value="">Todos os setores</option>
              {setores.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <select
              aria-label="Filtrar por status"
              value={filtroStatus}
              onChange={(e) => setFiltroStatus(e.target.value)}
              className="w-full border border-[#2d3748] bg-[#090b0f] px-3 py-2 text-sm text-[#f1ede4] focus:outline-none focus:border-[#d4a359]"
            >
              <option value="">Todos os status</option>
              <option value="em_uso">Em uso</option>
              <option value="disponivel">Disponível (TI)</option>
              <option value="manutencao">Manutenção</option>
              <option value="baixado">Baixado</option>
            </select>
          </div>

          <button
            type="button"
            aria-pressed={soSemResponsavel}
            onClick={() => setSoSemResponsavel((v) => !v)}
            className={`col-span-2 md:col-span-1 border px-3 py-2 text-sm whitespace-nowrap transition-colors cursor-pointer ${
              soSemResponsavel
                ? 'border-[#e5a93c] bg-[#e5a93c]/10 text-[#e5a93c]'
                : 'border-[#2d3748] bg-[#090b0f] text-[#949ba6] hover:text-[#f1ede4]'
            }`}
          >
            Sem responsável
          </button>
        </div>
      </div>

      {/* Tabela */}
      <div className="bg-[#0e1218] border border-[#1f2633] overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-[#2d3748] bg-[#090b0f] text-xs font-semibold text-[#949ba6]">
              <th className="py-3 px-2 xl:px-4">Tipo</th>
              <th className="py-3 px-2 xl:px-4">Equipamento / Modelo</th>
              <th className="py-3 px-2 xl:px-4">Patrimônio</th>
              <th className="py-3 px-2 xl:px-4">Local</th>
              <th className="py-3 px-2 xl:px-4">Setor</th>
              <th className="py-3 px-2 xl:px-4">Pessoa / Supervisora</th>
              <th className="py-3 px-2 xl:px-4">Status</th>
              <th className="md:sticky right-0 bg-[#090b0f] py-3 px-2 xl:px-4 text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1f2633]">
            {isLoading ? (
              <LinhasCarregando colunas={8} />
            ) : isError ? (
              <tr>
                <td colSpan={8} className="p-10 text-center text-xs text-[#f87171]">
                  Não foi possível carregar os equipamentos. Atualize a página para tentar de novo.
                </td>
              </tr>
            ) : equipamentos.length === 0 && (search || filtroTipo || filtroLocal || filtroSetor || filtroStatus || soSemResponsavel) ? (
              <tr>
                <td colSpan={8} className="p-10 text-center text-xs text-[#5e6673]">
                  Nenhum equipamento encontrado com esses filtros.
                </td>
              </tr>
            ) : equipamentos.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-10 text-center text-xs text-[#5e6673]">
                  Nenhum equipamento cadastrado ainda. Clique em "+ Novo Equipamento" para vincular notebooks e impressoras por local, setor, pessoa e número de série.
                </td>
              </tr>
            ) : (
              equipamentos.map((eq) => {
                const tipoInfo = TIPO_CONFIG[eq.tipo] ?? TIPO_CONFIG.outro;
                const statusInfo = STATUS_CONFIG[eq.status] ?? STATUS_CONFIG.em_uso;

                return (
                  <tr key={eq.id} className="group hover:bg-[#141922] transition-colors">
                    <td className="py-3.5 px-2 xl:px-4 whitespace-nowrap">
                      <span className={`inline-block px-2 py-0.5 border text-xs font-medium ${tipoInfo.cor}`}>
                        {tipoInfo.label}
                      </span>
                    </td>
                    <td className="py-3.5 px-2 xl:px-4">
                      <p className="font-semibold text-[#f1ede4]">{eq.modelo}</p>
                      {(eq.numero_serie || eq.observacao) && (
                        <p className="text-[11px] text-[#5e6673]">
                          {eq.numero_serie ? `S/N: ${eq.numero_serie}` : ''}
                          {eq.numero_serie && eq.observacao ? ' • ' : ''}
                          {eq.observacao || ''}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-2 xl:px-4 font-mono text-sm font-bold text-[#d4a359] whitespace-nowrap">
                      {eq.patrimonio}
                    </td>
                    <td className="py-3.5 px-2 xl:px-4 text-xs text-[#949ba6]">{eq.clinica?.nome ?? '—'}</td>
                    <td
                      className={`py-3.5 px-2 xl:px-4 font-medium ${eq.setor === SEM_SETOR ? 'text-[#e5a93c]' : eq.setor ? 'text-[#f1ede4]' : 'text-[#5e6673]'}`}
                    >
                      {eq.setor || '—'}
                    </td>
                    <td className="py-3.5 px-2 xl:px-4 text-xs">
                      {eq.pessoa ? (
                        <span className="text-[#f1ede4] font-medium">{textoPessoa(eq)}</span>
                      ) : (
                        <span className={semResponsavel(eq) ? 'text-[#e5a93c]' : 'text-[#5e6673] italic'}>
                          {textoSemPessoa(eq)}
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-2 xl:px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 border text-xs font-medium ${statusInfo.cor}`}
                      >
                        <span className={`w-1.5 h-1.5 ${statusInfo.dot}`} />
                        {statusInfo.label}
                      </span>
                    </td>
                    <td className="md:sticky right-0 bg-[#0e1218] group-hover:bg-[#141922] py-3.5 px-2 xl:px-4 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => abrirModal(eq)}
                        className="px-2.5 py-1 border border-[#2d3748] bg-[#090b0f] hover:border-[#d4a359] hover:text-[#d4a359] text-xs text-[#f1ede4] transition-colors cursor-pointer"
                      >
                        Editar / Transferir
                      </button>
                      {/* Excluir apaga de vez: só o Admin (a API recusa o Operador de TI). */}
                      {ehAdmin && (
                        <button
                          type="button"
                          onClick={() => {
                            removerEquipamento.reset();
                            setExcluindo(eq);
                          }}
                          className="px-2.5 py-1 border border-[#2d3748] bg-[#090b0f] hover:border-[#f87171] hover:text-[#f87171] text-xs text-[#949ba6] transition-colors cursor-pointer"
                        >
                          Excluir
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Modal Cadastro / Edição */}
      {modalAberto && (
        <div className="fixed inset-0 z-50 janela-fundo bg-[#090b0f]/85 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              salvarEquipamento.mutate();
            }}
            className="bg-[#0e1218] max-w-lg w-full p-6 border border-[#2d3748] space-y-4 max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-[#1f2633] pb-3">
              <h3 className="text-lg font-bold text-[#f1ede4]">
                {editando ? 'Editar / Transferir Equipamento' : 'Novo Equipamento'}
              </h3>
              <button data-fechar-janela
                type="button"
                onClick={() => setModalAberto(false)}
                className="px-2 py-0.5 border border-[#2d3748] text-xs text-[#949ba6] hover:text-[#f1ede4] cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#949ba6] mb-1">Tipo *</label>
                <select
                  value={tipo}
                  onChange={(e) => setTipo(e.target.value as TipoEquipamento)}
                  className="w-full border border-[#2d3748] bg-[#090b0f] px-3 py-2 text-sm text-[#f1ede4] focus:outline-none focus:border-[#d4a359]"
                >
                  <option value="notebook">Notebook</option>
                  <option value="impressora">Impressora</option>
                  <option value="outro">Outro Eletrônico</option>
                </select>
              </div>

              <div>
                <label className="block text-xs text-[#949ba6] mb-1">Status *</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as StatusEquipamento)}
                  className="w-full border border-[#2d3748] bg-[#090b0f] px-3 py-2 text-sm text-[#f1ede4] focus:outline-none focus:border-[#d4a359]"
                >
                  <option value="em_uso">Em uso</option>
                  <option value="disponivel">Disponível (TI)</option>
                  <option value="manutencao">Manutenção</option>
                  <option value="baixado">Baixado</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs text-[#949ba6] mb-1">
                Equipamento / Modelo *
              </label>
              <input
                type="text"
                required
                placeholder={
                  tipo === 'notebook'
                    ? 'Ex: Notebook Dell Latitude 5430'
                    : tipo === 'impressora'
                      ? 'Ex: Impressora HP LaserJet Pro M404dn'
                      : 'Ex: Monitor Dell 24"'
                }
                value={modelo}
                onChange={(e) => setModelo(e.target.value)}
                className="w-full border border-[#2d3748] bg-[#090b0f] px-3 py-2 text-sm text-[#f1ede4] focus:outline-none focus:border-[#d4a359]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#949ba6] mb-1">
                  Patrimônio (4 dígitos) *
                </label>
                <input
                  type="text"
                  required
                  inputMode="numeric"
                  maxLength={4}
                  pattern="\d{4}"
                  title="Use exatamente 4 dígitos (ex: 2136)."
                  placeholder="Ex: 2136"
                  value={patrimonio}
                  onChange={(e) => setPatrimonio(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  className="w-full border border-[#2d3748] bg-[#090b0f] px-3 py-2 text-sm font-mono text-[#f1ede4] focus:outline-none focus:border-[#d4a359]"
                />
              </div>

              <div>
                <label className="block text-xs text-[#949ba6] mb-1">
                  Número de Série <span className="text-[#5e6673]">(opcional)</span>
                </label>
                <input
                  type="text"
                  placeholder="Opcional"
                  value={numeroSerie}
                  onChange={(e) => setNumeroSerie(e.target.value)}
                  className="w-full border border-[#2d3748] bg-[#090b0f] px-3 py-2 text-sm font-mono text-[#f1ede4] focus:outline-none focus:border-[#d4a359]"
                />
              </div>
            </div>

            <SeletorClinica
              id="local-equipamento"
              value={clinicaId}
              obrigatorio
              atual={editando?.clinica}
              onChange={(id, clinica) => {
                // Setor e pessoa são de um local; trocar de local começa do zero (numa clínica, sem setor).
                setClinicaId(id);
                if (clinica && !clinica.sede) setSetor('');
                if (id !== clinicaId) setPessoa('');
              }}
            />

            {formNaSede ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#949ba6] mb-1">Setor *</label>
                  <input
                    type="text"
                    required
                    list="setores-equipamentos-list"
                    placeholder="Ex: Financeiro, RH, TI..."
                    value={setor}
                    onChange={(e) => setSetor(e.target.value)}
                    className="w-full border border-[#2d3748] bg-[#090b0f] px-3 py-2 text-sm text-[#f1ede4] focus:outline-none focus:border-[#d4a359]"
                  />
                  <datalist id="setores-equipamentos-list">
                    {setoresExistentes.map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs text-[#949ba6] mb-1">
                    Pessoa <span className="text-[#5e6673]">(opcional)</span>
                  </label>
                  <input
                    type="text"
                    placeholder={
                      tipo === 'impressora'
                        ? 'Opcional (deixe vazio se for do setor)'
                        : 'Nome do colaborador'
                    }
                    value={pessoa}
                    onChange={(e) => setPessoa(e.target.value)}
                    className="w-full border border-[#2d3748] bg-[#090b0f] px-3 py-2 text-sm text-[#f1ede4] focus:outline-none focus:border-[#d4a359]"
                  />
                </div>
              </div>
            ) : (
              <div>
                <label htmlFor="supervisora-equipamento" className="block text-xs text-[#949ba6] mb-1">
                  Supervisora <span className="text-[#5e6673]">(opcional)</span>
                </label>
                <input
                  id="supervisora-equipamento"
                  type="text"
                  placeholder="Nome da supervisora (opcional)"
                  value={pessoa}
                  onChange={(e) => setPessoa(e.target.value)}
                  className="w-full border border-[#2d3748] bg-[#090b0f] px-3 py-2 text-sm text-[#f1ede4] focus:outline-none focus:border-[#d4a359]"
                />
              </div>
            )}

            <div>
              <label className="block text-xs text-[#949ba6] mb-1">Observação (opcional)</label>
              <input
                type="text"
                placeholder="Ex: Com carregador original, IP 192.168.100.50..."
                value={observacao}
                onChange={(e) => setObservacao(e.target.value)}
                className="w-full border border-[#2d3748] bg-[#090b0f] px-3 py-2 text-sm text-[#f1ede4] focus:outline-none focus:border-[#d4a359]"
              />
            </div>

            {semResponsavel({ pessoa: pessoa.trim(), status, tipo, setor: formNaSede ? setor.trim() : null }) && (
              <div className="border-l-2 border-[#e5a93c] bg-[#e5a93c]/10 px-3 py-2 text-xs text-[#e5a93c] aviso-entra">
                Sem {formNaSede ? 'pessoa' : 'supervisora'} informada: pode salvar, mas o equipamento aparecerá
                como "Sem responsável".
              </div>
            )}

            {erroForm && (
              <Aviso tipo="erro">{erroForm}</Aviso>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-[#1f2633]">
              <button
                type="button"
                onClick={() => setModalAberto(false)}
                className="px-4 py-2 border border-[#2d3748] text-xs text-[#949ba6] hover:text-[#f1ede4] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={salvarEquipamento.isPending}
                className="px-5 py-2 bg-[#d4a359] hover:bg-[#e0b26b] text-[#090b0f] font-semibold text-xs cursor-pointer disabled:opacity-50"
              >
                {salvarEquipamento.isPending ? 'Salvando...' : 'Salvar'}
              </button>
            </div>
          </form>
        </div>
      )}

      {importando && (
        <ImportarPlanilhaModal
          onFechar={() => setImportando(false)}
          onImportado={(mensagem) => {
            setImportando(false);
            setAviso(mensagem);
          }}
        />
      )}

      {/* Modal Confirmação de Exclusão */}
      {excluindo && (
        <div className="fixed inset-0 z-50 janela-fundo bg-[#090b0f]/85 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#0e1218] max-w-md w-full p-6 border border-[#2d3748] space-y-4">
            <h3 className="text-lg font-bold text-[#f1ede4] border-b border-[#1f2633] pb-3">
              Confirmar Exclusão
            </h3>
            <p className="text-sm text-[#949ba6]">
              Tem certeza que deseja excluir o equipamento{' '}
              <strong className="text-[#f1ede4]">{excluindo.modelo}</strong> (Patrimônio:{' '}
              <strong className="text-[#d4a359] font-mono">{excluindo.patrimonio}</strong>)?
            </p>
            {removerEquipamento.isError && (
              <Aviso tipo="erro">{mensagemDeErro(removerEquipamento.error, 'Não foi possível excluir o equipamento.')}</Aviso>
            )}
            <div className="flex justify-end gap-2 pt-2 border-t border-[#1f2633]">
              <button data-fechar-janela
                type="button"
                onClick={() => setExcluindo(null)}
                className="px-4 py-2 border border-[#2d3748] text-xs text-[#949ba6] hover:text-[#f1ede4] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={removerEquipamento.isPending}
                onClick={() => removerEquipamento.mutate(excluindo.id)}
                className="px-5 py-2 bg-[#f87171] hover:bg-[#ef4444] text-[#090b0f] font-semibold text-xs cursor-pointer disabled:opacity-50"
              >
                {removerEquipamento.isPending ? 'Excluindo...' : 'Sim, Excluir'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
