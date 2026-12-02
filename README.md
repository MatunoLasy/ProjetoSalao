# 🌿 Folha Verde · Sistema para salões de beleza

## Páginas
- **`index.html`**: site de apresentação, com animações na rolagem, recursos, funcionalidades, como funciona, **plano (R$ 110/mês)** e dúvidas.
- **`app.html`**: o sistema, com tela de login (e-mail e senha) e todos os módulos.

Abra o `index.html` no navegador. Não precisa instalar nada.

## Cobrança do plano
O botão **"Assinar e começar"** leva ao primeiro acesso do sistema (`app.html`).
Para cobrar de verdade, crie um link de pagamento recorrente (Mercado Pago, Stripe, PagSeguro, etc.) e coloque no início de `js/landing.js`:

```js
const CHECKOUT_URL = "https://seu-link-de-pagamento";
```

## Funcionalidades do sistema

**Atendimento**
- **Agenda**: grade do dia com uma coluna por profissional, agendamentos recorrentes, bloqueio de horários, situações (agendado, confirmado, concluído, faltou) e uso de sessão de pacote.
- **Lista de espera**: com botão para agendar e para avisar pelo WhatsApp.
- **Comandas (PDV)**: serviços, produtos e pacotes; serviço dividido; descontos; pontos; vários pagamentos, troco, fiado e crédito; recibo.
- **Caixa**: abertura, sangria, suprimento e fechamento com conferência.
- **Clientes (CRM)**: ficha, histórico, anamnese, débitos, créditos, pontos, aniversariantes e clientes afastadas.
- **Lembretes & WhatsApp**: confirmação, aniversário e retorno, com mensagens editáveis.

**Gestão**
- **Financeiro**: contas a pagar e a receber, recorrência, pagamento parcial e fluxo de caixa.
- **Comissões**: por profissional, serviço e produto; divisão; taxa de cartão; pagamento.
- **Estoque fracionado**, **Pacotes** e **Relatórios** (faturamento, profissionais, serviços, pagamentos, DRE).

**Cadastros**
- Profissionais, serviços, **usuários com permissões** (Administração, Recepção, Profissional) e configurações.

## Estrutura
- `index.html`, `landing.css`, `js/landing.js`: site de apresentação
- `app.html`, `styles.css`, `auth.css`, `auth.js`: sistema e login
- `plants.css`, `js/plants.js`: cena de plantas animadas (site e login)
- `js/core.js`, `js/agenda.js`, `js/comandas.js`, `js/clientes.js`, `js/gestao.js`, `js/cadastros.js`: módulos do sistema

## Importante
Os dados do sistema ficam salvos **no navegador do aparelho** onde ele é usado. Faça backup em *Configurações → Baixar backup*.
Cobrança automática, agendamento online pela cliente, envio automático de WhatsApp e dados compartilhados entre aparelhos **precisam de um servidor**.
