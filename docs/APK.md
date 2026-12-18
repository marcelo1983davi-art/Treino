# APK Android — Marcelo Treino (Etapa 4)

O APK é um **TWA**: uma casca Android assinada que abre o site publicado
`https://marcelo1983davi-art.github.io/Treino/` em tela cheia. Correção no
site chega sozinha a todo mundo; APK novo só quando mudar algo do Android.

- Nome do pacote: `io.github.marcelo1983daviart.treino` (não mudar depois
  de distribuir, senão vira outro aplicativo).
- Impressão digital SHA-256 da chave (pública, vai no `assetlinks.json`):
  `1A:FC:32:26:C9:FF:B3:6E:AC:60:74:32:CD:12:7B:7B:09:0E:7E:59:64:FE:72:30:82:2C:D8:04:31:99:13:4A`
- A chave de assinatura e a senha ficam **fora** do repositório público,
  no diretório privado do computador da Muse
  (`~/workspace/apps/marcelo-treino-app-privado/`, permissões restritas).
  Perder essa chave = não conseguir atualizar o APK instalado nas pessoas.

## O ponto que pega todo mundo: assetlinks na raiz

Para abrir **sem barra de endereço**, o Android procura
`https://marcelo1983davi-art.github.io/.well-known/assetlinks.json`
(na **raiz** do domínio, não dentro de `/Treino/`). O repositório `Treino`
só publica dentro de `/Treino/`, então é preciso um segundo repositório
gratuito chamado exatamente **`marcelo1983davi-art.github.io`** com dois
arquivos (já prontos em `site-raiz/` neste projeto):

- `.well-known/assetlinks.json`
- `_config.yml` (faz o GitHub Pages incluir a pasta `.well-known`)

Sem isso o APK ainda funciona, mas abre com barra de endereço em cima.

## Passo a passo do Marcelo (uma vez só)

### 1. Criar o repositório da raiz
1. GitHub → **New repository** → nome: `marcelo1983davi-art.github.io`
2. **Public**, sem README. Criar.
3. Settings → Pages → Branch `main`, pasta `/ (root)` → Save.
4. Criar os dois arquivos de `site-raiz/` nesse repositório
   (a Muse pode enviar o conteúdo, é texto público).

Conferir depois: abrir
`https://marcelo1983davi-art.github.io/.well-known/assetlinks.json`
e ver o JSON com a impressão digital acima.

### 2. Cadastrar os 3 Secrets no repositório Treino
Settings → Secrets and variables → Actions → **New repository secret**:

| Nome | Valor |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | conteúdo de `keystore-base64.txt` do diretório privado |
| `ANDROID_KEYSTORE_PASSWORD` | senha do diretório privado |
| `ANDROID_KEY_PASSWORD` | a mesma senha |

**Nunca mandar a senha nem o base64 na conversa.** A Muse entrega os
valores por arquivo privado para copiar e colar direto no GitHub, ou
cadastra com o Marcelo olhando a tela.

### 3. Criar o workflow (a integração não pode enviar `.github/workflows/`)
1. Abrir `https://github.com/marcelo1983davi-art/Treino/new/main`
2. Nome do arquivo: `.github/workflows/gerar-apk.yml`
3. Colar o conteúdo de `.github/workflows/gerar-apk.yml` deste projeto.
4. **Commit changes** direto na `main`.

O commit dispara a primeira geração automaticamente.

### 4. Baixar e testar no celular de verdade
1. GitHub → repositório `Treino` → **Releases** → baixar o `.apk` mais novo.
2. No POCO: tocar no arquivo → permitir instalar desta fonte → **Instalar**.
3. Abrir pelo ícone, entrar com a conta, usar as funções principais.
4. Fechar e reabrir; testar com modo avião depois do primeiro login.
5. Conferir: abre **sem barra de endereço**? Se tiver barra, o
   `assetlinks.json` da raiz ainda não está no ar ou não bateu.

## Atualizações

- Correção no site: só publicar o site; o APK mostra a versão nova sozinho.
- APK novo: Actions → **Gerar APK Android** → **Run workflow**. Cada
  execução sobe o `versionCode` (número da execução) e usa a **mesma
  chave**, então instala por cima sem desinstalar e sem perder login/dados.
- Nunca pedir para desinstalar para atualizar.

## Como obter a impressão digital de novo

Com Java instalado:

```bash
keytool -list -v -keystore android.keystore -alias android
# linha "SHA256:" do certificado
```

Ou, com o APK já assinado: `apksigner verify --print-certs arquivo.apk`.

## Alternativa avaliada: PWABuilder

O PWABuilder também gera TWA assinado, mas a chave é gerada por ele e
precisa ser guardada do mesmo jeito, e o `assetlinks.json` na raiz
continua obrigatório. O Bubblewrap no GitHub Actions foi escolhido porque
a chave é nossa desde o início, o build é repetível e a Release sai
baixável sem depender de site de terceiros.
