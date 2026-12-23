import { useEffect, useRef, useState } from 'react';
import { api, mensagemDeErro } from '../../services/api';
import type { Usuario } from '../../types/estoque';
import type { Aba } from '../../types/navigation';
import { Aviso } from '../ui/Aviso';

interface HeaderProps {
  user: Usuario;
  aba: Aba;
  onSelectAba: (aba: Aba) => void;
  onLogout: () => void;
}

export function Header({
  user,
  aba,
  onSelectAba,
  onLogout,
}: HeaderProps) {
  const ehAdmin = user.role === 'admin';
  const [modalSenha, setModalSenha] = useState(false);
  const [senhaAtual, setSenhaAtual] = useState('');
  const [novaSenha, setNovaSenha] = useState('');
  const [confirmarSenha, setConfirmarSenha] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');

  const handleAlterarSenha = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro('');
    setSucesso('');
    if (novaSenha !== confirmarSenha) {
      setErro('A confirmação não é igual à nova senha.');
      return;
    }
    setSalvando(true);
    try {
      await api.post('/auth/change-password', {
        current_password: senhaAtual,
        password: novaSenha,
      });
      setSenhaAtual('');
      setNovaSenha('');
      setConfirmarSenha('');
      setSucesso('Senha alterada com sucesso.');
    } catch (err: any) {
      setErro(mensagemDeErro(err, 'Erro ao alterar senha.'));
    } finally {
      setSalvando(false);
    }
  };

  const abas: { id: Aba; label: string; visivel: boolean }[] = [
    { id: 'inicio', label: 'Início', visivel: true },
    { id: 'estoque', label: 'Estoque e Itens', visivel: true },
    { id: 'equipamentos', label: 'Equipamentos', visivel: true },
    { id: 'reservas', label: 'Retiradas', visivel: true },
    { id: 'historico', label: 'Histórico', visivel: true },
    { id: 'auditoria', label: 'Auditoria', visivel: true },
    { id: 'equipe', label: 'Equipe de TI', visivel: ehAdmin },
  ];

  // No celular as abas rolam de lado: a borda esmaece do lado em que há mais abas escondidas.
  const navRef = useRef<HTMLElement>(null);
  const [escondidas, setEscondidas] = useState({ esquerda: false, direita: false });
  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const medir = () =>
      setEscondidas({
        esquerda: nav.scrollLeft > 4,
        direita: nav.scrollLeft + nav.clientWidth < nav.scrollWidth - 4,
      });
    medir();
    document.fonts?.ready.then(medir); // a largura das abas só fica certa depois que a fonte carrega
    nav.addEventListener('scroll', medir, { passive: true });
    window.addEventListener('resize', medir);
    return () => {
      nav.removeEventListener('scroll', medir);
      window.removeEventListener('resize', medir);
    };
  }, []);
  const esmaecer = escondidas.esquerda || escondidas.direita
    ? `linear-gradient(to right, ${escondidas.esquerda ? 'transparent, black 28px' : 'black'}, ${
        escondidas.direita ? 'black calc(100% - 28px), transparent' : 'black'
      })`
    : undefined;

  return (
    <>
      <header className="sticky top-0 z-30 bg-[#090b0f]/95 backdrop-blur-md border-b border-[#1f2633]">
        <div className="max-w-[1360px] mx-auto px-5 sm:px-8 lg:px-12 lg:h-20 flex flex-wrap lg:flex-nowrap items-center justify-between gap-x-4 xl:gap-6">
          <button
            type="button"
            onClick={() => onSelectAba('inicio')}
            className="h-16 lg:h-20 flex items-center shrink-0 cursor-pointer group"
          >
            <img
              src="/logo.png"
              alt="Estoque T.I."
              className="h-10 sm:h-11 w-auto object-contain transition-opacity group-hover:opacity-85"
            />
          </button>

          <nav
            ref={navRef}
            style={{ maskImage: esmaecer, WebkitMaskImage: esmaecer }}
            className="order-last lg:order-none w-full lg:w-auto flex items-center lg:h-full overflow-x-auto no-scrollbar xl:shrink-0 border-t lg:border-t-0 lg:border-x border-[#1f2633]/60 lg:px-1 xl:px-4">
            {abas
              .filter((a) => a.visivel)
              .map((item) => {
                const ativo = aba === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectAba(item.id)}
                    className={`relative h-11 lg:h-20 px-2.5 lg:px-2 xl:px-4 flex items-center text-[13px] xl:text-sm whitespace-nowrap transition-colors cursor-pointer ${
                      ativo
                        ? 'text-[#f1ede4] font-semibold'
                        : 'text-[#949ba6] hover:text-[#f1ede4]'
                    }`}
                  >
                    <span>{item.label}</span>
                    {ativo && (
                      <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#d4a359]" />
                    )}
                  </button>
                );
              })}
          </nav>

          {/* O menu não encolhe (xl:shrink-0): quem cede espaço é o nome, que é cortado com "…". */}
          <div className="flex items-center gap-4 min-w-0">
            <div className="text-right hidden xl:block min-w-0 max-w-[160px]">
              <p className="text-xs font-semibold text-[#f1ede4] leading-tight truncate" title={user.name}>
                {user.name}
              </p>
              <p className="text-[11px] text-[#d4a359] mt-0.5 truncate">
                {user.role_label}
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setErro('');
                setSucesso('');
                setSenhaAtual('');
                setNovaSenha('');
                setConfirmarSenha('');
                setModalSenha(true);
              }}
              className="shrink-0 px-3 py-2 border border-[#2d3748] bg-[#0e1218] hover:border-[#d4a359] hover:text-[#d4a359] text-xs font-medium text-[#949ba6] transition-colors cursor-pointer"
            >
              Senha
            </button>

            <button
              type="button"
              onClick={onLogout}
              className="shrink-0 px-3.5 py-2 border border-[#2d3748] bg-[#0e1218] hover:border-[#f87171]/60 hover:text-[#f87171] text-xs font-medium text-[#949ba6] transition-colors cursor-pointer"
            >
              Sair
            </button>
          </div>
        </div>
      </header>

      {/* Fora do <header>: o backdrop-blur dele prenderia a janela fixa à altura do cabeçalho. */}
      {modalSenha && (
        <div className="fixed inset-0 z-50 janela-fundo bg-[#090b0f]/80 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleAlterarSenha}
            className="bg-[#0e1218] max-w-sm w-full p-6 border border-[#2d3748] space-y-4"
          >
            <h3 className="text-lg font-bold text-[#f1ede4] border-b border-[#1f2633] pb-3">
              Alterar Minha Senha
            </h3>

            <div>
              <label htmlFor="senha-atual" className="block text-xs text-[#949ba6] mb-1">Senha atual</label>
              <input id="senha-atual"
                type="password"
                required
                autoComplete="current-password"
                value={senhaAtual}
                onChange={(e) => setSenhaAtual(e.target.value)}
                className="w-full border border-[#2d3748] bg-[#090b0f] px-3 py-2 text-sm text-[#f1ede4] focus:outline-none focus:border-[#d4a359]"
              />
            </div>

            <div>
              <label htmlFor="senha-nova" className="block text-xs text-[#949ba6] mb-1">Nova senha (mín. 8 caracteres)</label>
              <input id="senha-nova"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={novaSenha}
                onChange={(e) => setNovaSenha(e.target.value)}
                className="w-full border border-[#2d3748] bg-[#090b0f] px-3 py-2 text-sm text-[#f1ede4] focus:outline-none focus:border-[#d4a359]"
              />
            </div>

            <div>
              <label htmlFor="senha-confirmacao" className="block text-xs text-[#949ba6] mb-1">Confirmar nova senha</label>
              <input id="senha-confirmacao"
                type="password"
                required
                autoComplete="new-password"
                value={confirmarSenha}
                onChange={(e) => setConfirmarSenha(e.target.value)}
                className="w-full border border-[#2d3748] bg-[#090b0f] px-3 py-2 text-sm text-[#f1ede4] focus:outline-none focus:border-[#d4a359]"
              />
            </div>

            {erro && (
              <Aviso tipo="erro">{erro}</Aviso>
            )}

            {sucesso && (
              <Aviso tipo="sucesso">{sucesso}</Aviso>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-[#1f2633]">
              <button data-fechar-janela
                type="button"
                onClick={() => setModalSenha(false)}
                className="px-4 py-2 border border-[#2d3748] text-xs text-[#949ba6] hover:text-[#f1ede4] cursor-pointer"
              >
                Fechar
              </button>
              <button
                type="submit"
                disabled={salvando}
                className="px-5 py-2 bg-[#d4a359] hover:bg-[#e0b26b] text-[#090b0f] font-semibold text-xs cursor-pointer disabled:opacity-50"
              >
                {salvando ? 'Salvando...' : 'Salvar'}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
