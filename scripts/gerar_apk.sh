#!/usr/bin/env bash
# Gera o APK Android assinado (TWA via Bubblewrap) no GitHub Actions.
# Chamado pelo workflow .github/workflows/gerar-apk.yml (curto de proposito:
# o Marcelo cola o workflow pelo celular, que corta ~100 linhas; a logica
# fica aqui, que pode ser publicado sem colar).
#
# Secrets esperados no ambiente (Settings > Secrets and variables > Actions):
#   ANDROID_KEYSTORE_BASE64, ANDROID_KEYSTORE_PASSWORD
# Neste projeto a senha da chave e a MESMA do keystore, por desenho.
# ANDROID_KEY_PASSWORD, se existir no workflow, e ignorado de proposito:
# ele foi colado pelo celular e divergiu, e o apksigner falhou ao
# recuperar a chave (KeyProtector.recover) so no fim do build.
# A chave NUNCA fica no repositorio. versionCode = numero da execucao
# (crescente), entao o APK novo instala por cima do antigo.
set -euo pipefail
cd "$(dirname "$0")/.."

# --- Android SDK pre-instalado no runner -----------------------------------
# Sem android-actions/setup-android (falhou na run 50422698346). O
# Bubblewrap 1.28.1 exige compile/target SDK 36 e build-tools 36.1.0 e
# procura tools/bin/sdkmanager dentro do SDK, mas o runner guarda em
# cmdline-tools/latest. Montamos um caminho gravavel com links para o SDK
# do runner e instalamos so o que faltar.
SDK_ORIGEM="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-/usr/local/lib/android/sdk}}"
test -d "$SDK_ORIGEM" || { echo "SDK nao encontrado em $SDK_ORIGEM"; exit 1; }
SDK="${RUNNER_TEMP:-/tmp}/android-sdk"
mkdir -p "$SDK/platforms" "$SDK/build-tools" "$SDK/licenses"
for item in "$SDK_ORIGEM"/*; do
  nome="$(basename "$item")"
  case "$nome" in
    platforms|build-tools|licenses) ;;
    *) ln -sfn "$item" "$SDK/$nome" ;;
  esac
done
for pasta in platforms build-tools; do
  for item in "$SDK_ORIGEM/$pasta"/*; do
    [ -e "$item" ] && ln -sfn "$item" "$SDK/$pasta/$(basename "$item")"
  done
done
if [ -d "$SDK_ORIGEM/licenses" ]; then
  cp -a "$SDK_ORIGEM/licenses/." "$SDK/licenses/" || true
fi
ln -sfn "$SDK_ORIGEM/cmdline-tools/latest" "$SDK/tools"
SDKMANAGER="$SDK/tools/bin/sdkmanager"
test -x "$SDKMANAGER" || { echo "sdkmanager nao encontrado"; exit 1; }
yes | "$SDKMANAGER" --sdk_root="$SDK" --licenses >/dev/null || true
pacotes=()
[ -d "$SDK/platforms/android-36" ] || pacotes+=("platforms;android-36")
[ -x "$SDK/build-tools/36.1.0/apksigner" ] || pacotes+=("build-tools;36.1.0")
[ -d "$SDK/platform-tools" ] || pacotes+=("platform-tools")
if [ "${#pacotes[@]}" -gt 0 ]; then
  echo "Instalando: ${pacotes[*]}"
  "$SDKMANAGER" --sdk_root="$SDK" "${pacotes[@]}"
fi
test -d "$SDK/platforms/android-36"
test -x "$SDK/build-tools/36.1.0/apksigner"
export ANDROID_HOME="$SDK" ANDROID_SDK_ROOT="$SDK"
echo "SDK pronto em $SDK (origem: $SDK_ORIGEM)"

# --- Bubblewrap -------------------------------------------------------------
npm install -g @bubblewrap/cli@1.28.1
mkdir -p ~/.bubblewrap
printf '{"jdkPath": "%s", "androidSdkPath": "%s"}\n' "$JAVA_HOME" "$ANDROID_HOME" \
  > ~/.bubblewrap/config.json
cat ~/.bubblewrap/config.json

# --- Keystore dos Secrets ---------------------------------------------------
# Senhas coladas pelo celular podem vir com quebra de linha no fim; sem
# tirar, a assinatura falha. Idem espacos/quebras no base64.
aparar() { printf '%s' "$1" | tr -d '\r\n' | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//'; }
KS_PASS="$(aparar "${ANDROID_KEYSTORE_PASSWORD:-}")"
# Senha da chave = senha do keystore (ver cabecalho). Nao ler
# ANDROID_KEY_PASSWORD: foi ele, divergente, que quebrou a assinatura.
test -n "${ANDROID_KEYSTORE_BASE64:-}" || { echo "Secret ANDROID_KEYSTORE_BASE64 vazio"; exit 1; }
test -n "$KS_PASS" || { echo "Secret ANDROID_KEYSTORE_PASSWORD vazio"; exit 1; }
export KS_PASS
printf '%s' "$ANDROID_KEYSTORE_BASE64" | tr -d '[:space:]' | base64 -d > android/android.keystore
ls -l android/android.keystore
# Valida keystore+alias E a senha da chave antes de compilar: se o
# Secret foi colado cortado/errado, falha aqui com mensagem clara, nao
# no apksigner no fim do build. O -list so confere a senha do keystore;
# quem confere a senha da chave (recupera a chave privada) e o -certreq.
# Senha via :env, sem aparecer na linha de comando.
"$JAVA_HOME/bin/keytool" -list -keystore android/android.keystore \
  -storepass:env KS_PASS -alias android >/dev/null \
  || { echo "Keystore/senha/alias nao conferem: confira os Secrets"; exit 1; }
"$JAVA_HOME/bin/keytool" -certreq -keystore android/android.keystore \
  -storepass:env KS_PASS -keypass:env KS_PASS -alias android >/dev/null \
  || { echo "Senha da chave nao confere (esperada a mesma do keystore)"; exit 1; }
echo "Keystore e senha da chave validados (alias android)."

# --- Versao crescente -------------------------------------------------------
read -r VERSAO_NOME VERSAO_CODE <<EOF
$(python3 - <<'PY'
import json, os
code = int(os.environ.get("GITHUB_RUN_NUMBER", "1"))
with open("version.json", encoding="utf-8") as f:
    nome = json.load(f)["version"]
with open("android/twa-manifest.json", encoding="utf-8") as f:
    m = json.load(f)
m["appVersion"] = nome
m["appVersionCode"] = code
with open("android/twa-manifest.json", "w", encoding="utf-8") as f:
    json.dump(m, f, indent=2, ensure_ascii=False)
print(nome, code)
PY
)
EOF
echo "appVersion $VERSAO_NOME appVersionCode $VERSAO_CODE"

# --- Gerar projeto e compilar ----------------------------------------------
# So o update do Bubblewrap (gera o projeto). O build/assinatura fazemos
# direto (Gradle + zipalign + apksigner): o comando build do Bubblewrap tambem gera
# e assina um AAB que nao usamos, e qualquer falha nele derruba o passo
# mesmo com o APK pronto. Senhas vao por env: ao apksigner, sem aspas.
cd android
bubblewrap update --skipVersionUpgrade </dev/null
# jcenter() morreu; o template do Bubblewrap ainda gera. Troca por central.
sed -i 's/jcenter()/mavenCentral()/g' build.gradle
printf 'sdk.dir=%s\n' "$ANDROID_HOME" > local.properties
./gradlew assembleRelease --no-daemon --console=plain --stacktrace </dev/null
test -f app/build/outputs/apk/release/app-release-unsigned.apk

BT="$ANDROID_HOME/build-tools/36.1.0"
"$BT/zipalign" -f -p 4 \
  app/build/outputs/apk/release/app-release-unsigned.apk \
  app-release-unsigned-aligned.apk
# --key-pass tambem com KS_PASS: senha da chave = senha do keystore.
"$BT/apksigner" sign --ks ./android.keystore --ks-key-alias android \
  --ks-pass env:KS_PASS --key-pass env:KS_PASS \
  --out app-release-signed.apk app-release-unsigned-aligned.apk
"$BT/apksigner" verify --print-certs app-release-signed.apk | grep -i "SHA-256"

APK_NOME="marcelo-treino-${VERSAO_NOME}-${VERSAO_CODE}.apk"
mv app-release-signed.apk "$APK_NOME"
ls -lh "$APK_NOME"
cd ..

if [ -n "${GITHUB_OUTPUT:-}" ]; then
  {
    echo "apk_nome=$APK_NOME"
    echo "versao_nome=$VERSAO_NOME"
    echo "versao_code=$VERSAO_CODE"
  } >> "$GITHUB_OUTPUT"
fi

# --- Release baixavel --------------------------------------------------------
if [ -n "${GH_TOKEN:-}" ] && [ -n "${GITHUB_RUN_NUMBER:-}" ]; then
  TAG="apk-v${VERSAO_NOME}-${VERSAO_CODE}"
  gh release create "$TAG" "android/$APK_NOME" \
    --title "Marcelo Treino APK ${VERSAO_NOME} (${VERSAO_CODE})" \
    --notes "APK Android do Marcelo Treino. Baixe, toque no arquivo e permita instalar. Atualizacoes instalam por cima, sem desinstalar."
  echo "Release $TAG publicada."
fi
