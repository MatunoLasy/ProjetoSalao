# Ligar o LUMA ao Supabase e ao Mercado Pago

Faça uma vez só, nesta ordem. Leva uns 20 minutos.

> **Nunca cole em lugar nenhum do site** (nem me envie no chat) a chave **service_role / secret** do Supabase nem o **Access Token** do Mercado Pago. Eles ficam guardados só dentro do Supabase, nos *Secrets* (passo 4).

---

## 1. Criar as tabelas (Supabase)

1. Abra o seu projeto no Supabase → **SQL Editor** → **New query**.
2. Copie todo o conteúdo do arquivo `supabase/migrations/20261215000000_luma.sql` e cole.
3. Clique em **Run**. Deve aparecer *Success*.

Isso cria o salão, a equipe e a assinatura, com regras para cada pessoa ver só o próprio salão.

## 2. Endereços do site (Supabase)

**Authentication → URL Configuration**

- **Site URL:** `https://matunolasy.github.io/ProjetoSalao/app.html`
- **Redirect URLs:** adicione `https://matunolasy.github.io/ProjetoSalao/app.html`

O GitHub Pages precisa estar ativo, porque o Mercado Pago só devolve a cliente para um endereço `https://`.

**Authentication → Sign In / Providers → Email**

- *Confirm email* ligado (recomendado): a pessoa confirma o e-mail antes do primeiro acesso, e o LUMA já trata isso.

## 3. Publicar as funções do servidor

São três funções, na pasta `supabase/functions`:

| Função | Para que serve |
|---|---|
| `assinatura` | cria a assinatura no Mercado Pago, confere o pagamento e cancela |
| `mp-webhook` | recebe os avisos do Mercado Pago (pagou, cancelou…) |
| `equipe` | cria e remove os acessos da recepção e das profissionais |

O jeito mais simples é pelo terminal do seu computador, dentro da pasta do projeto:

```bash
npx supabase login
```

```bash
npx supabase link --project-ref SEU_PROJECT_REF
```

```bash
npx supabase functions deploy assinatura equipe
```

```bash
npx supabase functions deploy mp-webhook --no-verify-jwt
```

O *project ref* é o código no endereço do projeto: `https://SEU_PROJECT_REF.supabase.co`.

**Sem terminal (pelo painel do Supabase):** para cada função, vá em **Edge Functions → Deploy a new function → Via Editor**, dê o nome exato (`assinatura`, `equipe` ou `mp-webhook`), apague o código de exemplo, cole todo o conteúdo do arquivo correspondente da pasta `supabase/painel/` e clique em **Deploy function**. Depois, só na `mp-webhook`: abra a função → **Details** (ou Settings) → desligue **Verify JWT** (às vezes chamado "Enforce JWT verification") → salve.

## 4. Guardar os segredos (Supabase)

**Edge Functions → Secrets → Add new secret**

| Nome | Valor |
|---|---|
| `MP_ACCESS_TOKEN` | Mercado Pago → **Suas integrações** → sua aplicação → **Credenciais de produção** → *Access Token* (começa com `APP_USR-`) |
| `SITE_URL` | `https://matunolasy.github.io/ProjetoSalao` |
| `MP_WEBHOOK_SECRET` | a "assinatura secreta" do passo 5 |

`SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` o Supabase já coloca sozinho.

## 5. Avisos do Mercado Pago (webhook)

Mercado Pago → **Suas integrações** → sua aplicação → **Webhooks** → **Configurar notificações** (modo produção):

- **URL:** `https://SEU_PROJECT_REF.supabase.co/functions/v1/mp-webhook`
- **Eventos:** marque **Planos e assinaturas** (assinaturas e pagamentos recorrentes).
- Salve e clique para **revelar a assinatura secreta**. Copie para o secret `MP_WEBHOOK_SECRET` (passo 4).

Mesmo se o aviso atrasar, o LUMA confere o pagamento direto no Mercado Pago quando a pessoa volta do pagamento ou toca em **"Já paguei · verificar"**.

## 6. Ligar o site ao Supabase

Supabase → **Project Settings → API** (ou **API Keys**). Copie:

- **Project URL**
- a chave **anon public** (ou **publishable**, que começa com `sb_publishable_`)

Essas duas são públicas e podem ir no site. Coloque em `js/config.js`:

```js
window.LUMA_CONFIG = {
  supabaseUrl: "https://SEU_PROJECT_REF.supabase.co",
  supabaseKey: "sua chave anon/publishable",
  exigirAssinatura: true,
};
```

Ou me envie as duas no chat que eu coloco para você.

---

## Como fica depois de ligado

- **Assinar** (`assinar.html`): cria a conta de verdade e leva ao Mercado Pago para cadastrar o cartão. O LUMA não vê o cartão.
- **Entrar** (`app.html`): login de verdade. Se a assinatura não estiver ativa, aparece a tela para pagar ou verificar.
- **Dados na nuvem:** o mesmo salão no computador, no celular e no tablet. As mudanças aparecem nos outros aparelhos na hora. Sem internet, o sistema continua funcionando e envia quando a conexão voltar. No topo aparece "☁️ Salvo na nuvem".
- **Primeiro acesso com dados antigos:** se o aparelho já tiver dados do LUMA, o sistema pergunta se quer levar esses dados para a nuvem.
- **Equipe:** em *Usuários e permissões*, a administração cria o e-mail e a senha de cada pessoa.
- **Esqueci a senha:** chega um link por e-mail para criar uma senha nova.
- **Cancelar:** em *Configurações → Sua assinatura*. As cobranças param e o acesso continua até o fim do período pago. No plano anual, não há reembolso.
- **Demonstração** (`app.html?demo`) continua sem conta e sem nuvem.
- O token da API do WhatsApp continua só no aparelho; ele não vai para a nuvem.

## Testar sem cobrar de verdade

1. No Mercado Pago, em **Suas integrações → Contas de teste**, crie um **vendedor** e um **comprador** de teste.
2. Use o *Access Token* de **teste** do vendedor no secret `MP_ACCESS_TOKEN`.
3. Assine pelo site usando o **e-mail do comprador de teste** no campo "E-mail da sua conta do Mercado Pago" e os cartões de teste do Mercado Pago.
4. Quando tudo estiver certo, troque o secret pelo *Access Token* de **produção**.

Enquanto testa, dá para deixar `exigirAssinatura: false` em `js/config.js` para entrar sem pagar.
