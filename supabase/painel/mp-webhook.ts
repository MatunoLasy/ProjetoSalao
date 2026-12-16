// Versão de arquivo único para colar no painel do Supabase (Edge Functions → Deploy a new function → Via Editor).
// Gerada a partir de supabase/functions/mp-webhook/index.ts — edite lá, não aqui.
// Recebe os avisos do Mercado Pago (assinatura criada, alterada, cobrança feita)
// e atualiza a situação da assinatura do salão.
// Configure no Mercado Pago: Suas integrações → Webhooks → URL desta função,
// eventos "Planos e assinaturas". Copie a "assinatura secreta" para MP_WEBHOOK_SECRET.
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

async function hmacHex(secret: string, text: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = new URL(req.url);
  const body = await req.json().catch(() => ({} as Record<string, any>));
  const type = String(body.type || body.topic || url.searchParams.get("type") || url.searchParams.get("topic") || "");
  const id = String(body?.data?.id || url.searchParams.get("data.id") || url.searchParams.get("id") || "");

  // Confere se o aviso veio mesmo do Mercado Pago
  const secret = Deno.env.get("MP_WEBHOOK_SECRET");
  if (secret) {
    const parts = Object.fromEntries((req.headers.get("x-signature") || "").split(",").map((p) => p.trim().split("=", 2) as [string, string]));
    const reqId = req.headers.get("x-request-id") || "";
    const dataId = (url.searchParams.get("data.id") || id).toLowerCase();
    let manifest = "";
    if (dataId) manifest += `id:${dataId};`;
    if (reqId) manifest += `request-id:${reqId};`;
    if (parts.ts) manifest += `ts:${parts.ts};`;
    const expected = await hmacHex(secret, manifest);
    if (!parts.v1 || !safeEqual(expected, parts.v1)) return json({ error: "assinatura inválida" }, 401);
  }

  try {
    if (!id) return json({ ok: true, ignored: "sem id" });
    if (type.includes("subscription_preapproval") && !type.includes("plan")) {
      await syncPreapproval(await mp(`/preapproval/${id}`));
    } else if (type.includes("subscription_authorized_payment")) {
      const pay = await mp(`/authorized_payments/${id}`);
      if (pay?.preapproval_id) await syncPreapproval(await mp(`/preapproval/${pay.preapproval_id}`));
    }
    return json({ ok: true });
  } catch (e) {
    // Aviso de algo que não existe no Mercado Pago (ex.: "Simular notificação", que usa um id
    // inventado). Não adianta tentar de novo: responde OK para o Mercado Pago parar.
    if ((e as { status?: number })?.status === 404) {
      console.log("aviso ignorado: id não encontrado no Mercado Pago", type, id);
      return json({ ok: true, ignored: "não encontrado no Mercado Pago" });
    }
    console.error(e);
    // 500 faz o Mercado Pago tentar de novo mais tarde
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
