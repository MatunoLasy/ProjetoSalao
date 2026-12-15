/* =========================================================
   Configuração do LUMA na nuvem (Supabase)
   ---------------------------------------------------------
   Supabase → Project Settings → API:
   - supabaseUrl: "Project URL" (https://xxxx.supabase.co)
   - supabaseKey: chave "anon public" ou "publishable" (sb_publishable_…)
   Essas duas podem ficar aqui: elas são públicas e as regras de acesso
   do banco protegem os dados.
   NUNCA coloque aqui a "service_role"/"secret" nem o token do Mercado Pago.

   Com os dois campos vazios, o LUMA funciona como antes: dados só neste aparelho.
   ========================================================= */
window.LUMA_CONFIG = {
  supabaseUrl: "",
  supabaseKey: "",

  // true = o sistema só abre com a assinatura em dia (Mercado Pago).
  // false = deixa entrar sem assinatura (útil enquanto você testa).
  exigirAssinatura: true,
};
