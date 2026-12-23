/**
 * Contagem de auditoria digitada e ainda não salva, guardada nesta aba do navegador: trocar de aba do sistema
 * ou recarregar a página não a perde. Some ao salvar, ao finalizar ou ao sair da conta.
 * Cada pessoa tem a sua: se a sessão expirar e outra entrar na mesma aba, ela não vê nem salva em seu nome
 * o que a anterior digitou; quem entra de novo encontra a própria contagem.
 */
const PREFIXO = 'estoque_ti_rascunho_auditoria_';

export type Rascunho = Record<number, string>;

const chave = (usuarioId: number, auditoriaId: number) => `${PREFIXO}${usuarioId}_${auditoriaId}`;

export function lerRascunho(usuarioId: number, auditoriaId: number): Rascunho {
  try {
    const dados: unknown = JSON.parse(sessionStorage.getItem(chave(usuarioId, auditoriaId)) ?? '{}');
    if (!dados || typeof dados !== 'object') return {};
    return Object.fromEntries(Object.entries(dados).filter(([, valor]) => typeof valor === 'string'));
  } catch {
    return {};
  }
}

export function guardarRascunho(usuarioId: number, auditoriaId: number, rascunho: Rascunho) {
  try {
    const k = chave(usuarioId, auditoriaId);
    if (Object.keys(rascunho).length > 0) sessionStorage.setItem(k, JSON.stringify(rascunho));
    else sessionStorage.removeItem(k);
  } catch {
    // Armazenamento bloqueado ou cheio: a contagem só não sobrevive à troca de aba.
  }
}

/** Ao sair da conta, apaga as contagens guardadas de todos que usaram esta aba. */
export function apagarRascunhos() {
  try {
    for (const chave of Object.keys(sessionStorage)) {
      if (chave.startsWith(PREFIXO)) sessionStorage.removeItem(chave);
    }
  } catch {
    // Sem acesso ao armazenamento: não há o que apagar.
  }
}
