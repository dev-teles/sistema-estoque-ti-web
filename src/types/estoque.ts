/** Admin ou Operador de TI. O Operador de TI é guardado como "gestor" (o antigo Gestor de TI). */
export type Role = 'admin' | 'gestor';

export interface Usuario {
  id: number;
  name: string;
  email: string;
  role: Role;
  role_label: string;
  ativo: boolean;
  ultimo_login_em?: string | null;
}

export interface Categoria {
  id: number;
  nome: string;
  descricao?: string | null;
  itens_count?: number;
}

export interface Clinica {
  id: number;
  nome: string;
  endereco?: string | null;
  ativa: boolean;
  sede: boolean;
}

/** Resumo da clínica (ou Sede) gravado na baixa ou na reserva. */
export type ClinicaResumo = { id: number; nome: string } | null;

export interface ItemCatalogo {
  id: number;
  nome: string;
  numero_serie?: string | null;
  descricao?: string | null;
  categoria_id: number;
  categoria?: { id: number; nome: string };
  unidade_medida?: string;
  quantidade_minima: number;
  lead_time_dias: number;
  ativo?: boolean;
  saldo_fisico?: number;
  saldo_disponivel?: number;
}

export interface UnidadeEstoque {
  id: number;
  item: ItemCatalogo;
  saldo_fisico: number;
  saldo_reservado?: number;
  saldo_disponivel: number;
  status_reposicao: 'regular' | 'alerta' | 'critico';
  atualizado_em?: string;
}

export type TipoMovimentacao =
  | 'entrada'
  | 'saida'
  | 'reserva'
  | 'cancelamento_reserva'
  | 'estorno'
  | 'ajuste_auditoria';

export interface Movimentacao {
  id: number;
  tipo: TipoMovimentacao;
  motivo?: 'consumo' | 'transferencia' | 'dano' | null;
  quantidade: number;
  delta_fisico: number;
  delta_reservado: number;
  saldo_fisico_apos: number;
  saldo_reservado_apos: number;
  valor_unitario?: string | null;
  item?: { id: number; nome: string; unidade_medida: string };
  user?: { id: number; name: string };
  clinica_id?: number | null;
  clinica?: ClinicaResumo;
  reserva_id?: number | null;
  auditoria_id?: number | null;
  movimentacao_estornada_id?: number | null;
  estornada?: boolean;
  destino?: string | null;
  justificativa?: string | null;
  created_at: string;
}

export interface Reserva {
  id: number;
  item_id: number;
  item?: { id: number; nome: string; unidade_medida: string };
  solicitante: string;
  clinica_id?: number | null;
  clinica?: ClinicaResumo;
  quantidade: number;
  status: 'reservado' | 'entregue' | 'cancelado';
  /** Entregue cuja saída foi estornada depois (só na listagem). */
  saida_estornada?: boolean;
  observacao?: string | null;
  criado_por?: { id: number; name: string };
  finalizada_por?: { id: number; name: string } | null;
  finalizada_em?: string | null;
  created_at: string;
}

export type StatusAuditoria = 'em_andamento' | 'finalizada';

/** Auditoria de estoque de uma categoria. */
export interface Auditoria {
  id: number;
  categoria_id: number;
  categoria?: { id: number; nome: string };
  status: StatusAuditoria;
  observacao?: string | null;
  iniciador?: { id: number; name: string } | null;
  finalizador?: { id: number; name: string } | null;
  finalizada_em?: string | null;
  created_at: string;
  contagens_count?: number;
}

/** Item a contar. O saldo do sistema e a diferença só vêm depois de finalizado (contagem cega). */
export interface ItemAuditoria {
  item_id: number;
  nome: string;
  unidade_medida?: string;
  quantidade_contada: number | null;
  contado_por?: string | null;
  saldo_sistema?: number | null;
  diferenca?: number | null;
}

export interface Reconciliacao {
  itens: {
    item_id: number;
    nome: string;
    unidade_medida?: string;
    saldo_sistema: number;
    saldo_reservado: number;
    quantidade_contada: number | null;
    diferenca: number | null;
  }[];
  resumo: { itens_categoria: number; itens_contados: number; itens_divergentes: number };
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
}

export type TipoEquipamento = 'notebook' | 'impressora' | 'outro';
export type StatusEquipamento = 'em_uso' | 'disponivel' | 'manutencao' | 'baixado';

export interface Equipamento {
  id: number;
  tipo: TipoEquipamento;
  item_id?: number | null;
  item?: { id: number; nome: string } | null;
  /** Local: a Sede (com setor do prédio) ou uma clínica (só com a supervisora, em `pessoa`). */
  clinica_id: number | null;
  clinica?: { id: number; nome: string; sede: boolean } | null;
  modelo: string;
  patrimonio: string;
  numero_serie?: string | null;
  setor: string | null;
  pessoa?: string | null;
  status: StatusEquipamento;
  observacao?: string | null;
  user?: { id: number; name: string } | null;
  created_at: string;
  updated_at: string;
}

export interface LinhaPlanilha {
  local: string;
  patrimonio: string | null;
  modelo: string | null;
  tipo: TipoEquipamento | null;
  setor: string;
  pessoa: string | null;
  observacao: string | null;
  motivo?: string;
}

export interface PreviaImportacao {
  encontrados: number;
  novos: LinhaPlanilha[];
  ignorados: LinhaPlanilha[];
  avisos: string[];
}
