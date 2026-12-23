// Usado pelo iniciar-sistema.bat no servidor: sobe a versão compilada (pasta dist) com o "vite preview",
// que usa o mesmo HTTPS e o mesmo repasse do /api do vite.config.ts. O "vite" de desenvolvimento
// mandaria o código sem compilar e o React de depuração para cada computador.
process.stdin.on = () => process.stdin;
process.argv.splice(2, 0, 'preview');
await import('./node_modules/vite/bin/vite.js');
