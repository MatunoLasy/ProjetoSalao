// Recebe os avisos do Mercado Pago (assinatura criada, alterada, cobrança feita)
// e atualiza a situação da assinatura do salão.
// Configure no Mercado Pago: Suas integrações → Webhooks → URL desta função,
// eventos "Planos e assinaturas". Copie a "assinatura secreta" para MP_WEBHOOK_SECRET.
import { cors, json, mp, syncPreapproval } from "../_shared/util.ts";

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
