import { useEffect, useState } from 'react';
import { useAuth } from './hooks/useAuth';
import { Header } from './components/layout/Header';
import { LoginScreen } from './features/auth/LoginScreen';
import { InicioView } from './features/estoque/InicioView';
import { EstoqueView } from './features/estoque/EstoqueView';
import { EquipamentosView } from './features/equipamentos/EquipamentosView';
import { ReservasView } from './features/reservas/ReservasView';
import { HistoricoView } from './features/relatorios/HistoricoView';
import { EquipeView } from './features/relatorios/EquipeView';
import type { Usuario } from './types/estoque';
import type { Aba } from './types/navigation';

export default function App() {
  const { user, loading, login, logout } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#090b0f] text-[#f1ede4] flex items-center justify-center">
        <p className="text-xs uppercase tracking-widest text-[#949ba6] pulsando">Carregando...</p>
      </div>
    );
  }

  if (!user) {
    return <LoginScreen onLogin={login} />;
  }

  return <Painel key={user.id} user={user} onLogout={logout} />;
}

/** Área logada. É remontada a cada login, para não herdar a aba aberta por outro usuário. */
function Painel({ user, onLogout }: { user: Usuario; onLogout: () => void }) {
  const [aba, setAba] = useState<Aba>('inicio');

  // Cada aba começa do topo. Sem `behavior`, segue o CSS: desliza, ou pula na hora com "reduzir movimento".
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [aba]);

  const podeGerir = user.role === 'admin' || user.role === 'gestor';
  const ehAdmin = user.role === 'admin';

  return (
    <div className="min-h-screen bg-[#090b0f] text-[#f1ede4] flex flex-col selection:bg-[#d4a359] selection:text-[#090b0f]">
      <Header
        user={user}
        aba={aba}
        onSelectAba={setAba}
        onLogout={onLogout}
      />

      <main key={aba} className="max-w-[1360px] w-full mx-auto px-5 sm:px-8 lg:px-12 py-8 flex-1 tela-entra">
        {aba === 'inicio' && <InicioView onNavigate={setAba} />}
        {aba === 'estoque' && <EstoqueView podeGerir={podeGerir} />}
        {aba === 'equipamentos' && <EquipamentosView podeGerir={podeGerir} />}
        {aba === 'reservas' && <ReservasView />}
        {aba === 'historico' && <HistoricoView podeGerir={podeGerir} ehAdmin={ehAdmin} />}
        {aba === 'equipe' && ehAdmin && <EquipeView currentUserId={user.id} />}
      </main>
    </div>
  );
}
