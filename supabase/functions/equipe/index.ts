// Acessos da equipe (Recepção, Profissionais, outras administrações).
// Só a administração do salão pode usar.
// action "salvar":  cria o acesso (e-mail + senha) ou altera nome/função/senha
// action "remover": tira a pessoa do salão
import { admin, caller, cors, json, membership } from "../_shared/util.ts";

const ROLES = ["admin", "recepcao", "profissional"];
const PHOTO = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Use POST" }, 405);
  try {
    const user = await caller(req);
    if (!user) return json({ error: "Faça login de novo." }, 401);
    const m = await membership(user.id);
    if (!m || m.role !== "admin") return json({ error: "Só a administração do salão pode mudar os acessos." }, 403);
    const db = admin();
    const b = await req.json().catch(() => ({}));
    const salon = m.salon_id;
    const admins = async () => (await db.from("salon_members").select("user_id").eq("salon_id", salon).eq("role", "admin")).data || [];

    if (b.action === "salvar") {
      const email = String(b.email || "").trim().toLowerCase();
      const name = String(b.name || "").trim().slice(0, 80);
      const role = ROLES.includes(b.role) ? b.role : "recepcao";
      const proId = role === "profissional" ? String(b.proId || "").slice(0, 40) : "";
      const photo = typeof b.photo === "string" && (b.photo === "" || PHOTO.test(b.photo)) && b.photo.length < 400_000 ? b.photo : "";
      const password = b.password ? String(b.password) : "";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "E-mail inválido." }, 400);
      if (password && password.length < 6) return json({ error: "A senha precisa ter pelo menos 6 caracteres." }, 400);

      if (b.id) {
        // alterar alguém que já é do salão
        const { data: target } = await db.from("salon_members").select("*").eq("salon_id", salon).eq("user_id", b.id).maybeSingle();
        if (!target) return json({ error: "Usuário não encontrado neste salão." }, 404);
        if (target.role === "admin" && role !== "admin" && (await admins()).length === 1) return json({ error: "É preciso ter pelo menos um usuário administrador." }, 400);
        const upd: Record<string, unknown> = {};
        if (password) upd.password = password;
        if (email !== target.email) upd.email = email, upd.email_confirm = true;
        if (Object.keys(upd).length) {
          const { error } = await db.auth.admin.updateUserById(b.id, upd);
          if (error) return json({ error: /already/i.test(error.message) ? "Já existe um usuário com esse e-mail." : error.message }, 400);
        }
        await db.from("salon_members").update({ name, email, role, pro_id: proId, photo }).eq("salon_id", salon).eq("user_id", b.id);
        return json({ ok: true, id: b.id });
      }

      // novo acesso
      if (!password) return json({ error: "Defina uma senha." }, 400);
      const { data: created, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name } });
      if (error || !created.user) {
        return json({ error: /already|registered|exists/i.test(error?.message || "") ? "Já existe uma conta com esse e-mail. Use outro e-mail." : error?.message || "Não foi possível criar o acesso." }, 400);
      }
      const { error: e2 } = await db.from("salon_members").insert({ salon_id: salon, user_id: created.user.id, role, pro_id: proId, name, email, photo });
      if (e2) { await db.auth.admin.deleteUser(created.user.id); throw e2; }
      return json({ ok: true, id: created.user.id });
    }

    if (b.action === "remover") {
      const { data: target } = await db.from("salon_members").select("*").eq("salon_id", salon).eq("user_id", b.id).maybeSingle();
      if (!target) return json({ error: "Usuário não encontrado neste salão." }, 404);
      if (b.id === user.id) return json({ error: "Você não pode remover o seu próprio acesso." }, 400);
      if (target.role === "admin" && (await admins()).length === 1) return json({ error: "É preciso ter pelo menos um usuário administrador." }, 400);
      await db.from("salon_members").delete().eq("salon_id", salon).eq("user_id", b.id);
      // apaga a conta se ela não for de mais nenhum salão
      const { count } = await db.from("salon_members").select("user_id", { count: "exact", head: true }).eq("user_id", b.id);
      const { count: owns } = await db.from("salons").select("id", { count: "exact", head: true }).eq("owner_id", b.id);
      if (!count && !owns) await db.auth.admin.deleteUser(b.id);
      return json({ ok: true });
    }

    return json({ error: "Ação desconhecida." }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
