/**
 * Contagem de auditoria digitada e ainda não salva, guardada nesta aba do navegador: trocar de aba do sistema
 * ou recarregar a página não a perde. Some ao salvar, ao finalizar ou ao sair da conta.
 */
const PREFIXO = 'estoque_ti_rascunho_auditoria_';

export type Rascunho = Record<number, string>;

export function lerRascunho(auditoriaId: number): Rascunho {
  try {
    const dados: unknown = JSON.parse(sessionStorage.getItem(PREFIXO + auditoriaId) ?? '{}');
    if (!dados || typeof dados !== 'object') return {};
    return Object.fromEntries(Object.entries(dados).filter(([, valor]) => typeof valor === 'string'));
  } catch {
    return {};
  }
}

export function guardarRascunho(auditoriaId: number, rascunho: Rascunho) {
  try {
    if (Object.keys(rascunho).length > 0) sessionStorage.setItem(PREFIXO + auditoriaId, JSON.stringify(rascunho));
    else sessionStorage.removeItem(PREFIXO + auditoriaId);
  } catch {
    // Armazenamento bloqueado ou cheio: a contagem só não sobrevive à troca de aba.
  }
}

/** Ao sair da conta: a próxima pessoa no mesmo navegador não herda a contagem de outra. */
export function apagarRascunhos() {
  try {
    for (const chave of Object.keys(sessionStorage)) {
      if (chave.startsWith(PREFIXO)) sessionStorage.removeItem(chave);
    }
  } catch {
    // Sem acesso ao armazenamento: não há o que apagar.
  }
}
