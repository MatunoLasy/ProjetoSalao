// Assinatura do LUMA no Mercado Pago.
// action "criar":    cria a assinatura e devolve o link de pagamento do Mercado Pago
// action "verificar": consulta o Mercado Pago e atualiza a situação no banco
// action "cancelar":  cancela as próximas cobranças (plano anual: sem reembolso)
import { admin, caller, cors, json, membership, mp, PLANS, syncPreapproval } from "../_shared/util.ts";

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
