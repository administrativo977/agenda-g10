# Agenda G10

Agenda semanal de marketing e eventos da G10 Corretora. A aplicação oferece uma agenda compartilhada de segunda a domingo, filtros, histórico de concluídas e planejamento de conteúdos para Instagram e LinkedIn.

## Build

Execute `node build.mjs` para gerar o Worker em `dist/server/index.js`.

A versão hospedada usa um banco Cloudflare D1 vinculado como `DB`. O esquema inicial está em `drizzle/0000_agenda.sql`. A edição depende da autenticação do Sites e da variável de ambiente `AGENDA_EDITOR_EMAIL`. As rotas de edição devem ser executadas atrás de uma camada de autenticação confiável que valide e injete os cabeçalhos de identidade.

Este repositório contém o código. Os agendamentos são mantidos no banco da aplicação hospedada. O agendamento de conteúdo registra o planejamento editorial.

## Vercel

Importe o repositório na Vercel para publicar a interface pública. O comando
`node build-vercel.mjs` gera a saída em `public/`. A rota de leitura consulta
o banco em produção pelo Sites, e o link de edição abre a aplicação autenticada.
