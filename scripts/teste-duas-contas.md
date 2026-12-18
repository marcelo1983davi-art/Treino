# Teste de separação de dados com duas contas (Etapa 2)

Só dá para declarar "os dados de cada usuário ficam separados" depois
deste teste, com o banco real ligado. Faça nesta ordem e anote o resultado:

1. Crie a conta do personal no app e promova a admin no painel do
   Supabase (comando no fim de `supabase/schema.sql`).
2. Crie duas contas de aluno de teste: `aluno-a@teste.com` e
   `aluno-b@teste.com` (senhas só suas, nunca aqui no repositório).
3. Como personal, monte um treino diferente para cada aluno.
4. Entre como aluno A: confira que aparece só o treino do A.
   Registre uma carga e marque o treino como feito.
5. Saia e entre como aluno B: confira que aparece só o treino do B,
   sem o histórico do A. Registre uma carga diferente.
6. Volte ao aluno A: o histórico dele continua lá, sem nada do B.
7. Teste offline: ligue o modo avião, registre uma carga, desligue o
   modo avião e confira que o registro sincronizou uma única vez.
8. Teste de exclusão: exclua a conta do aluno B pela tela
   "Excluir conta" e confira, como personal, que ele sumiu da lista.
9. Só então apague as contas de teste restantes.

Se qualquer passo mostrar dado de outra pessoa, pare: não publique
para alunos reais até corrigir a política de acesso e repetir o teste.
