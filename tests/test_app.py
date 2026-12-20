"""Testes locais da Etapa 1: estrutura, versão, PWA, páginas
obrigatórias e regras de separação escritas no SQL.
Não substituem o teste com duas contas no banco real (Etapa 2)."""
import json
import re
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def read(rel):
    return (ROOT / rel).read_text(encoding="utf-8")


class TestEstrutura(unittest.TestCase):
    def test_arquivos_essenciais_existem(self):
        for rel in [
            "index.html", "privacidade.html", "excluir-conta.html",
            "css/styles.css", "js/config.js", "js/app.js",
            "manifest.webmanifest", "sw.js", "version.json", "icons/icon.svg",
            "changelog.md", "README.md", ".env.example",
            ".github/workflows/gerar-icones.yml", "scripts/gerar_icones.py",
            "supabase/schema.sql", "scripts/teste-duas-contas.md",
        ]:
            self.assertTrue((ROOT / rel).is_file(), f"faltando: {rel}")

    def test_telas_principais_no_html(self):
        html = read("index.html")
        for marker in ["view-auth", "view-student", "view-admin",
                       "view-privacy", "view-delete",
                       "login-form", "signup-form", "delete-form"]:
            self.assertIn(marker, html)

    def test_paginas_obrigatorias_ligadas(self):
        html = read("index.html")
        self.assertIn('href="#/privacidade"', html)
        self.assertIn('href="privacidade.html"', html)
        self.assertIn('href="#/excluir-conta"', html)
        self.assertIn('href="excluir-conta.html"', html)
        self.assertIn("excluir-conta.html", read("privacidade.html"))


class TestVersao(unittest.TestCase):
    def test_versao_consistente_em_todo_lugar(self):
        version = json.loads(read("version.json"))["version"]
        self.assertRegex(version, r"^\d+\.\d+\.\d+$")
        self.assertIn(f'APP_VERSION = "{version}"', read("js/app.js"))
        self.assertIn(f'VERSION = "{version}"', read("sw.js"))
        self.assertIn(f"## {version}", read("changelog.md"))
        self.assertIn("data-app-version", read("index.html"))


class TestPwa(unittest.TestCase):
    def test_manifesto(self):
        manifest = json.loads(read("manifest.webmanifest"))
        self.assertEqual(manifest["display"], "standalone")
        self.assertTrue(manifest["name"])
        self.assertTrue(manifest["start_url"])
        self.assertTrue(manifest["scope"])
        # Chrome Android exige PNG 192 + 512 (e maskable p/ adaptativo);
        # SVG sozinho nao dispara a oferta de instalacao.
        pngs = {(i["sizes"], i.get("purpose")): i for i in manifest["icons"]
                if i["type"] == "image/png"}
        self.assertEqual(pngs[("192x192", "any")]["src"], "icons/icon-192.png")
        self.assertEqual(pngs[("512x512", "any")]["src"], "icons/icon-512.png")
        self.assertEqual(pngs[("512x512", "maskable")]["src"],
                         "icons/icon-maskable-512.png")

    def test_icone_svg_valido_e_workflow_gera_pngs(self):
        svg = read("icons/icon.svg")
        root = ET.fromstring(svg)
        self.assertTrue(root.tag.endswith("svg"))
        self.assertEqual(root.attrib.get("viewBox"), "0 0 512 512")
        self.assertIn("#a3e635", svg)  # halter verde
        self.assertIn("#0b0f0a", svg)  # fundo preto
        # PNGs nao vao no push manual (so texto UTF-8): quem gera e
        # commita e o workflow, a partir do SVG.
        workflow = read(".github/workflows/gerar-icones.yml")
        for marker in ["contents: write", "cairosvg", "gerar_icones.py",
                       "icons/icon.svg", "workflow_dispatch"]:
            self.assertIn(marker, workflow)
        script = read("scripts/gerar_icones.py")
        for nome in ["icon-192.png", "icon-512.png",
                     "icon-maskable-512.png", "apple-touch-icon.png"]:
            self.assertIn(nome, script)
        html = read("index.html")
        self.assertIn('rel="apple-touch-icon"', html)
        self.assertIn("icons/apple-touch-icon.png", html)

    def test_botao_instalar_e_orientacao(self):
        html = read("index.html")
        for marker in ["install-box", "install-btn", "Instalar aplicativo",
                       "install-help"]:
            self.assertIn(marker, html)
        js = read("js/app.js")
        for marker in ["beforeinstallprompt", "appinstalled",
                       "display-mode: standalone", "navigator.standalone",
                       "Adicionar à Tela de Início", "menu ⋮"]:
            self.assertIn(marker, js)

    def test_service_worker_offline(self):
        sw = read("sw.js")
        for marker in ["caches.open", "skipWaiting", "clients.claim",
                       "index.html", "version.json", "icon-192.png",
                       "icon-maskable-512.png", "apple-touch-icon.png",
                       "cdn.jsdelivr.net", "Promise.allSettled"]:
            self.assertIn(marker, sw)
        js = read("js/app.js")
        # Abrir offline logado: ultimo perfil/treino guardados.
        for marker in ["PROFILE_CACHE_KEY", "STUDENT_CACHE_KEY", "readProfileCache"]:
            self.assertIn(marker, js)

    def test_admin_abre_logado_offline(self):
        js = read("js/app.js")
        # Regressao APK/TWA: getUser() offline volta user=null com erro
        # de rede (sem excecao); tratar como deslogado apagava o perfil
        # guardado e o personal caia no login sem internet.
        for marker in ["readProfileCache", "saveProfileCache",
                       "clearOfflineCache", "offlineRestored",
                       "isNetworkError", "if (!navigator.onLine)",
                       "área do personal restaurada"]:
            self.assertIn(marker, js)
        # Cache offline so guarda o proprio perfil (id/nome/email/papel):
        # nada de senha/token nem lista de alunos no aparelho.
        cache_fn = js[js.index("function saveProfileCache"):js.index("function clearOfflineCache")]
        for proibido in ["password", "token", "students"]:
            self.assertNotIn(proibido, cache_fn.lower())
        self.assertNotIn("ADMIN_CACHE", js)
        # Cache so e limpo com internet confirmando sessao invalida,
        # ou no sair/excluir conta.
        self.assertIn("clearOfflineCache();\n        return null;", js)
        # Ao reconectar, sessao e revalidada de verdade.
        self.assertIn("navigator.onLine && sb", js)

    def test_fila_offline_no_app(self):
        js = read("js/app.js")
        for marker in ["QUEUE_KEY", "Queue.flush", "client_id",
                       'addEventListener("online"']:
            self.assertIn(marker, js)


class TestSegurancaESql(unittest.TestCase):
    def test_sem_service_role_no_cliente(self):
        for rel in ["index.html", "js/app.js", "js/config.js"]:
            # O aviso "nunca coloque a service_role" pode existir;
            # o que não pode é uma chave atribuída no cliente.
            self.assertIsNone(re.search(r"service_?role\s*[:=]", read(rel), re.I), rel)

    def test_config_ligada_ao_supabase_real(self):
        config = read("js/config.js")
        self.assertIn("https://rfydhoiqbafnlszznvor.supabase.co", config)
        # Somente chave publicável no cliente, nunca secreta/service_role.
        self.assertIn("sb_publishable_", config)
        self.assertNotIn("sb_secret_", config)

    def test_rls_ligado_em_todas_as_tabelas(self):
        sql = read("supabase/schema.sql").lower()
        for table in ["profiles", "workouts", "exercises",
                      "workout_logs", "workout_completions"]:
            self.assertIn(f"alter table public.{table} enable row level security", sql)

    def test_politicas_de_separacao(self):
        sql = read("supabase/schema.sql").lower()
        # Aluno só enxerga o que é dele; admin enxerga todos.
        self.assertIn("student_id = auth.uid() or public.is_admin()", sql)
        self.assertIn("id = auth.uid() or public.is_admin()", sql)
        # Aluno só registra em nome próprio.
        self.assertIn("with check (student_id = auth.uid())", sql)
        # Só admin cria/edita treinos e exercícios.
        self.assertIn("workouts_admin_insert", sql)
        self.assertIn("exercises_admin_insert", sql)
        # Conta nova nasce aluno e ninguém vira admin sozinho.
        self.assertIn("'student'", sql)
        self.assertIn("prevent_role_change", sql)
        # Exclusão da própria conta existe e exige login.
        self.assertIn("delete_my_account", sql)
        self.assertIn("delete from auth.users where id = auth.uid()", sql)


    def test_login_sem_profile_cria_fallback(self):
        js = read("js/app.js")
        # Busca de profile não pode quebrar quando a linha não existe.
        self.assertIn("maybeSingle()", js)
        self.assertNotIn('.eq("id", user.id).single()', js)
        # Fallback cria profile de aluno com nome de metadata/e-mail.
        self.assertIn("user_metadata", js)
        self.assertIn('role: "student"', js)
        self.assertIn('.from("profiles")', js)
        # Erros crus do servidor não vão para a tela.
        self.assertIn("friendlyError", js)
        self.assertNotIn("err.message || String(err)", js)
        sql = read("supabase/schema.sql").lower()
        # Política de insert só do próprio profile e só como aluno,
        # mais backfill idempotente para contas já criadas.
        self.assertIn("profiles_insert_own_student", sql)
        self.assertIn("with check (id = auth.uid() and role = 'student')", sql)
        self.assertIn("on conflict (id) do nothing", sql)

    def test_sem_politica_aberta_para_anonimo(self):
        sql = read("supabase/schema.sql").lower()
        self.assertNotIn("to anon", sql)
        self.assertNotIn("using (true)", sql)


    def test_apk_twa_configurado(self):
        import json, re
        twa = json.loads(read("android/twa-manifest.json"))
        self.assertEqual(twa["packageId"], "io.github.marcelo1983daviart.treino")
        self.assertEqual(twa["host"], "marcelo1983davi-art.github.io")
        self.assertEqual(twa["fullScopeUrl"],
                         "https://marcelo1983davi-art.github.io/Treino/")
        self.assertGreaterEqual(twa["appVersionCode"], 1)
        self.assertEqual(twa["signingKey"],
                         {"path": "./android.keystore", "alias": "android"})
        # Assetlinks bate com pacote e impressao digital do twa-manifest.
        for caminho in (".well-known/assetlinks.json",
                        "site-raiz/.well-known/assetlinks.json"):
            links = json.loads(read(caminho))
            alvo = links[0]["target"]
            self.assertEqual(alvo["package_name"], twa["packageId"])
            fp = alvo["sha256_cert_fingerprints"][0]
            self.assertRegex(fp, r"^([0-9A-F]{2}:){31}[0-9A-F]{2}$")
            self.assertEqual(fp, twa["fingerprints"][0]["value"])
        # Workflow curto (Marcelo cola pelo celular, corta ~100 linhas)
        # chamando scripts/gerar_apk.sh, onde fica a logica.
        wf = read(".github/workflows/gerar-apk.yml")
        self.assertLessEqual(len(wf.splitlines()), 60)
        for trecho in ("ANDROID_KEYSTORE_BASE64", "scripts/gerar_apk.sh"):
            self.assertIn(trecho, wf)
        script = read("scripts/gerar_apk.sh")
        for trecho in ("GITHUB_RUN_NUMBER", "gh release create",
                       "bubblewrap update --skipVersionUpgrade",
                       "gradlew assembleRelease", "zipalign", "apksigner",
                       "env:KS_PASS", "bin/keytool\" -list", "mavenCentral()"):
            self.assertIn(trecho, script)
        # Sem `bubblewrap build`: ele tambem assina um AAB nao usado e uma
        # falha nele derruba o passo mesmo com o APK pronto (run
        # 50423641202). Senhas aparadas: colar pelo celular pode trazer
        # quebra de linha no fim do Secret.
        self.assertNotIn("bubblewrap build", script)
        self.assertIn("tr -d '\\r\\n'", script)
        # Senha da chave = senha do keystore, por desenho. O Secret
        # ANDROID_KEY_PASSWORD foi colado pelo celular, divergiu e o
        # apksigner falhou ao recuperar a chave (KeyProtector.recover)
        # so no fim do build: o script nao pode le-lo, usa KS_PASS nos
        # dois lugares e valida a senha da chave cedo com -certreq
        # (o -list so confere a senha do keystore).
        self.assertNotIn('"${ANDROID_KEY_PASSWORD', script)
        self.assertIsNone(re.search(r"\bKEY_PASS\b", script))
        self.assertIn("--ks-pass env:KS_PASS --key-pass env:KS_PASS", script)
        self.assertIn('bin/keytool" -certreq', script)
        self.assertIn("-keypass:env KS_PASS", script)
        # SDK do runner via sdkmanager (setup-android falhou na run
        # 50422698346); Bubblewrap 1.28.1 exige SDK 36/build-tools 36.1.0.
        self.assertNotIn("uses: android-actions/setup-android", wf + script)
        for trecho in ("sdkmanager", "--licenses", "platforms;android-36",
                       "build-tools;36.1.0", "/usr/local/lib/android/sdk"):
            self.assertIn(trecho, script)
        self.assertIn("*.keystore", read(".gitignore"))
        self.assertFalse((ROOT / "android" / "android.keystore").exists())


if __name__ == "__main__":
    unittest.main()
