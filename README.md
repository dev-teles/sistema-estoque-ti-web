# Estoque de TI: interface

Interface web do sistema de estoque de TI do **Grupo RioMais**, feita com React 19, TypeScript, Tailwind 4 e Vite 8.

Ela depende da API, que fica em [`sistema-estoque-ti-api`](https://github.com/dev-teles/sistema-estoque-ti-api). A documentação do sistema também está lá:

- [README](https://github.com/dev-teles/sistema-estoque-ti-api/blob/main/README.md): instalação completa, telas, perfis, regras e implantação.
- [Rotas da API](https://github.com/dev-teles/sistema-estoque-ti-api/blob/main/docs/api.md).
- [Como contribuir](https://github.com/dev-teles/sistema-estoque-ti-api/blob/main/CONTRIBUTING.md): padrão de commits e regras de código, válidos para os dois repositórios.

## Como rodar

Requisitos: Node.js 20.19 ou superior da linha 20, ou 22.12 em diante, e a API rodando na porta 8000.

```bash
npm install
npm run dev
```

Abra http://localhost:5173. O Vite encaminha `/api` para `http://127.0.0.1:8000`. Se existirem certificados em `C:/sistema-estoque-ti/certs`, o endereço passa a ser `https`.

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Inicia o ambiente de desenvolvimento |
| `npm run lint` | Verifica o código com o oxlint |
| `npm run build` | Confere os tipos e gera a versão final em `dist` |
| `npm run preview` | Abre a versão gerada em `dist` |

A cada envio ao GitHub e a cada PR, o GitHub Actions roda o `npm run lint` e o `npm run build` (`.github/workflows/build.yml`).

No servidor da empresa, o `start-vite.mjs` sobe a versão de `dist` com o mesmo HTTPS e o mesmo encaminhamento do `/api`. Os scripts do servidor, guardados no repositório da API, compilam a interface antes.

## Configuração

Nenhuma variável é obrigatória. `VITE_API_URL` troca o endereço da API, que por padrão é `/api`.

Na Vercel, o [vercel.json](vercel.json) encaminha `/api` para a API publicada. Se o endereço dela mudar, altere esse arquivo.

## Onde fica cada coisa

```
src/features/           telas, uma pasta por funcionalidade
src/components/layout/  cabeçalho e menu
src/components/ui/      componentes reaproveitados
src/hooks/useAuth.tsx   login e sessão
src/services/api.ts     acesso à API e mensagens de erro
src/types/              tipos das respostas
src/utils/              datas, setores e planilhas
```
