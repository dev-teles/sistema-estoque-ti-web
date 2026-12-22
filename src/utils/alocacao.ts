const STORAGE_KEY_SETORES = 'estoque_ti_setores_v1';

export const SETORES_PADRAO = [
  'TI',
  'Financeiro',
  'RH',
  'Comercial',
  'Diretoria',
  'Recepção',
  'Operações',
  'Atendimento',
  'Marketing',
  'Logística',
  'Sala de Reuniões',
];

export function listarSetores(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_SETORES);
    if (!raw) return SETORES_PADRAO;
    const extras = JSON.parse(raw);
    if (!Array.isArray(extras)) return SETORES_PADRAO;
    return Array.from(new Set([...SETORES_PADRAO, ...extras.filter((s) => typeof s === 'string' && s.trim() !== '')]));
  } catch {
    return SETORES_PADRAO;
  }
}

export function registrarSetor(setor: string) {
  const limpo = setor.trim();
  if (!limpo) return;
  try {
    const atuais = listarSetores();
    if (!atuais.some((s) => s.toLowerCase() === limpo.toLowerCase())) {
      localStorage.setItem(STORAGE_KEY_SETORES, JSON.stringify([...atuais, limpo]));
    }
  } catch {
    // ignore storage errors
  }
}

/**
 * Vínculo conforme o local: na Sede, Setor/Pessoa; numa clínica, só a supervisora ("Supervisora: <nome>").
 * Setor do prédio nunca vai para uma clínica.
 */
export function formatarVinculo(naSede: boolean, setor: string, pessoa: string): string {
  if (naSede) return formatarVinculoDestino(setor, pessoa);
  const supervisora = pessoa.trim();
  return supervisora ? `Supervisora: ${supervisora}`.slice(0, 150) : '';
}

/**
 * Formata o vínculo do equipamento/movimentação para envio à API:
 * - Setor + Pessoa -> "Setor: <setor> • Pessoa: <pessoa>"
 * - Apenas Setor   -> "Setor: <setor>"
 * - Apenas Pessoa  -> "<pessoa>"
 */
/** Desfaz formatarVinculo: separa setor e pessoa (ou supervisora) do texto gravado. */
export function lerVinculo(texto: string): { setor: string; pessoa: string } {
  const t = texto.trim();
  const supervisora = t.match(/^Supervisora:\s*(.*)$/);
  if (supervisora) return { setor: '', pessoa: supervisora[1] };
  const setorEPessoa = t.match(/^Setor:\s*(.*?)\s*•\s*Pessoa:\s*(.*)$/);
  if (setorEPessoa) return { setor: setorEPessoa[1], pessoa: setorEPessoa[2] };
  const soSetor = t.match(/^Setor:\s*(.*)$/);
  if (soSetor) return { setor: soSetor[1], pessoa: '' };
  return { setor: '', pessoa: t };
}

export function formatarVinculoDestino(setor: string, pessoa: string): string {
  const s = setor.trim();
  const p = pessoa.trim();

  if (s && p) {
    return `Setor: ${s} • Pessoa: ${p}`.slice(0, 150);
  }
  if (s) {
    return `Setor: ${s}`.slice(0, 150);
  }
  if (p) {
    return p.slice(0, 150);
  }
  return '';
}
