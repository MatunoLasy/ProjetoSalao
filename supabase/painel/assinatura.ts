// Versão de arquivo único para colar no painel do Supabase (Edge Functions → Deploy a new function → Via Editor).
// Gerada a partir de supabase/functions/assinatura/index.ts — edite lá, não aqui.
// Assinatura do LUMA no Mercado Pago.
// action "criar":    cria a assinatura e devolve o link de pagamento do Mercado Pago
// action "verificar": consulta o Mercado Pago e atualiza a situação no banco
// action "cancelar":  cancela as próximas cobranças (plano anual: sem reembolso)
// ---- funções auxiliares (cópia de _shared/util.ts) ----
// Funções usadas pelas funções do servidor do LUMA.
import { createClient, type SupabaseClient, type User } from "npm:@supabase/supabase-js@2.45.4";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

// Cliente com poderes de servidor (ignora as regras de acesso). Nunca vai para o navegador.
function admin(): SupabaseClient {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
}

// Quem está chamando a função (pelo login do app).
async function caller(req: Request): Promise<User | null> {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const { data, error } = await admin().auth.getUser(token);
  return error ? null : data.user;
}

// Salão e função da pessoa logada.
async function membership(userId: string) {
  const { data } = await admin().from("salon_members").select("salon_id, role").eq("user_id", userId).order("created_at").limit(1).maybeSingle();
  return data as { salon_id: string; role: string } | null;
}

const PLANS = {
  mensal: { reason: "LUMA · Plano mensal", amount: 199.99, frequency: 1 },
  anual: { reason: "LUMA · Plano anual (sem reembolso em caso de desistência)", amount: 1920, frequency: 12 },
} as const;

const MP_API = "https://api.mercadopago.com";
async function mp(path: string, init: RequestInit = {}) {
  const token = Deno.env.get("MP_ACCESS_TOKEN");
  if (!token) throw new Error("MP_ACCESS_TOKEN não configurado no Supabase (Edge Functions → Secrets).");
  const res = await fetch(MP_API + path, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers || {}) },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(`Mercado Pago ${res.status}: ${body?.message || JSON.stringify(body).slice(0, 300)}`) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return body;
}

// Atualiza a assinatura no banco a partir do que o Mercado Pago informa.
async function syncPreapproval(pre: Record<string, any>) {
  const db = admin();
  const salonId = pre.external_reference;
  if (!salonId) return null;
  const plan = (pre.auto_recurring?.frequency ?? 1) >= 12 ? "anual" : "mensal";
  const next = pre.next_payment_date || null;
  const { data: old } = await db.from("subscriptions").select("paid_until").eq("salon_id", salonId).maybeSingle();
  // até quando o salão tem acesso: enquanto autorizada, até a próxima cobrança
  let paidUntil = old?.paid_until || null;
  if (pre.status === "authorized" && next && (!paidUntil || next > paidUntil)) paidUntil = next;
  const row = {
    salon_id: salonId,
    plan,
    status: pre.status,
    mp_preapproval_id: pre.id,
    payer_email: pre.payer_email || null,
    next_payment_date: next,
    paid_until: paidUntil,
    updated_at: new Date().toISOString(),
  };
  const { error } = await db.from("subscriptions").upsert(row);
  if (error) throw error;
  return row;
}
// ---- fim das auxiliares ----

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Use POST" }, 405);
  try {
    const user = await caller(req);
    if (!user) return json({ error: "Faça login de novo." }, 401);
    const m = await membership(user.id);
    if (!m) return json({ error: "Salão não encontrado para este usuário." }, 404);
    const body = await req.json().catch(() => ({}));
    const db = admin();
    const { data: sub } = await db.from("subscriptions").select("*").eq("salon_id", m.salon_id).maybeSingle();

    if (body.action === "criar") {
      if (m.role !== "admin") return json({ error: "Só a administração do salão pode assinar." }, 403);
      const plan = body.plan === "anual" ? "anual" : "mensal";
      const p = PLANS[plan];
      const site = (Deno.env.get("SITE_URL") || "").replace(/\/+$/, "");
      if (!/^https:\/\//.test(site)) return json({ error: "SITE_URL não configurado no Supabase (endereço https do site)." }, 500);
      // e-mail da conta do Mercado Pago de quem vai pagar (pode ser diferente do login)
      const payer = String(body.payer_email || user.email || "").trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payer)) return json({ error: "E-mail de pagamento inválido." }, 400);
      // se já existe uma assinatura pendente, cancela antes de criar outra
      if (sub?.mp_preapproval_id && sub.status === "pending") {
        await mp(`/preapproval/${sub.mp_preapproval_id}`, { method: "PUT", body: JSON.stringify({ status: "cancelled" }) }).catch(() => {});
      }
      const pre = await mp("/preapproval", {
        method: "POST",
        body: JSON.stringify({
          reason: p.reason,
          external_reference: m.salon_id,
          payer_email: payer,
          auto_recurring: { frequency: p.frequency, frequency_type: "months", transaction_amount: p.amount, currency_id: "BRL" },
          back_url: `${site}/app.html?assinatura=retorno`,
          status: "pending",
        }),
      });
      await syncPreapproval(pre);
      return json({ init_point: pre.init_point, status: pre.status });
    }

    if (body.action === "verificar") {
      if (!sub?.mp_preapproval_id) return json({ status: sub?.status || "none", subscription: sub || null });
      const pre = await mp(`/preapproval/${sub.mp_preapproval_id}`);
      const row = await syncPreapproval(pre);
      return json({ status: pre.status, subscription: row });
    }

    if (body.action === "cancelar") {
      if (m.role !== "admin") return json({ error: "Só a administração do salão pode cancelar." }, 403);
      if (!sub?.mp_preapproval_id) return json({ error: "Nenhuma assinatura encontrada." }, 404);
      const pre = await mp(`/preapproval/${sub.mp_preapproval_id}`, { method: "PUT", body: JSON.stringify({ status: "cancelled" }) });
      const row = await syncPreapproval(pre);
      return json({ status: pre.status, subscription: row });
    }

    return json({ error: "Ação desconhecida." }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
