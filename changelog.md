# Histórico de versões — Marcelo Treino

Toda mudança publicada ganha uma entrada aqui, com número de versão novo.
O mesmo número vai em `version.json`, no rodapé do app e no `sw.js`.

## 1.7.1 — 2026-12-29
- Com um treino selecionado, o histórico embaixo mostra só as séries de hoje daquele treino. Sem seleção, volta o histórico geral.

## 1.7.0 — 2026-12-29
- Modo foco: ao tocar em Iniciar treino, a tela mostra só o treino escolhido. Ao finalizar o treino, voltam a aparecer todos. Botão "Ver todos os treinos" volta sem finalizar.

## 1.6.2 — 2026-12-22
- Atualização sem limpar cache: arquivos do app são buscados sem o cache HTTP do GitHub Pages, o service worker é conferido sem cache e, se a recarga ainda pegar a versão antiga, o app tenta de novo (no máximo uma vez por minuto).

## 1.6.1 — 2026-12-22
- Botão Iniciar treino movido para o começo de cada treino, logo abaixo do título.

## 1.6.0 — 2026-12-22
- Botão Iniciar treino em cada treino: começa sessão nova mesmo repetindo o treino na semana; séries e finalizar contam a partir do início.

## 1.5.1 — 2026-12-22
- Série vazia não registra mais: carga e repetições obrigatórias. Marcar treino como feito exige pelo menos uma série registrada hoje.

## 1.5.0 — 2026-12-22
- Registro série por série: cada série aparece numerada no exercício, a carga fica preenchida para a próxima e há botão Finalizar exercício.

## 1.4.2 — 2026-12-22
- Botão "Enviar link do app" na área do personal (compartilhar pelo WhatsApp ou copiar o link).

## 1.4.1 — 2026-12-22
- Atualização recarrega uma vez só por versão; fotos dos exercícios saem da pré-carga do service worker (continuam guardadas no uso, para offline).

## 1.4.0 — 2026-12-22
- Modelo de treino intermediário 5 dias (emagrecer e definir, academia completa) para colocar em um aluno selecionado.

## 1.3.1 — 2026-12-22
- Botão na área do personal para colocar o cronograma fase 24 no aluno selecionado.

## 1.3.0 — 2026-12-22
- Foto de cada exercício do cronograma fase 24 (mesmas imagens do site do cronograma, comprimidas em `js/imagens.js` para funcionar offline).

## 1.2.0 — 2026-12-22
- Área "Meu treino" para o personal usar o app como aluno.
- Botão "Colocar cronograma fase 24": cria os treinos A a F do cronograma do Éder Brambilla para o próprio personal, sem duplicar se já existir.

## Documentação — 2026-12-20 (sem mudança de versão)
- Etapa 5 fechada: resumo final e regras de atualização registrados
  no `README.md` e em `docs/APK.md` (correção primeiro no site chega
  a todos; APK novo só se mudar o Android; mesma chave; `versionCode`
  crescente; instala por cima sem desinstalar; testar no celular real
  antes de declarar resolvido). APK atual na Release `apk-v1.1.0-6`,
  testado no POCO (tela cheia, sem barra de endereço, logado e
  offline na v1.1.1). Falta testar aluno real registrando carga em
  treino montado pelo Marcelo e definir o e-mail de contato da
  política de privacidade.

## 1.1.1 — 2026-12-20
- Correção da abertura offline do personal/admin (APK TWA e PWA):
  sem internet, o app não chama mais a autenticação do Supabase —
  o `getUser()` offline voltava `user=null` com erro de rede (sem
  lançar exceção) e o código tratava como deslogado, apagando o
  perfil guardado e caindo na tela de login. Agora o último perfil
  (só id/nome/e-mail/papel, sem senha/token e sem dados de alunos)
  guardado no aparelho restaura a área do personal offline; a lista
  de alunos só aparece com internet, e a sessão é revalidada de
  verdade assim que a conexão volta. Sair também limpa o aparelho
  mesmo offline.

## 1.1.0 — 2026-12-18
- Etapa 3 (PWA instalável): manifest com ícones PNG 192/512/maskable
  (exigência do Chrome Android), gerados a partir de `icons/icon.svg`
  pelo workflow `.github/workflows/gerar-icones.yml` no GitHub, já que
  o envio manual de código é somente texto UTF-8.
- Caixa "Instalar o aplicativo" dentro do app: botão real via
  `beforeinstallprompt` no Android/Chrome e orientação manual no
  iPhone (Compartilhar → Adicionar à Tela de Início) e no Android
  sem prompt (menu ⋮ → Instalar aplicativo). Some quando já instalado.
- `apple-touch-icon` PNG 180 para o ícone no iPhone.
- Offline de verdade: biblioteca do Supabase (CDN) no cache do
  service worker, último perfil e último treino do aluno guardados
  no aparelho para abrir sem internet; registros novos seguem pela
  fila offline e sincronizam quando a conexão volta.

## 1.0.2 — 2026-12-18
- Correção do erro de login "Cannot coerce the result to a single
  JSON object": conta autenticada sem linha em `profiles` agora cria
  o próprio profile de aluno e entra normalmente (fallback no app +
  política `profiles_insert_own_student` e backfill idempotente no
  `supabase/schema.sql` — reaplicar o schema no banco já publicado).
- Mensagens de erro de autenticação em português amigável, sem
  mostrar erro cru do servidor.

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
