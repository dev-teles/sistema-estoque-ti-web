import axios from 'axios';
import type { PaginatedResponse } from '../types/estoque';

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  withCredentials: true,
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
});

let onUnauthorized: (() => void) | null = null;

export function setOnUnauthorized(handler: (() => void) | null) {
  onUnauthorized = handler;
}

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err?.response?.status === 401 && onUnauthorized) {
      onUnauthorized();
    }
    return Promise.reject(err);
  },
);

/** Percorre todas as páginas (a API devolve no máximo 100 registros por vez). */
export async function buscarTodasPaginas<T>(url: string, params: Record<string, unknown> = {}): Promise<T[]> {
  const itens: T[] = [];
  let pagina = 1;
  let ultima = 1;
  do {
    const { data } = await api.get<PaginatedResponse<T>>(url, { params: { ...params, per_page: 100, page: pagina } });
    itens.push(...data.data);
    ultima = data.meta.last_page;
    pagina += 1;
  } while (pagina <= ultima);
  return itens;
}

/** Primeira mensagem de validação da API, a mensagem geral ou, sem resposta da API, a mensagem do próprio sistema. */
export function mensagemDeErro(err: any, padrao: string): string {
  const errors = err?.response?.data?.errors;
  const primeiro = errors ? (Object.values(errors).flat()[0] as string) : null;
  // Falhas de rede do axios vêm em inglês ("Network Error"): nelas vale a mensagem padrão.
  const local = !axios.isAxiosError(err) && err?.message;
  return primeiro || err?.response?.data?.message || local || padrao;
}

export interface AuvoTarefa {
  task_id: number;
  solicitante: string;
  orientacao?: string | null;
  modo_demo?: boolean;
}

export async function buscarTarefaAuvo(rawId: string): Promise<AuvoTarefa> {
  const idLimpo = rawId.replace(/\D/g, '');
  if (!idLimpo) {
    throw new Error('Informe o nº da tarefa.');
  }
  const res = await api.get<{ data: AuvoTarefa }>(`/auvo/tarefas/${idLimpo}`);
  return res.data.data;
}
