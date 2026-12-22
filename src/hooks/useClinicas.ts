import { useQuery } from '@tanstack/react-query';
import { api } from '../services/api';
import type { Clinica } from '../types/estoque';

/** Clínicas e a Sede, já na ordem da API (Sede primeiro). `todas` inclui as desativadas. */
export function useClinicas(todas = false) {
  return useQuery({
    queryKey: ['clinicas', todas],
    queryFn: async () =>
      (await api.get<{ data: Clinica[] }>('/clinicas', { params: todas ? { todas: 1 } : undefined })).data.data,
  });
}

/** Setor do prédio só vale na Sede (ou enquanto nenhuma clínica foi escolhida). */
export function useAceitaSetor(clinicaId: string): boolean {
  const { data } = useClinicas();
  const clinica = data?.find((c) => String(c.id) === clinicaId);
  return !clinica || clinica.sede;
}
