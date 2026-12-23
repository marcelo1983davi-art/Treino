# Marcelo Treino

App do personal montar o treino de cada aluno; o aluno registra cargas,
repetições e treinos feitos. Cada conta vê só os próprios dados
(regras no banco, via Row Level Security).

Versão atual: **1.6.2** (ver `changelog.md` e `version.json`).

## Como está organizado

- `index.html` — telas: entrar/cadastrar, aluno, personal, privacidade,
  exclusão de conta.
- `privacidade.html` / `excluir-conta.html` — links públicos obrigatórios.
- `css/styles.css` — visual escuro/verde.
- `js/config.js` — endereço do Supabase + chave pública (anon).
- `js/app.js` — lógica, em seções comentadas.
- `manifest.webmanifest`, `sw.js`, `icons/icon.svg` + PNGs gerados pelo
  workflow `.github/workflows/gerar-icones.yml` — PWA instalável e
  offline. O ícone é um único SVG em texto (halter verde sobre fundo
  preto), declarado nos tamanhos 192×192, 512×512 e maskable 512×512,
  para o repositório conter somente arquivos de texto UTF-8.
- `supabase/schema.sql` — tabelas + regras de acesso (RLS) completas.
- `tests/` — testes locais automatizados.
- `scripts/teste-duas-contas.md` — roteiro do teste de separação real.

Sem configuração do Supabase, o app abre em **modo demonstração local**
(dados só no aparelho, contas demo na tela inicial) para testar as telas.

## Rodar localmente

```bash
cd marcelo-treino-app
python3 -m http.server 8000
# abra http://localhost:8000
python3 -m unittest discover -s tests -v
```

## Publicação gratuita (Etapa 2 — sem cartão)

Nenhum passo abaixo pede cartão de crédito. Se algum serviço pedir,
pare e troque de serviço.

1. **Banco e contas (Supabase, plano gratuito)**
   - Crie conta em supabase.com (pode entrar com o GitHub) e um projeto novo.
   - Em **SQL Editor**, cole todo o `supabase/schema.sql` e execute.
   - Em **Authentication → Providers**, deixe e-mail/senha ligado.
   - Em **Project Settings → API**, copie a **Project URL** e a chave
     **anon/public** para `js/config.js`.
   - Nunca copie a chave `service_role` para o site, o GitHub ou conversas.
2. **Código no GitHub**
   - Crie um repositório e envie esta pasta.
   - Confira que não existe nenhum segredo no repositório
     (a chave anon é pública; senha e `service_role` nunca entram).
3. **Hospedagem do site (grátis, sem cartão)** — escolha uma:
   - **GitHub Pages**: repositório → Settings → Pages → publicar da
     branch principal. Cada atualização no repositório atualiza o site.
   - **Cloudflare Pages** ou **Netlify**: conectar o repositório do
     GitHub e publicar; atualização automática a cada envio.
   - Como é site estático, não precisa de servidor nem de build.
4. **Virar admin**
   - Crie sua conta no app publicado.
   - No SQL Editor do Supabase, rode o `update` comentado no fim do
     `schema.sql` com o seu e-mail.
5. **Testar de verdade antes de divulgar**
   - Siga `scripts/teste-duas-contas.md` inteiro.
   - No Android, abra o link no Chrome: deve oferecer
     **Instalar aplicativo** (ou menu ⋮ → Instalar app).
   - No iPhone, Safari → **Compartilhar → Adicionar à Tela de Início**
     (o iPhone não oferece instalação automática; é limitação da Apple).
     O ícone do iPhone usa `icons/apple-touch-icon.png` (180px),
     gerado pelo mesmo workflow dos ícones Android.
   - Teste sem internet: abrir, registrar carga, voltar a internet e
     conferir a sincronização.
6. **Preencher antes de divulgar**: e-mail de contato na política de
   privacidade (`index.html` e `privacidade.html`).

## Resumo final (Etapas 1–5 concluídas)

- **Link público do app:**
  https://marcelo1983davi-art.github.io/Treino/
- **APK Android baixável (Release atual):**
  https://github.com/marcelo1983davi-art/Treino/releases/download/apk-v1.1.0-6/marcelo-treino-1.1.0-6.apk
  (página da Release:
  https://github.com/marcelo1983davi-art/Treino/releases/tag/apk-v1.1.0-6)
- **Código:** repositório público `marcelo1983davi-art/Treino` no
  GitHub (site no GitHub Pages, branch `main`); cópia local em
  `~/workspace/apps/marcelo-treino-app/`. O arquivo de verificação do
  APK (`assetlinks.json`) fica no repositório
  `marcelo1983davi-art/marcelo1983davi-art.github.io`, na raiz do
  domínio.
- **Banco e contas:** projeto gratuito no Supabase (Auth + Postgres
  com RLS); o endereço e a chave pública ficam em `js/config.js`. A
  senha do banco e a chave secreta (`service_role`) ficam só no
  painel do Supabase, nunca no código.
- **Chave de assinatura do APK:** fora do repositório público, no
  diretório privado `~/workspace/apps/marcelo-treino-app-privado/`
  (permissões restritas) e nos Secrets do GitHub. Perder essa chave
  = não conseguir atualizar o APK já instalado nas pessoas.
- **Testado de verdade:** cadastro/login, separação de dados entre
  duas contas de aluno, PWA instalado no POCO abrindo em tela cheia
  e offline, APK instalado no POCO abrindo sem barra de endereço,
  logado como personal e logado offline (v1.1.1).
- **Ainda falta testar:** um aluno real registrando carga num treino
  montado pelo Marcelo (fluxo completo personal → aluno) e definir o
  e-mail de contato da política de privacidade antes de divulgar
  amplamente.

## Atualizações (regras da Etapa 5)

- Correção ou melhoria sai **primeiro no site**: publicar o código
  novo no GitHub atualiza o site sozinho e a versão nova chega a
  todos automaticamente (PWA e APK), sem ninguém desinstalar nada.
- APK novo **só quando mudar algo do próprio Android** (ícone, nome,
  pacote, casca TWA); o conteúdo vem do site.
- Todo APK novo usa a **mesma chave** de assinatura e `versionCode`
  **crescente** (número da execução no GitHub Actions), então
  **instala por cima** do antigo, sem desinstalar e sem perder login
  nem dados. Nunca pedir para desinstalar para atualizar.
- A cada publicação: aumente a versão em `version.json`, `js/app.js`
  (`APP_VERSION`), `sw.js` (`VERSION`) e registre no `changelog.md`.
- **Nunca declarar problema resolvido antes de testar no celular de
  verdade** (instalar/abrir, entrar, usar a função, fechar/reabrir
  e, quando for o caso, modo avião).

## Segurança em uma frase

A chave anon no site é pública por desenho; quem separa os dados de
cada aluno são as políticas RLS de `supabase/schema.sql`, e a chave
`service_role` nunca sai do painel do Supabase.

## APK Android (Etapa 4)

TWA via Bubblewrap no GitHub Actions, assinado com chave própria fora do
repositório, Release baixável e atualização por cima. Passo a passo,
Secrets, `assetlinks.json` na raiz e teste no celular: ver `docs/APK.md`.
