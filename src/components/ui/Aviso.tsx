import { useEffect, useState } from 'react';

const ESTILO = {
  sucesso: 'border-[#34d399] bg-[#34d399]/10 text-[#34d399]',
  erro: 'border-[#f87171] bg-[#f87171]/10 text-[#f87171]',
};

/** O aviso de sucesso fica este tempo na tela e some esmaecendo; o de erro fica até a pessoa agir. */
const TEMPO_SUCESSO_MS = 4000;
const SAIDA_MS = 200;

/** Aviso de sucesso ou de erro, que entra esmaecendo. */
export function Aviso({ tipo, children }: { tipo: 'sucesso' | 'erro'; children: string }) {
  // Para qual texto o aviso já começou a sair (ou saiu): uma mensagem nova aparece de novo.
  const [saida, setSaida] = useState<{ texto: string; fase: 'saindo' | 'oculto' } | null>(null);

  useEffect(() => {
    if (tipo !== 'sucesso') return;
    const sai = setTimeout(() => setSaida({ texto: children, fase: 'saindo' }), TEMPO_SUCESSO_MS);
    const some = setTimeout(() => setSaida({ texto: children, fase: 'oculto' }), TEMPO_SUCESSO_MS + SAIDA_MS);
    return () => {
      clearTimeout(sai);
      clearTimeout(some);
    };
  }, [tipo, children]);

  const fase = saida?.texto === children ? saida.fase : 'visivel';
  if (fase === 'oculto') return null;

  return (
    <div
      role={tipo === 'erro' ? 'alert' : 'status'}
      className={`border-l-2 px-3 py-2 text-xs ${ESTILO[tipo]} ${fase === 'saindo' ? 'aviso-sai' : 'aviso-entra'}`}
    >
      {children}
    </div>
  );
}
