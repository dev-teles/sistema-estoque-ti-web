import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  /** Em volta do sistema inteiro: ocupa a tela e só oferece recarregar. */
  telaCheia?: boolean;
}

interface Estado {
  erro: Error | null;
}

const BOTAO =
  'px-4 py-2 text-xs font-semibold cursor-pointer transition-colors';

/**
 * Se uma tela quebra ao desenhar, mostra um aviso no lugar dela em vez de deixar tudo em branco.
 * Só pega erros de desenho: falhas da API já aparecem nos avisos de cada tela.
 */
export class LimiteDeErro extends Component<Props, Estado> {
  state: Estado = { erro: null };

  static getDerivedStateFromError(erro: Error): Estado {
    return { erro };
  }

  componentDidCatch(erro: Error, info: ErrorInfo) {
    console.error('A tela quebrou:', erro, info.componentStack);
  }

  render() {
    const { erro } = this.state;
    if (!erro) return this.props.children;

    const recarregar = (
      <button
        type="button"
        onClick={() => window.location.reload()}
        className={`${BOTAO} ${this.props.telaCheia ? 'bg-[#d4a359] hover:bg-[#e0b26b] text-[#090b0f]' : 'border border-[#2d3748] hover:border-[#d4a359] hover:text-[#d4a359] text-[#f1ede4]'}`}
      >
        Recarregar a página
      </button>
    );
    const detalhe = erro.message && (
      <p className="text-[11px] text-[#5e6673] break-words">Detalhe técnico: {erro.message}</p>
    );

    if (this.props.telaCheia) {
      return (
        <div role="alert" className="min-h-screen bg-[#090b0f] text-[#f1ede4] flex items-center justify-center p-6">
          <div className="max-w-md w-full border border-[#2d3748] bg-[#0e1218] p-6 space-y-4">
            <h1 className="text-xl font-bold">O sistema encontrou um erro</h1>
            <p className="text-sm text-[#949ba6]">Nada do que já foi salvo se perdeu. Recarregue a página para continuar.</p>
            {detalhe}
            {recarregar}
          </div>
        </div>
      );
    }

    return (
      <div role="alert" className="border border-[#f87171]/40 bg-[#0e1218] p-6 space-y-4 max-w-xl aviso-entra">
        <div>
          <h1 className="text-xl font-bold text-[#f1ede4]">Algo deu errado nesta tela</h1>
          <p className="text-sm text-[#949ba6] mt-1">
            Nada do que já foi salvo se perdeu. Tente de novo; se continuar, recarregue a página. As outras abas
            continuam funcionando.
          </p>
        </div>
        {detalhe}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => this.setState({ erro: null })}
            className={`${BOTAO} bg-[#d4a359] hover:bg-[#e0b26b] text-[#090b0f]`}
          >
            Tentar de novo
          </button>
          {recarregar}
        </div>
      </div>
    );
  }
}
