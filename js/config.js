// ===== Configuração pública do app =====
// Ligado ao projeto Supabase real na Etapa 2 (chave publicável).
// A chave anon é pública por desenho: quem protege os dados são as regras
// de acesso do banco (RLS em supabase/schema.sql).
// NUNCA coloque aqui a chave "service_role" nem qualquer senha.
window.APP_CONFIG = {
  supabaseUrl: "https://rfydhoiqbafnlszznvor.supabase.co",
  supabaseAnonKey: "sb_publishable_t094abJSgEW9UFR5bu7eow_UDGhgWHq"
};
