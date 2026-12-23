import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, setOnUnauthorized } from '../services/api';
import { apagarRascunhos } from '../utils/rascunhoAuditoria';
import type { Usuario } from '../types/estoque';

interface AuthContextData {
  user: Usuario | null;
  loading: boolean;
  login: (email: string, password: string, website?: string) => Promise<void>;
  logout: () => Promise<void>;
  /** Relê a própria conta: depois de editar o próprio nome ou e-mail na Equipe, o topo da tela acompanha. */
  recarregarUsuario: () => Promise<void>;
}

const AuthContext = createContext<AuthContextData | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [user, setUser] = useState<Usuario | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Limpa eventual token legado que tenha ficado no localStorage
    localStorage.removeItem('estoque_ti_token');

    setOnUnauthorized(() => setUser(null));

    // Validação estritamente server-side via cookie HttpOnly (estoque_ti_jwt)
    api
      .get<{ data: Usuario }>('/auth/me')
      .then((res) => setUser(res.data.data))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));

    return () => setOnUnauthorized(null);
  }, []);

  const login = async (email: string, password: string, website?: string) => {
    const res = await api.post<{ user: Usuario }>('/auth/login', {
      email,
      password,
      website: website || undefined,
    });
    // Dados em cache podem ser de outro usuário que usou este navegador.
    qc.clear();
    setUser(res.data.user);
  };

  const recarregarUsuario = async () => {
    const res = await api.get<{ data: Usuario }>('/auth/me');
    setUser(res.data.data);
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      apagarRascunhos();
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, recarregarUsuario }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextData {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth deve ser utilizado dentro de AuthProvider');
  return ctx;
}
