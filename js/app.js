"use strict";
/* =====================================================================
   Marcelo Treino — lógica do aplicativo
   Seções: 1 constantes/estado · 2 utilidades · 3 camada de dados
   (Supabase ou demonstração local) · 4 fila offline · 5 telas
   (aluno/admin) · 6 autenticação/exclusão · 7 versão/PWA/início
   ===================================================================== */

/* ===== 1. Constantes e estado ===== */
const APP_VERSION = "1.7.1";
const QUEUE_KEY = "mt_offline_queue_v1";
const DEMO_KEY = "mt_demo_db_v1";
const DEMO_SESSION_KEY = "mt_demo_session_v1";
const PROFILE_CACHE_KEY = "mt_profile_cache_v1";
const STUDENT_CACHE_KEY = "mt_student_cache_v1";
const cfg = window.APP_CONFIG || {};
const SUPABASE_READY = Boolean(cfg.supabaseUrl && cfg.supabaseAnonKey);
let sb = null;                 // cliente Supabase (quando configurado)
let currentUser = null;        // {id, email, name, role}
let selectedStudentId = null;  // aluno selecionado na área do personal
let studentCache = { workouts: [], exercises: [], logs: [], completions: [] };

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];

/* ===== 2. Utilidades ===== */
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uid = () => (crypto.randomUUID ? crypto.randomUUID()
  : "id-" + Date.now() + "-" + Math.random().toString(16).slice(2));
const fmtDate = (iso) => new Date(iso).toLocaleString("pt-BR",
  { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/* Mensagens amigáveis: nunca mostrar erro cru do servidor ao usuário. */
function friendlyError(err) {
  const raw = String(err?.message || err || "").toLowerCase();
  const code = String(err?.code || "");
  if (raw.includes("invalid login credentials"))
    return "E-mail ou senha incorretos. Confira e tente de novo.";
  if (raw.includes("email not confirmed"))
    return "Confirme seu e-mail pelo link que enviamos e depois entre.";
  if (raw.includes("already registered") || raw.includes("already exists"))
    return "Este e-mail já tem conta. Use a aba Entrar.";
  if (raw.includes("password") && (raw.includes("least") || raw.includes("weak") || raw.includes("short")))
    return "Senha muito curta ou fraca. Use pelo menos 6 caracteres.";
  if (raw.includes("rate limit") || raw.includes("too many"))
    return "Muitas tentativas seguidas. Espere um pouco e tente de novo.";
  if (raw.includes("failed to fetch") || raw.includes("network"))
    return "Sem conexão com o servidor. Confira a internet e tente de novo.";
  if (code === "PGRST116" || raw.includes("coerce"))
    return "Não encontramos seu cadastro completo. Saia, entre de novo e, se continuar, fale com o personal.";
  if (raw.includes("row-level security") || raw.includes("permission denied"))
    return "Seu cadastro ainda não foi liberado no servidor. Fale com o personal para concluir a configuração.";
  return "Algo não deu certo agora. Tente de novo em alguns instantes.";
}
function toast(msg) {
  const el = $("#toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  setTimeout(() => el.classList.add("hidden"), 3200);
}
function showView(name) {
  ["auth", "student", "admin", "privacy", "delete"].forEach((v) =>
    $("#view-" + v).classList.toggle("hidden", v !== name));
  $("#logout-btn").classList.toggle("hidden", !currentUser);
  $("#delete-need-login").classList.toggle("hidden", Boolean(currentUser));
}

/* Último perfil conhecido (só id/nome/e-mail/papel, nunca senha/token
   nem dados de alunos): permite reabrir logado sem internet, inclusive
   a área do personal. É só restauração de tela neste aparelho; qualquer
   leitura/escrita real continua exigindo sessão válida e RLS no banco,
   e a sessão é revalidada assim que a internet volta. */
function readProfileCache() {
  try {
    const cached = JSON.parse(localStorage.getItem(PROFILE_CACHE_KEY) || "null");
    if (cached?.id && (cached.role === "admin" || cached.role === "student"))
      return { id: cached.id, name: cached.name || "", email: cached.email || "",
        role: cached.role };
  } catch { /* cache corrompido: ignora */ }
  return null;
}
function saveProfileCache(profile) {
  if (!profile?.id) return;
  localStorage.setItem(PROFILE_CACHE_KEY, JSON.stringify(
    { id: profile.id, name: profile.name, email: profile.email, role: profile.role }));
}
function clearOfflineCache() {
  localStorage.removeItem(PROFILE_CACHE_KEY);
  localStorage.removeItem(STUDENT_CACHE_KEY);
}
const isNetworkError = (err) => /fetch|network|offline/i.test(
  String(err?.message || err || ""));

/* ===== 3. Camada de dados =====
   Mesma interface para os dois modos:
   - Supabase: dados reais na nuvem, separados por RLS no banco.
   - Demonstração local: só neste aparelho, para testar as telas
     antes da publicação. Nunca é usado quando o Supabase está ligado. */
async function sha256(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function demoDb() {
  let db = JSON.parse(localStorage.getItem(DEMO_KEY) || "null");
  if (!db) {
    db = { users: [], workouts: [], exercises: [], logs: [], completions: [] };
    localStorage.setItem(DEMO_KEY, JSON.stringify(db));
  }
  return db;
}
const saveDemoDb = (db) => localStorage.setItem(DEMO_KEY, JSON.stringify(db));

async function demoSeed() {
  const db = demoDb();
  if (db.users.length) return;
  const admin = { id: uid(), name: "Marcelo (personal demo)", email: "personal@demo.local",
    pass: await sha256("demo1234"), role: "admin" };
  const aluno = { id: uid(), name: "Aluno Demo", email: "aluno@demo.local",
    pass: await sha256("demo1234"), role: "student" };
  const w = { id: uid(), student_id: aluno.id, title: "Treino A - Quadríceps", day_label: "A" };
  db.users.push(admin, aluno);
  db.workouts.push(w);
  db.exercises.push(
    { id: uid(), workout_id: w.id, name: "Agachamento Smith", sets_reps: "20, 15, 12, 10", method: "Pirâmide progressão", sort_order: 1 },
    { id: uid(), workout_id: w.id, name: "Leg Press 45", sets_reps: "4x10-12", method: "", sort_order: 2 },
    { id: uid(), workout_id: w.id, name: "Cadeira Extensora", sets_reps: "3x25-30", method: "", sort_order: 3 });
  saveDemoDb(db);
}

const Data = {
  /* --- sessão / perfil --- */
  async signUp(name, email, password) {
    if (SUPABASE_READY) {
      const { error } = await sb.auth.signUp({ email, password,
        options: { data: { name } } });
      if (error) throw new Error(friendlyError(error));
      return "Conta criada. Se o e-mail pedir confirmação, confirme e depois entre.";
    }
    const db = demoDb();
    if (db.users.some((u) => u.email === email)) throw new Error("Este e-mail já tem conta.");
    const user = { id: uid(), name, email, pass: await sha256(password), role: "student" };
    db.users.push(user); saveDemoDb(db);
    localStorage.setItem(DEMO_SESSION_KEY, user.id);
    return null;
  },
  async signIn(email, password) {
    if (SUPABASE_READY) {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw new Error(friendlyError(error));
      return;
    }
    const db = demoDb();
    const user = db.users.find((u) => u.email === email);
    if (!user || user.pass !== await sha256(password))
      throw new Error("E-mail ou senha incorretos.");
    localStorage.setItem(DEMO_SESSION_KEY, user.id);
  },
  async signOut() {
    /* Sair tem que funcionar também sem internet: limpa o aparelho
       mesmo se o servidor não responder. */
    if (SUPABASE_READY) { try { await sb.auth.signOut(); } catch { /* offline */ } }
    clearOfflineCache();
    localStorage.removeItem(DEMO_SESSION_KEY);
    currentUser = null;
  },
  async loadCurrentUser() {
    if (SUPABASE_READY) {
      const cached = readProfileCache();
      /* Sem internet, não chama a autenticação: no APK (TWA) o
         getUser()/refresh offline pode falhar ou derrubar a sessão
         guardada, e era isso que jogava o personal para o login.
         Restaura a última tela (aluno ou personal) do perfil guardado;
         sem cache, não há o que restaurar. */
      if (!navigator.onLine)
        return cached ? { ...cached, offlineRestored: true } : null;
      let user = null, authError = null;
      try {
        ({ data: { user }, error: authError } = await sb.auth.getUser());
      } catch (err) { authError = err; }
      if (!user) {
        /* getUser() offline/erro de rede NÃO lança exceção: volta
           user=null com error. Tratar isso como "deslogado" apagava o
           perfil guardado. Só limpa o cache quando o servidor, com
           internet, confirma que não há sessão válida. */
        if (authError && isNetworkError(authError) && cached)
          return { ...cached, offlineRestored: true };
        clearOfflineCache();
        return null;
      }
      const { data: profile, error } = await sb.from("profiles")
        .select("id,name,email,role").eq("id", user.id).maybeSingle();
      if (error) {
        if (cached && cached.id === user.id)
          return { ...cached, offlineRestored: true };
        throw new Error(friendlyError(error));
      }
      if (profile) { saveProfileCache(profile); return profile; }
      /* Fallback: conta autenticada sem profile (ex.: trigger não rodou).
         Cria o próprio profile de aluno, permitido pela política
         profiles_insert_own_student, e continua o login. */
      const meta = user.user_metadata || {};
      const fallback = {
        id: user.id,
        name: meta.name || meta.full_name ||
          (user.email ? user.email.split("@")[0] : "Aluno"),
        email: user.email || "",
        role: "student"
      };
      const { data: created, error: insertError } = await sb.from("profiles")
        .insert(fallback).select("id,name,email,role").maybeSingle();
      if (!insertError && created) { saveProfileCache(created); return created; }
      /* Corrida com o trigger ou profile criado em outra aba: relê. */
      const { data: again } = await sb.from("profiles")
        .select("id,name,email,role").eq("id", user.id).maybeSingle();
      if (again) { saveProfileCache(again); return again; }
      /* Sem conseguir gravar (ex.: política ainda não aplicada no banco),
         não trava o login: entra como aluno com os dados da conta.
         O personal precisa aplicar o schema atualizado para o profile
         ficar salvo e aparecer na lista de alunos. */
      console.error("profile fallback não gravado:", insertError);
      saveProfileCache(fallback);
      return fallback;
    }
    const id = localStorage.getItem(DEMO_SESSION_KEY);
    const user = demoDb().users.find((u) => u.id === id);
    return user ? { id: user.id, name: user.name, email: user.email, role: user.role } : null;
  },
  async deleteMyAccount() {
    if (SUPABASE_READY) {
      const { error } = await sb.rpc("delete_my_account");
      if (error) throw error;
      try { await sb.auth.signOut(); } catch { /* conta já excluída */ }
      clearOfflineCache();
      return;
    }
    const db = demoDb();
    const myWorkouts = db.workouts.filter((w) => w.student_id === currentUser.id).map((w) => w.id);
    db.users = db.users.filter((u) => u.id !== currentUser.id);
    db.workouts = db.workouts.filter((w) => w.student_id !== currentUser.id);
    db.exercises = db.exercises.filter((e) => !myWorkouts.includes(e.workout_id));
    db.logs = db.logs.filter((l) => l.student_id !== currentUser.id);
    db.completions = db.completions.filter((c) => c.student_id !== currentUser.id);
    saveDemoDb(db);
    localStorage.removeItem(DEMO_SESSION_KEY);
  },

  /* --- leitura --- */
  async listStudents() {
    if (SUPABASE_READY) {
      const { data, error } = await sb.from("profiles")
        .select("id,name,email,role").eq("role", "student").order("name");
      if (error) throw error;
      return data;
    }
    return demoDb().users.filter((u) => u.role === "student");
  },
  async loadStudentData(studentId) {
    if (SUPABASE_READY) {
      const [w, l, c] = await Promise.all([
        sb.from("workouts").select("*").eq("student_id", studentId).order("created_at"),
        sb.from("workout_logs").select("*").eq("student_id", studentId)
          .order("created_at", { ascending: false }).limit(50),
        sb.from("workout_completions").select("*").eq("student_id", studentId)
          .order("completed_at", { ascending: false }).limit(50)]);
      for (const r of [w, l, c]) if (r.error) throw r.error;
      let exercises = [];
      if (w.data.length) {
        const ex = await sb.from("exercises").select("*")
          .in("workout_id", w.data.map((x) => x.id)).order("sort_order");
        if (ex.error) throw ex.error;
        exercises = ex.data;
      }
      const data = { workouts: w.data, exercises, logs: l.data, completions: c.data };
      if (currentUser && studentId === currentUser.id)
        localStorage.setItem(STUDENT_CACHE_KEY, JSON.stringify(data));
      return data;
    }
    const db = demoDb();
    const workouts = db.workouts.filter((x) => x.student_id === studentId);
    return {
      workouts,
      exercises: db.exercises.filter((e) => workouts.some((w) => w.id === e.workout_id))
        .sort((a, b) => a.sort_order - b.sort_order),
      logs: db.logs.filter((l) => l.student_id === studentId)
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
      completions: db.completions.filter((c) => c.student_id === studentId)
        .sort((a, b) => b.completed_at.localeCompare(a.completed_at))
    };
  },

  /* --- escrita do personal --- */
  async createWorkout(studentId, title, dayLabel) {
    const row = { student_id: studentId, title, day_label: dayLabel || null,
      created_by: currentUser.id };
    if (SUPABASE_READY) {
      const { data, error } = await sb.from("workouts").insert(row).select("id").single();
      if (error) throw error;
      return data.id;
    }
    const db = demoDb(); const id = uid(); db.workouts.push({ id, ...row }); saveDemoDb(db);
    return id;
  },
  async deleteWorkout(workoutId) {
    if (SUPABASE_READY) {
      const { error } = await sb.from("workouts").delete().eq("id", workoutId);
      if (error) throw error;
    } else {
      const db = demoDb();
      db.workouts = db.workouts.filter((w) => w.id !== workoutId);
      db.exercises = db.exercises.filter((e) => e.workout_id !== workoutId);
      saveDemoDb(db);
    }
  },
  async createExercise(workoutId, name, setsReps, method, sortOrder) {
    const row = { workout_id: workoutId, name, sets_reps: setsReps,
      method: method || null, sort_order: sortOrder };
    if (SUPABASE_READY) {
      const { error } = await sb.from("exercises").insert(row);
      if (error) throw error;
    } else {
      const db = demoDb(); db.exercises.push({ id: uid(), ...row }); saveDemoDb(db);
    }
  },
  async updateExercise(exerciseId, fields) {
    if (SUPABASE_READY) {
      const { error } = await sb.from("exercises").update(fields).eq("id", exerciseId);
      if (error) throw error;
    } else {
      const db = demoDb();
      Object.assign(db.exercises.find((e) => e.id === exerciseId), fields);
      saveDemoDb(db);
    }
  },
  async deleteExercise(exerciseId) {
    if (SUPABASE_READY) {
      const { error } = await sb.from("exercises").delete().eq("id", exerciseId);
      if (error) throw error;
    } else {
      const db = demoDb();
      db.exercises = db.exercises.filter((e) => e.id !== exerciseId);
      saveDemoDb(db);
    }
  },

  /* --- escrita do aluno (passa pela fila offline) --- */
  async insertLog(log) {
    if (SUPABASE_READY) {
      const { error } = await sb.from("workout_logs")
        .upsert(log, { onConflict: "client_id", ignoreDuplicates: true });
      if (error) throw error;
    } else {
      const db = demoDb();
      if (!db.logs.some((l) => l.client_id === log.client_id)) db.logs.push(log);
      saveDemoDb(db);
    }
  },
  async insertCompletion(completion) {
    if (SUPABASE_READY) {
      const { error } = await sb.from("workout_completions")
        .upsert(completion, { onConflict: "client_id", ignoreDuplicates: true });
      if (error) throw error;
    } else {
      const db = demoDb();
      if (!db.completions.some((c) => c.client_id === completion.client_id))
        db.completions.push(completion);
      saveDemoDb(db);
    }
  }
};

/* ===== 4. Fila offline =====
   Registro feito sem internet fica no aparelho e é enviado quando a
   conexão volta. client_id único evita duplicar no reenvio. */
const Queue = {
  read: () => JSON.parse(localStorage.getItem(QUEUE_KEY) || "[]"),
  write: (items) => localStorage.setItem(QUEUE_KEY, JSON.stringify(items)),
  add(item) { const q = Queue.read(); q.push(item); Queue.write(q); Queue.renderBanner(); },
  async flush() {
    if (!navigator.onLine) return;
    let items = Queue.read();
    const remaining = [];
    for (const item of items) {
      try {
        if (item.type === "log") await Data.insertLog(item.payload);
        else await Data.insertCompletion(item.payload);
      } catch { remaining.push(item); }
    }
    Queue.write(remaining);
    Queue.renderBanner();
    if (items.length && !remaining.length) toast("Registros sincronizados.");
  },
  renderBanner() {
    const n = Queue.read().length;
    const el = $("#queue-banner");
    el.classList.toggle("hidden", n === 0);
    el.textContent = n ? `${n} registro(s) aguardando internet para sincronizar.` : "";
  }
};
async function saveStudentRecord(type, payload) {
  if (!navigator.onLine) { Queue.add({ type, payload }); toast("Sem internet: registro guardado no aparelho."); return; }
  try {
    if (type === "log") await Data.insertLog(payload);
    else await Data.insertCompletion(payload);
    toast("Registro salvo.");
  } catch {
    Queue.add({ type, payload });
    toast("Não deu para enviar agora: registro guardado para sincronizar.");
  }
}

/* ===== 5. Telas ===== */
function exerciseName(id) {
  return studentCache.exercises.find((e) => e.id === id)?.name || "Exercício";
}

/* Cronograma fase 24 (Team Brambilla), para o personal usar no próprio app */
const FASE24 = [
 ["A","Treino A - Quadríceps",[["Agachamento Smith","20, 15, 12, 10","pirâmide progressão"],["Agachamento Hack","1x15 + 2x8-10",""],["Leg Press 45","4x10-12",""],["Leg Press 180 Horizontal Bilateral","3x8-10","pico + drop-set na última"],["Cadeira Extensora","3x25-30",""],["Cadeira Adutora","3x12-15",""],["Panturrilha Sentado","3x12-15","pico 2s"]]],
 ["B","Treino B - Peito e Tríceps",[["Supino Vertical Máquina","20, 15, 12, 10","pirâmide"],["Supino Inclinado com Halteres","1x15 + 2x10",""],["Supino Reto com Barra","3x10-12","drop-set na última"],["Cross Over Polia Alta","4x10-12","pico"],["Peck Deck Voador","3x10-12","drop-set na última"],["Tríceps Pulley Corda","2x15 + 2x8","drop-set na última"],["Tríceps Pulley Inverso","4x10-12",""]]],
 ["C","Treino C - Costas e Bíceps",[["Puxador Alto Pegada Aberta Neutra","20, 15, 12, 10","pirâmide"],["Puxador Articulado Pegada Supinada Unilateral","2x15 + 2x10",""],["Remada Cavalinho Pegada Pronada","3x10-12",""],["Remada Baixa com Triângulo","15, 12, 10, 8","pirâmide + drop-set na última"],["Remada Serrote Unilateral","3x10-12",""],["Rosca Scott Máquina","2x15 + 2x8","drop-set na última"],["Rosca Alternada com Halteres","4x10-12",""]]],
 ["D","Treino D - Ombro, Trapézio e Abdominal",[["Desenvolvimento Máquina Pegada Neutra","20, 15, 12, 10, 8","pirâmide"],["Elevação Lateral com Halteres","15, 12, 10, 8","pirâmide + drop-set na última"],["Desenvolvimento Livre com Halteres x Elevação Frontal Alternada","3x10-12","bi-set"],["Crucifixo Inverso no Voador","15, 12, 10, 8","pirâmide + drop-set na última"],["Remada Alta na Polia","3x10-12","slow excêntrica"],["Abdominal Reto no Solo","3x15-20",""],["Abdominal Máquina","4x10-12",""],["Banco Romano Lombar","3x12-15",""]]],
 ["E","Treino E - Posterior",[["Mesa Flexora","20, 15, 12, 10","pirâmide"],["Stiff com Barra","1x15 + 2x8-10",""],["Cadeira Flexora","4x10-12","drop-set na última"],["Agachamento Búlgaro","3x10-12",""],["Elevação Pélvica","4x10-12","pico"],["Panturrilha Sentado","3x12-15","pico"]]],
 ["F","Treino F - Superior Completo",[["Supino Reto Articulado","20, 15, 12, 10, 8","pirâmide"],["Cross Over Polia Média","2x12 + 2x8-10","drop-set na última"],["Puxador Frente Pegada Aberta Neutra","20, 15, 12, 10, 8","pirâmide"],["Remada Baixa Pegada Supinada","2x12 + 2x8-10","drop-set na última"],["Desenvolvimento Livre x Elevação Lateral com Halteres","3x10-12","bi-set"],["Tríceps Pulley Barra V","15, 12, 10, 8, 6","pirâmide"],["Rosca Direta na Polia","15, 12, 10, 8, 6","pirâmide"]]]
];

/* Treino intermediário 5 dias: emagrecer e definir, academia completa */
const ESPOSA = [
 ["A","Treino A - Inferiores e Glúteo",[["Agachamento Smith","4x10-12","descanso 60s"],["Leg Press 45","3x12-15",""],["Agachamento Búlgaro","3x10 cada perna",""],["Cadeira Extensora","3x15","drop-set na última"],["Cadeira Adutora","3x15",""],["Panturrilha Sentado","4x15","pico 2s"]]],
 ["B","Treino B - Costas e Bíceps + Cárdio",[["Puxador Alto Pegada Aberta Neutra","4x10-12","descanso 60s"],["Remada Baixa com Triângulo","3x12",""],["Remada Serrote Unilateral","3x10 cada lado",""],["Crucifixo Inverso no Voador","3x15",""],["Rosca Alternada com Halteres","3x12",""],["Abdominal Reto no Solo","3x15-20","cárdio 25 min no final"]]],
 ["C","Treino C - Posterior e Glúteo",[["Elevação Pélvica","4x10-12","pico 2s"],["Stiff com Barra","3x10-12",""],["Mesa Flexora","3x12-15",""],["Cadeira Flexora","3x12","drop-set na última"],["Agachamento Hack","3x10-12",""],["Panturrilha Sentado","4x15",""]]],
 ["D","Treino D - Peito, Ombro e Tríceps",[["Supino Inclinado com Halteres","3x10-12","descanso 60s"],["Peck Deck Voador","3x12-15",""],["Desenvolvimento Livre com Halteres x Elevação Frontal Alternada","3x10-12","bi-set"],["Elevação Lateral com Halteres","3x15",""],["Tríceps Pulley Corda","3x12-15",""],["Abdominal Máquina","3x15","cárdio 25 min no final"]]],
 ["E","Treino E - Corpo Todo Metabólico",[["Agachamento Smith","3x12","circuito, descanso 45s"],["Supino Reto Articulado","3x12",""],["Puxador Frente Pegada Aberta Neutra","3x12",""],["Elevação Pélvica","3x12","pico"],["Remada Baixa Pegada Supinada","3x12",""],["Banco Romano Lombar","3x12-15","cárdio 30 min no final"]]]
];
async function importTemplate(template, targetId, label) {
  if (!navigator.onLine) return toast("Sem internet: conecte-se para colocar o treino.");
  const studentId = targetId || currentUser.id;
  const data = studentId === currentUser.id ? studentCache : await Data.loadStudentData(studentId);
  const existing = new Set(data.workouts.map((w) => w.title));
  let created = 0;
  for (const [day, title, exercises] of template) {
    if (existing.has(title)) continue;
    const workoutId = await Data.createWorkout(studentId, title, day);
    let order = 1;
    for (const [name, sets, method] of exercises)
      await Data.createExercise(workoutId, name, sets, method, order++);
    created++;
  }
  toast(created ? `${label} colocado: ${created} treino(s).` : `${label} já está neste aluno.`);
  if (studentId === currentUser.id) renderStudent(); else renderAdmin();
}

async function importFase24(targetId) {
  if (!navigator.onLine) return toast("Sem internet: conecte-se para colocar o cronograma.");
  const studentId = targetId || currentUser.id;
  const data = studentId === currentUser.id ? studentCache : await Data.loadStudentData(studentId);
  const existing = new Set(data.workouts.map((w) => w.title));
  let created = 0;
  for (const [day, title, exercises] of FASE24) {
    if (existing.has(title)) continue;
    const workoutId = await Data.createWorkout(studentId, title, day);
    let order = 1;
    for (const [name, sets, method] of exercises)
      await Data.createExercise(workoutId, name, sets, method, order++);
    created++;
  }
  toast(created ? `Cronograma fase 24 colocado: ${created} treino(s).` : "O cronograma fase 24 já está neste aluno.");
  if (studentId === currentUser.id) renderStudent(); else renderAdmin();
}

/* Treino escolhido para treinar agora: enquanto ele estiver ativo,
   a tela mostra só ele. Finalizar (ou voltar) mostra todos de novo. */
function activeWorkoutKey() { return "active-workout-" + (currentUser?.id || ""); }
function activeWorkoutId() { return localStorage.getItem(activeWorkoutKey()); }
function setActiveWorkout(id) {
  if (id) localStorage.setItem(activeWorkoutKey(), id);
  else localStorage.removeItem(activeWorkoutKey());
}
function sessionStart(workoutId) {
  return localStorage.getItem("session-" + workoutId);
}
function todaySets(exerciseId, workoutId) {
  const today = new Date().toISOString().slice(0, 10);
  const start = workoutId ? sessionStart(workoutId) : null;
  const sets = studentCache.logs.filter((l) => l.exercise_id === exerciseId
    && (start ? (l.created_at || "") >= start : (l.created_at || "").startsWith(today)))
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  if (!sets.length) return "";
  return `<div class="today-sets">${sets.map((l, i) => `<span>Série ${i + 1}: ${l.load_kg ?? "-"} kg x ${l.reps_done ?? "-"}</span>`).join("")}</div>`;
}
function finishedKey() { return "finished-" + new Date().toISOString().slice(0, 10); }
function isFinished(exerciseId) {
  return JSON.parse(localStorage.getItem(finishedKey()) || "[]").includes(exerciseId);
}
async function renderStudent() {
  $("#student-hello").textContent = `Meu treino, ${currentUser.name.split(" ")[0]}`;
  $("#admin-nav-student").classList.toggle("hidden", currentUser.role !== "admin");
  $("#import-fase24").classList.toggle("hidden", currentUser.role !== "admin");
  try {
    studentCache = await Data.loadStudentData(currentUser.id);
  } catch {
    /* Offline: mostra o ultimo treino guardado no aparelho;
       registros novos entram na fila e sincronizam depois. */
    studentCache = JSON.parse(localStorage.getItem(STUDENT_CACHE_KEY) || "null")
      || { workouts: [], exercises: [], logs: [], completions: [] };
    if (!navigator.onLine) toast("Sem internet: mostrando seu treino guardado no aparelho.");
  }
  const box = $("#student-workouts");
  const activeId = activeWorkoutId();
  const visibleWorkouts = activeId
    ? studentCache.workouts.filter((w) => w.id === activeId) : studentCache.workouts;
  if (activeId && !visibleWorkouts.length) setActiveWorkout(null);
  if (!studentCache.workouts.length) {
    box.innerHTML = `<div class="card"><p>Seu personal ainda não montou seu treino aqui. Assim que ele montar, aparece nesta tela.</p></div>`;
  } else {
    box.innerHTML = visibleWorkouts.map((w) => {
      const exercises = studentCache.exercises.filter((e) => e.workout_id === w.id);
      return `<article class="workout-card">
        <div class="exercise-head"><h3>${esc(w.title)}</h3>
        ${w.day_label ? `<span class="badge">${esc(w.day_label)}</span>` : ""}</div>
        ${activeId === w.id
          ? `<button class="btn btn-block back-btn" type="button">← Ver todos os treinos</button>`
          : `<button class="btn btn-primary btn-block start-btn" data-workout="${w.id}" type="button">Iniciar treino</button>`}
        ${exercises.map((e) => `<div class="exercise">
          <div class="exercise-head"><strong>${esc(e.name)}</strong>
            <span class="badge">${esc(e.sets_reps)}</span></div>
          ${e.method ? `<p class="muted small">${esc(e.method)}</p>` : ""}
          ${window.EXERCISE_IMAGES?.[e.name] ? `<img class="exercise-img" src="${window.EXERCISE_IMAGES[e.name]}" alt="${esc(e.name)}" loading="lazy">` : ""}
          ${todaySets(e.id, w.id)}
          <form class="log-form log-grid" data-workout="${w.id}" data-exercise="${e.id}">
            <label>Carga (kg)<input name="load_kg" type="number" step="0.5" min="0" inputmode="decimal" placeholder="Ex.: 40" required></label>
            <label>Repetições<input name="reps_done" type="number" min="1" inputmode="numeric" placeholder="Ex.: 10" required></label>
            <button class="btn btn-primary" type="submit">Registrar série</button>
          </form>
          <button class="btn finish-exercise" data-exercise="${e.id}" type="button">${isFinished(e.id) ? "Exercício finalizado ✔ (tocar para reabrir)" : "Finalizar exercício"}</button>
        </div>`).join("") || `<p class="muted">Sem exercícios neste treino ainda.</p>`}
        <button class="btn btn-primary btn-block done-btn" data-workout="${w.id}" type="button">Finalizar treino</button>
      </article>`;
    }).join("");
  }
  /* Com um treino selecionado, o histórico é só dele e só de hoje
     (a partir do Iniciar treino, se houver). Sem seleção, é o geral. */
  const today = new Date().toISOString().slice(0, 10);
  const activeStart = activeId ? sessionStart(activeId) : null;
  const inScope = (workoutId, when) => !activeId
    || (workoutId === activeId
      && (activeStart ? (when || "") >= activeStart : (when || "").startsWith(today)));
  const history = [
    ...studentCache.logs.filter((l) => inScope(l.workout_id, l.created_at))
      .map((l) => ({ when: l.created_at,
        text: `${exerciseName(l.exercise_id)} — ${l.load_kg ?? "-"} kg x ${l.reps_done ?? "-"} reps` })),
    ...studentCache.completions.filter((c) => inScope(c.workout_id, c.completed_at))
      .map((c) => ({ when: c.completed_at, text: "Treino concluído ✔" }))
  ].sort((a, b) => b.when.localeCompare(a.when)).slice(0, 20);
  const historyTitle = document.querySelector("#view-student h3");
  if (historyTitle) historyTitle.textContent = activeId
    ? "Histórico de hoje deste treino" : "Histórico recente";
  $("#student-history").innerHTML = history.length
    ? history.map((h) => `<div class="history-item"><span>${esc(h.text)}</span><span class="muted small">${fmtDate(h.when)}</span></div>`).join("")
    : `<p class="muted">${activeId ? "Nenhuma série registrada neste treino hoje ainda." : "Nenhum registro ainda. Seu histórico aparece aqui."}</p>`;

  $$(".log-form").forEach((form) => form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const fd = new FormData(form);
    if (fd.get("load_kg") === "" || fd.get("reps_done") === "" || Number(fd.get("reps_done")) < 1)
      return toast("Coloca a carga e as repetições da série antes de registrar.");
    await saveStudentRecord("log", {
      id: uid(), client_id: uid(), student_id: currentUser.id,
      workout_id: form.dataset.workout, exercise_id: form.dataset.exercise,
      load_kg: fd.get("load_kg") === "" ? null : Number(fd.get("load_kg")),
      reps_done: fd.get("reps_done") === "" ? null : Number(fd.get("reps_done")),
      created_at: new Date().toISOString()
    });
    const load = fd.get("load_kg");
    form.reset();
    form.elements.load_kg.value = load;
    toast("Série registrada. Pode fazer a próxima.");
    if (navigator.onLine) renderStudent();
  }));
  $$(".finish-exercise").forEach((btn) => btn.addEventListener("click", () => {
    const done = JSON.parse(localStorage.getItem(finishedKey()) || "[]");
    const id = btn.dataset.exercise;
    const next = done.includes(id) ? done.filter((x) => x !== id) : [...done, id];
    localStorage.setItem(finishedKey(), JSON.stringify(next));
    toast(next.includes(id) ? "Exercício finalizado. Próximo!" : "Exercício reaberto.");
    renderStudent();
  }));
  $$(".start-btn").forEach((btn) => btn.addEventListener("click", () => {
    localStorage.setItem("session-" + btn.dataset.workout, new Date().toISOString());
    setActiveWorkout(btn.dataset.workout);
    toast("Treino iniciado. Bora!");
    renderStudent();
  }));
  $$(".back-btn").forEach((btn) => btn.addEventListener("click", () => {
    setActiveWorkout(null);
    renderStudent();
  }));
  $$(".done-btn").forEach((btn) => btn.addEventListener("click", async () => {
    const today = new Date().toISOString().slice(0, 10);
    const start = sessionStart(btn.dataset.workout);
    const hasSet = studentCache.logs.some((l) => l.workout_id === btn.dataset.workout
      && (start ? (l.created_at || "") >= start : (l.created_at || "").startsWith(today))
      && l.load_kg != null && l.reps_done != null);
    if (!hasSet) return toast("Registra pelo menos uma série com carga e repetições antes de marcar o treino como feito.");
    await saveStudentRecord("completion", {
      id: uid(), client_id: uid(), student_id: currentUser.id,
      workout_id: btn.dataset.workout, completed_at: new Date().toISOString()
    });
    localStorage.removeItem("session-" + btn.dataset.workout);
    setActiveWorkout(null);
    toast("Treino finalizado. Parabéns!");
    renderStudent();
  }));
  Queue.renderBanner();
}

async function renderAdmin() {
  let students;
  try {
    students = await Data.listStudents();
  } catch {
    /* Offline: restaura a área do personal sem inventar nem guardar
       dados de alunos no aparelho. A lista volta com a internet
       (bindNetwork revalida a sessão e redesenha ao reconectar). */
    $("#admin-students").innerHTML =
      `<p class="muted">Sem internet: você está na sua área do personal, mas a lista de alunos só aparece quando a conexão voltar.</p>`;
    $("#admin-selected-title").textContent = "Nenhum aluno selecionado";
    $("#admin-workouts").innerHTML =
      `<p class="muted">Conecte-se para ver e montar os treinos dos alunos.</p>`;
    if (!navigator.onLine) toast("Sem internet: área do personal restaurada neste aparelho.");
    return;
  }
  $("#admin-students").innerHTML = students.length
    ? students.map((s) => `<button type="button" class="btn student-btn ${s.id === selectedStudentId ? "active" : ""}" data-student="${s.id}">${esc(s.name)}<br><span class="muted small">${esc(s.email)}</span></button>`).join("")
    : `<p class="muted">Nenhum aluno cadastrado ainda. Peça para o aluno criar a conta no app.</p>`;
  $$("[data-student]").forEach((btn) => btn.addEventListener("click", () => {
    selectedStudentId = btn.dataset.student;
    renderAdmin();
  }));
  const selected = students.find((s) => s.id === selectedStudentId);
  $("#admin-selected-title").textContent = selected
    ? `Treinos de ${selected.name}` : "Nenhum aluno selecionado";
  const box = $("#admin-workouts");
  if (!selected) { box.innerHTML = `<p class="muted">Selecione um aluno para ver e montar os treinos dele.</p>`; return; }
  const data = await Data.loadStudentData(selected.id);
  box.innerHTML = data.workouts.map((w) => {
    const exercises = data.exercises.filter((e) => e.workout_id === w.id);
    return `<article class="workout-card">
      <div class="exercise-head"><strong>${esc(w.title)}</strong>
        <button class="btn btn-ghost btn-small delete-workout" data-id="${w.id}" type="button">Excluir treino</button></div>
      ${exercises.map((e) => `<div class="exercise">
        <div class="exercise-head"><span>${esc(e.name)} <span class="muted small">${esc(e.sets_reps)}${e.method ? " · " + esc(e.method) : ""}</span></span>
        <span class="row">
          <button class="btn btn-ghost btn-small edit-exercise" data-id="${e.id}" type="button">Editar</button>
          <button class="btn btn-ghost btn-small delete-exercise" data-id="${e.id}" type="button">Excluir</button>
        </span></div>
      </div>`).join("")}
      <form class="form exercise-form" data-workout="${w.id}">
        <label>Exercício <input name="name" required placeholder="Ex.: Supino reto com barra"></label>
        <div class="row">
          <label style="flex:1">Séries x reps <input name="sets_reps" required placeholder="Ex.: 3x10-12"></label>
          <label style="flex:1">Método <input name="method" placeholder="Ex.: drop-set na última"></label>
        </div>
        <button class="btn" type="submit">Adicionar exercício</button>
      </form>
    </article>`;
  }).join("") || `<p class="muted">Este aluno ainda não tem treino. Crie o primeiro acima.</p>`;

  $$(".exercise-form").forEach((form) => form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const fd = new FormData(form);
    const count = data.exercises.filter((e) => e.workout_id === form.dataset.workout).length;
    await Data.createExercise(form.dataset.workout, fd.get("name").trim(),
      fd.get("sets_reps").trim(), fd.get("method").trim(), count + 1);
    toast("Exercício adicionado.");
    renderAdmin();
  }));
  $$(".delete-workout").forEach((b) => b.addEventListener("click", async () => {
    if (confirm("Excluir este treino e os exercícios dele?")) { await Data.deleteWorkout(b.dataset.id); renderAdmin(); }
  }));
  $$(".delete-exercise").forEach((b) => b.addEventListener("click", async () => {
    if (confirm("Excluir este exercício?")) { await Data.deleteExercise(b.dataset.id); renderAdmin(); }
  }));
  $$(".edit-exercise").forEach((b) => b.addEventListener("click", async () => {
    const e = data.exercises.find((x) => x.id === b.dataset.id);
    const name = prompt("Nome do exercício:", e.name); if (!name) return;
    const sets = prompt("Séries x repetições:", e.sets_reps); if (!sets) return;
    const method = prompt("Método (pode deixar vazio):", e.method || "");
    await Data.updateExercise(e.id, { name, sets_reps: sets, method: method || null });
    toast("Exercício atualizado.");
    renderAdmin();
  }));
}

/* ===== 6. Autenticação, rotas e exclusão ===== */
async function refreshSession() {
  currentUser = await Data.loadCurrentUser();
  route();
}
function route() {
  const hash = location.hash || "#/inicio";
  if (hash.startsWith("#/privacidade")) return showView("privacy");
  if (hash.startsWith("#/excluir-conta")) return showView("delete");
  if (!currentUser) return showView("auth");
  if (hash.startsWith("#/meu-treino")) { showView("student"); renderStudent().catch(showError); }
  else if (currentUser.role === "admin") { showView("admin"); renderAdmin().catch(showError); }
  else { showView("student"); renderStudent().catch(showError); }
}
function showError(err) {
  console.error(err);
  toast(friendlyError(err));
}
function bindAuth() {
  const setTab = (login) => {
    $("#tab-login").classList.toggle("active", login);
    $("#tab-signup").classList.toggle("active", !login);
    $("#login-form").classList.toggle("hidden", !login);
    $("#signup-form").classList.toggle("hidden", login);
    $("#auth-error").textContent = "";
  };
  $("#tab-login").addEventListener("click", () => setTab(true));
  $("#tab-signup").addEventListener("click", () => setTab(false));
  $("#login-form").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    try {
      await Data.signIn(fd.get("email").trim().toLowerCase(), fd.get("password"));
      await refreshSession();
      await Queue.flush();
    } catch (err) { $("#auth-error").textContent = friendlyError(err); }
  });
  $("#signup-form").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    try {
      const msg = await Data.signUp(fd.get("name").trim(),
        fd.get("email").trim().toLowerCase(), fd.get("password"));
      if (msg) toast(msg);
      await refreshSession();
    } catch (err) { $("#auth-error").textContent = friendlyError(err); }
  });
  $("#demo-student").addEventListener("click", async () => {
    await Data.signIn("aluno@demo.local", "demo1234"); refreshSession();
  });
  $("#demo-admin").addEventListener("click", async () => {
    await Data.signIn("personal@demo.local", "demo1234"); refreshSession();
  });
  $("#share-app").addEventListener("click", async () => {
    const url = "https://marcelo1983davi-art.github.io/Treino/";
    const text = "Cria sua conta no meu app de treino e me avisa, que eu monto seu treino lá:";
    try {
      if (navigator.share) await navigator.share({ title: "Marcelo Treino", text, url });
      else { await navigator.clipboard.writeText(text + " " + url); toast("Link copiado. É só colar e enviar."); }
    } catch { /* pessoa cancelou o compartilhamento */ }
  });
  $("#import-fase24").addEventListener("click", () => importFase24().catch(showError));
  $("#import-fase24-student").addEventListener("click", () => {
    if (!selectedStudentId) return toast("Selecione um aluno primeiro.");
    importFase24(selectedStudentId).catch(showError);
  });
  $("#import-esposa-student").addEventListener("click", () => {
    if (!selectedStudentId) return toast("Selecione um aluno primeiro.");
    importTemplate(ESPOSA, selectedStudentId, "Treino emagrecer e definir").catch(showError);
  });
  $("#logout-btn").addEventListener("click", async () => {
    await Data.signOut(); location.hash = "#/inicio"; route();
  });
  $("#workout-form").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (!navigator.onLine) return toast("Sem internet: conecte-se para criar treinos.");
    if (!selectedStudentId) return toast("Selecione um aluno primeiro.");
    const fd = new FormData(ev.target);
    await Data.createWorkout(selectedStudentId, fd.get("title").trim(), fd.get("day_label").trim());
    ev.target.reset(); toast("Treino criado."); renderAdmin();
  });
  $("#delete-form").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    if (!currentUser) return $("#delete-error").textContent = "Entre na sua conta primeiro.";
    if (fd.get("confirm").trim() !== "EXCLUIR")
      return $("#delete-error").textContent = "Digite EXCLUIR para confirmar.";
    if (!confirm("Excluir sua conta e todos os seus dados? Não tem como desfazer.")) return;
    try {
      await Data.deleteMyAccount();
      currentUser = null;
      toast("Conta excluída.");
      location.hash = "#/inicio"; route();
    } catch (err) { $("#delete-error").textContent = friendlyError(err); }
  });
}

/* ===== 7. Versão, PWA e início ===== */
async function checkVersion() {
  $$("[data-app-version]").forEach((el) => el.textContent = APP_VERSION);
  try {
    const res = await fetch("version.json", { cache: "no-store" });
    if (!res.ok) return;
    const remote = await res.json();
    if (remote.version && remote.version !== APP_VERSION) {
      toast(`Nova versão ${remote.version} disponível. Atualizando...`);
      if ("serviceWorker" in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) await reg.update();
      }
      /* Tenta de novo se a recarga ainda pegou a versão antiga (antes
         desistia na sessão), mas no máximo uma vez por minuto. */
      const lastTry = Number(sessionStorage.getItem("update-try-at") || 0);
      if (Date.now() - lastTry > 60000) {
        sessionStorage.setItem("update-try-at", String(Date.now()));
        setTimeout(() => {
          const u = new URL(location.href);
          u.searchParams.set("v", remote.version.replaceAll(".", ""));
          location.replace(u.href);
        }, 2500);
      }
    }
  } catch { /* offline: segue com a versão guardada no aparelho */ }
}
function bindNetwork() {
  const update = () => {
    $("#net-status").textContent = navigator.onLine ? "online" : "sem internet";
    if (navigator.onLine && sb) {
      /* Voltou a internet: revalida a sessão de verdade (a restauração
         offline era só de tela) e redesenha a área certa. */
      refreshSession().catch(() => {});
      Queue.flush();
    }
  };
  addEventListener("online", update);
  addEventListener("offline", update);
  update();
}
/* ===== Instalação do PWA =====
   Android/Chrome: o navegador avisa com beforeinstallprompt e o
   botão abre a instalação de verdade. iPhone nao tem esse evento:
   a orientação é Compartilhar -> Adicionar à Tela de Início. */
let deferredInstallPrompt = null;
function isInstalledApp() {
  return matchMedia("(display-mode: standalone)").matches
    || navigator.standalone === true;
}
function isIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent)
    || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}
function renderInstallBox() {
  const box = $("#install-box");
  if (!box) return;
  if (isInstalledApp()) { box.classList.add("hidden"); return; }
  box.classList.remove("hidden");
  $("#install-btn").classList.toggle("hidden", !deferredInstallPrompt);
  $("#install-help").textContent = deferredInstallPrompt
    ? "Toque no botão acima e confirme em Instalar."
    : isIos()
      ? "No iPhone: toque em Compartilhar (quadrado com seta) e depois em Adicionar à Tela de Início."
      : "No Android: abra o menu ⋮ do Chrome e toque em Instalar aplicativo ou Adicionar à tela inicial.";
}
function bindInstall() {
  addEventListener("beforeinstallprompt", (ev) => {
    ev.preventDefault();
    deferredInstallPrompt = ev;
    renderInstallBox();
  });
  addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    renderInstallBox();
    toast("Aplicativo instalado. Procure o ícone na tela inicial.");
  });
  $("#install-btn")?.addEventListener("click", async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice.catch(() => null);
    if (choice?.outcome === "accepted") deferredInstallPrompt = null;
    renderInstallBox();
  });
  renderInstallBox();
}
async function init() {
  bindInstall();
  bindAuth();
  bindNetwork();
  addEventListener("hashchange", route);
  if (SUPABASE_READY) {
    // A biblioteca do Supabase carrega com defer; espera ela ficar pronta.
    for (let i = 0; i < 50 && !window.supabase; i++)
      await new Promise((r) => setTimeout(r, 100));
    if (!window.supabase) {
      $("#mode-banner").textContent = "Não foi possível carregar a conexão com o servidor. Confira a internet e recarregue.";
      $("#mode-banner").classList.remove("hidden");
    } else {
      sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
      sb.auth.onAuthStateChange(() => refreshSession().catch(showError));
    }
  } else {
    await demoSeed();
    $("#demo-box").classList.remove("hidden");
    const banner = $("#mode-banner");
    banner.textContent = "Modo demonstração local: os dados ficam só neste aparelho. Na publicação, o app passa a usar contas reais na nuvem.";
    banner.classList.remove("hidden");
  }
  if ("serviceWorker" in navigator)
    navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(() => {});
  await checkVersion();
  await refreshSession();
  await Queue.flush();
}
document.addEventListener("DOMContentLoaded", () => init().catch(showError));
