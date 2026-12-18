# Marcelo Treino

App do personal montar o treino de cada aluno; o aluno registra cargas,
repetições e treinos feitos. Cada conta vê só os próprios dados
(regras no banco, via Row Level Security).

Versão atual: **1.0.2** (ver `changelog.md` e `version.json`).

## Como está organizado

- `index.html` — telas: entrar/cadastrar, aluno, personal, privacidade,
  exclusão de conta.
- `privacidade.html` / `excluir-conta.html` — links públicos obrigatórios.
- `css/styles.css` — visual escuro/verde.
- `js/config.js` — endereço do Supabase + chave pública (anon).
- `js/app.js` — lógica, em seções comentadas.
- `manifest.webmanifest`, `sw.js`, `icons/icon.svg` — PWA instalável e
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
     Outra limitação: o iOS pode ignorar SVG em `apple-touch-icon` e
     mostrar uma miniatura da página ou ícone genérico na tela inicial;
     o app continua abrindo pelo atalho. Se o ícone personalizado no
     iPhone virar requisito, será preciso gerar PNGs a partir do SVG
     numa etapa separada de build/publicação.
   - Teste sem internet: abrir, registrar carga, voltar a internet e
     conferir a sincronização.
6. **Preencher antes de divulgar**: e-mail de contato na política de
   privacidade (`index.html` e `privacidade.html`).

## Atualizações

- Correção/melhoría: suba o código novo para o GitHub; o site atualiza
  sozinho e o app no celular baixa a versão nova (ninguém desinstala).
- A cada publicação: aumente a versão em `version.json`, `js/app.js`
  (`APP_VERSION`), `sw.js` (`VERSION`) e registre no `changelog.md`.
- APK Android (Etapa 4) só precisa de versão nova quando mudar algo do
  próprio aplicativo Android; o conteúdo vem do site.

## Segurança em uma frase

A chave anon no site é pública por desenho; quem separa os dados de
cada aluno são as políticas RLS de `supabase/schema.sql`, e a chave
`service_role` nunca sai do painel do Supabase.
