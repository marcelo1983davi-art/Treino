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
        sizes = {icon["sizes"] for icon in manifest["icons"]}
        self.assertIn("192x192", sizes)
        self.assertIn("512x512", sizes)
        purposes = {icon.get("purpose") for icon in manifest["icons"]}
        self.assertIn("maskable", purposes)
        # Um único SVG escalável atende aos tamanhos declarados,
        # para o repositório conter somente arquivos de texto UTF-8.
        for icon in manifest["icons"]:
            self.assertEqual(icon["src"], "icons/icon.svg")
            self.assertEqual(icon["type"], "image/svg+xml")

    def test_icone_svg_valido_e_sem_png(self):
        svg = read("icons/icon.svg")
        root = ET.fromstring(svg)
        self.assertTrue(root.tag.endswith("svg"))
        self.assertEqual(root.attrib.get("viewBox"), "0 0 512 512")
        self.assertIn("#a3e635", svg)  # halter verde
        self.assertIn("#0b0f0a", svg)  # fundo preto
        self.assertEqual(list((ROOT / "icons").glob("*.png")), [])
        for rel in ["index.html", "privacidade.html", "excluir-conta.html",
                    "manifest.webmanifest", "sw.js"]:
            content = read(rel)
            self.assertIn("icons/icon.svg", content, rel)
            self.assertNotIn(".png", content, rel)

    def test_service_worker_offline(self):
        sw = read("sw.js")
        for marker in ["caches.open", "skipWaiting", "clients.claim",
                       "index.html", "version.json"]:
            self.assertIn(marker, sw)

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


if __name__ == "__main__":
    unittest.main()
