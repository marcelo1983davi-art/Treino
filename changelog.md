# Histórico de versões — Marcelo Treino

Toda mudança publicada ganha uma entrada aqui, com número de versão novo.
O mesmo número vai em `version.json`, no rodapé do app e no `sw.js`.

## 1.0.1 — 2026-12-18
- Ligação ao Supabase real: URL do projeto e chave publicável em
  `js/config.js` (chave pública; proteção dos dados pelo RLS).
- Publicação no GitHub Pages:
  https://marcelo1983davi-art.github.io/Treino/

## 1.0.0 — 2026-12-18
- Reconstrução do cronograma estático como app com cadastro.
- Aluno: vê o próprio treino, registra carga/repetições, marca treino
  feito e consulta o histórico.
- Personal/admin: lista alunos, cria/edita/exclui treinos e exercícios
  de cada aluno.
- Banco Supabase com regras de acesso por usuário (RLS) — ver
  `supabase/schema.sql`.
- Política de privacidade e exclusão de conta dentro do app e em
  links públicos (`privacidade.html`, `excluir-conta.html`).
- PWA instalável, abertura offline e fila de sincronização para
  registros feitos sem internet.
- Versão visível no app + `version.json` para atualização automática.
- Ícone do app em SVG de texto (`icons/icon.svg`), sem arquivos PNG,
  para envio ao GitHub somente com arquivos UTF-8.
