# 🌿 LUMA · Sistema para salões de beleza

## Páginas
- **`index.html`**: site de apresentação, com animações na rolagem, recursos, funcionalidades, como funciona, **planos: mensal R$ 199,99 e anual R$ 1.920 (20% de desconto, sem reembolso em caso de desistência)** e dúvidas.
- **`assinar.html`**: página de assinatura (planos, dados e pagamento; modo de teste).
- **`app.html`**: o sistema, com tela de login (e-mail e senha) e todos os módulos.
- **`app.html?demo`**: **demonstração sem cadastro**, com um salão de exemplo cheio de dados fictícios. Fica guardada separada dos dados reais (outra chave no navegador, sem backup) e tem o botão *Recomeçar*.

Abra o `index.html` no navegador. Não precisa instalar nada.

## Cobrança dos planos
- **Mensal:** R$ 199,99/mês.
- **Anual:** R$ 1.920/ano (equivale a R$ 160/mês, 20% de desconto). **Sem reembolso** em caso de desistência no meio do período. O aviso aparece no cartão do plano, nas Dúvidas e numa confirmação ao clicar em assinar.

Os botões de assinatura levam à **página de assinatura** (`assinar.html?plano=mensal` ou `?plano=anual`), com conta, dados do salão, endereço de cobrança (CEP preenche o endereço) e pagamento (cartão de crédito/débito, Pix ou boleto).
- **Modo de teste (atual):** só e-mail e senha são obrigatórios; a conta é criada e a pessoa entra direto no sistema. Nada é cobrado e **os dados do cartão não são salvos nem enviados**.
- No plano anual, a pessoa precisa marcar "Li e concordo" com o aviso de não reembolso.
- A assinatura aparece em *Configurações → Sua assinatura*.
- Em produção, os campos de cartão devem ser trocados pelo formulário seguro da empresa de pagamento (o LUMA não deve guardar dados de cartão). Para cobrar de verdade, crie os links de pagamento recorrente (Mercado Pago, Stripe, PagSeguro, etc.) e coloque no início de `js/landing.js`:

```js
const CHECKOUT_MENSAL = "https://link-do-plano-mensal";
const CHECKOUT_ANUAL = "https://link-do-plano-anual";
```

## Nuvem (Supabase) e cobrança (Mercado Pago)
Passo a passo completo em **[GUIA-SUPABASE-MERCADOPAGO.md](GUIA-SUPABASE-MERCADOPAGO.md)**.
- `js/config.js`: endereço e chave pública do Supabase. Vazio = o LUMA funciona só no aparelho, como antes.
- `supabase/migrations/`: tabelas e regras de acesso (rodar no SQL Editor).
- `supabase/functions/`: `assinatura` (Mercado Pago), `mp-webhook` (avisos do Mercado Pago) e `equipe` (acessos da equipe).
- `js/cloud.js`: guarda os dados na nuvem, junta alterações feitas em aparelhos diferentes e atualiza em tempo real.
- `js/vendor/supabase.js`: biblioteca oficial do Supabase (supabase-js 2.45.4, licença MIT).

## Site de apresentação: o que configurar
No início de `js/landing.js`:
- `WHATSAPP_NUMERO`: número do botão flutuante de WhatsApp (DDD + número, só dígitos). Vazio = botão escondido.
- `DEPOIMENTOS`: depoimentos de clientes **reais**, com autorização. Enquanto a lista estiver vazia, o site mostra um convite no lugar.
- O trailer fica em `assets/trailer.mp4` (com a capa `assets/trailer-capa.jpg`). Ele toca sem som, só quando aparece na tela.

## App instalável (PWA)
- `manifest.webmanifest`, `sw.js`, `js/pwa.js` e os ícones em `icons/`.
- Publicado em **https** (por exemplo, GitHub Pages), dá para instalar o LUMA no celular e no computador. Ele abre em janela própria e funciona **sem internet** depois da primeira visita.
- Ao publicar arquivos novos, troque `VERSION` no início do `sw.js` para os aparelhos baixarem a versão nova.
- Abrindo o arquivo direto do computador (`file://`), o navegador não permite instalar.

## Funcionalidades do sistema

**Hoje e aparência**
- **Hoje**: resumo do dia com próximas clientes, comandas abertas, caixa, avisos (estoque baixo, contas vencendo, fiados vencidos, lista de espera, atendimentos sem comanda), meta do mês e aniversários. Em *Configurações* escolhe-se se o sistema abre na Agenda ou no Hoje.
- **Venda rápida no balcão** (tecla **V**): vende produtos sem abrir comanda; baixa o estoque, lança no financeiro e no caixa, e conta pontos de Kash Back se houver cliente.
- **Modo escuro**: botão de lua no topo ou *Configurações → Aparência e app*; vale para o aparelho.


**Atendimento**
- **Agenda**: grade do dia com uma coluna por profissional, agendamentos recorrentes, bloqueio de horários, situações (agendado, confirmado, concluído, faltou) e uso de sessão de pacote.
- **Lista de espera**: com botão para agendar e para avisar pelo WhatsApp.
- **Comandas (PDV)**: serviços, produtos e pacotes; serviço dividido; descontos; pontos; vários pagamentos, troco, fiado e crédito; recibo.
- **Caixa**: abertura, sangria, suprimento e fechamento com conferência.
- **Clientes (CRM)**: ficha, histórico, anamnese, débitos, créditos, pontos, aniversariantes e clientes afastadas.
  - **Apelido** com a opção de mostrar o nome ou o apelido em todo o sistema; **aniversário** com edição rápida; **CEP** que preenche o endereço.
  - Ao agendar (e na comanda, lista de espera e Kash Back) a cliente é **escolhida numa lista com busca** (nome, apelido ou telefone), com atalho para o relatório.
  - **Relatório completo**: resumo, pagamentos, serviços, produtos, atendimentos, comandas, pacotes e saldo, com filtro de período e impressão.
- **Lembretes & WhatsApp**: confirmação, aniversário e retorno, com mensagens editáveis.

**Kash Back** (programa de pontos)
- Aba própria com **clientes cadastradas** no programa, **serviços para troca** (só serviços do cadastro, como corte e esmaltação; adicionar, editar e excluir), **histórico** e **regras**.
- Tudo o que a cliente cadastrada paga vira pontos (padrão: R$ 1 = 1 ponto). Fiado vira pontos quando é pago, e crédito antecipado, na compra.
- Na comanda e na ficha da cliente aparecem o saldo e os botões **Trocar pontos** e **Extrato**. Trocando dentro de uma comanda aberta, o serviço entra nela como cortesia (R$ 0).

**Gestão**
- **Financeiro**: contas a pagar e a receber, recorrência, pagamento parcial e fluxo de caixa.
- **Comissões**: por profissional, serviço e produto; divisão; taxa de cartão; pagamento.
- **Estoque fracionado**, **Pacotes** e **Relatórios** (faturamento, profissionais, serviços, pagamentos, DRE).

**Cadastros**
- Profissionais, serviços, **usuários com permissões** (Administração, Recepção, Profissional) e configurações.

**Pesquisa**
- **Busca geral** no topo (ou **Ctrl+K**): clientes (nome ou telefone), agendamentos, comandas (nº, cliente ou item), serviços, produtos, profissionais e pacotes, além de ações rápidas.
- **Filtro instantâneo** nas listas: clientes, serviços, profissionais, estoque, comandas, pacotes, lista de espera, lembretes, financeiro, comissões e histórico da cliente. A tecla **/** vai direto para a busca da tela.
- **Listas de escolha com pesquisa**: serviço, produto, profissional e outras listas longas viram caixas onde dá para digitar.
- Na **comanda**, o campo "Buscar procedimento, produto ou pacote" adiciona o item com Enter.

**Facilidades**
- **Arrastar na agenda**: arraste o atendimento para outro horário ou profissional e puxe a borda de baixo para mudar a duração (no celular, segure um instante antes de arrastar).
- **Etiquetas** nos agendamentos: 1ª vez, VIP (escreva VIP nas etiquetas da cliente), 🎂 aniversário, Débito e Pacote.
- **Confirmar todos** os horários do dia com um clique (agenda e lembretes).
- **Encaixe inteligente**: escolha o serviço e veja os próximos horários livres de todas as profissionais.
- **Metas** do salão e de cada profissional, editáveis a qualquer momento, com uma planta que cresce e floresce ao bater a meta.
- **Comemorações** quando uma meta é batida ou entra uma comanda grande.
- **Desfazer** em qualquer alteração (botão no aviso ou Ctrl+Z).
- **Tour** de boas-vindas e lista de **primeiros passos**.
- **Ajuda (?)** em cada tela e **atalhos de teclado**: N novo agendamento, C comanda, E encaixe, B bloquear, T hoje, ← → trocar o dia, / buscar na tela, Ctrl+K busca geral.

**Fotos**
- Clientes, profissionais, usuários, produtos, serviços e pacotes podem ter foto: **tirar agora** (câmera) ou **escolher da galeria**. As fotos são reduzidas automaticamente para ocupar pouco espaço.

**Comanda (edição completa)**
- Abre pela agenda, pela lista de comandas ou pela **ficha da cliente** (botão "Nova comanda" e lista de comandas).
- Procedimento, produto, profissional, assistente, quantidade, valor e desconto são editados **direto na linha**.
- Comanda fechada pode ser **editada**: tudo (financeiro, estoque, comissões, pontos) é desfeito e refeito ao fechar de novo.

**WhatsApp**
- **WhatsApp do aparelho**: abre o WhatsApp com a mensagem pronta.
- **API oficial do WhatsApp (Meta Cloud API)**: em *Lembretes & WhatsApp → Conectar WhatsApp*, informe o ID do número, o token e os nomes dos modelos aprovados. As mensagens saem direto, e os lembretes de amanhã podem ser enviados sozinhos (1× por dia, quando o sistema é aberto). O token fica só no aparelho e não vai no backup.

## Estrutura
- `index.html`, `landing.css`, `js/landing.js`: site de apresentação
- `app.html`, `styles.css`, `auth.css`, `auth.js`: sistema e login
- `plants.css`, `js/plants.js`: cena de plantas animadas (site e login)
- `js/core.js`, `js/agenda.js`, `js/comandas.js`, `js/clientes.js`, `js/whatsapp.js`, `js/kashback.js`, `js/gestao.js`, `js/cadastros.js`, `js/busca.js`, `js/extras.js`, `js/hoje.js`, `js/backup.js`, `js/pwa.js`: módulos do sistema
- `js/demo.js`: dados do salão de exemplo da demonstração
- `assets/`: trailer do site · `icons/`: ícones do app · `marketing/`: trailer para Instagram

## Backup automático
- **Cópias automáticas no aparelho**: a cada 30 minutos de uso e uma por dia, guardadas por 30 dias. Em *Configurações → Backup* dá para ver, baixar e **restaurar** qualquer cópia.
- **Pasta do computador** (Chrome/Edge): escolha uma pasta uma vez e o sistema grava `LUMA-backup-mais-recente.json` a cada alteração, mais um arquivo por dia. Escolhendo a pasta do **Google Drive** ou **OneDrive**, a cópia vai para a nuvem sozinha. Depois que o navegador é fechado, ele pode pedir para reativar com um clique.
- Em navegadores sem acesso a pastas (celular, Safari, Firefox), as cópias no aparelho continuam e o sistema lembra de baixar uma cópia uma vez por semana.

## Importante
Os dados do sistema ficam salvos **no navegador do aparelho** onde ele é usado. As cópias automáticas protegem contra erros, mas, se os dados do navegador forem apagados, só a pasta (ou um arquivo baixado) salva os dados.
Com o Supabase ligado, os dados ficam na nuvem e são os mesmos em todos os aparelhos, e a cobrança dos planos passa pelo Mercado Pago. Agendamento online pela cliente e lembretes de WhatsApp sem o sistema aberto ainda não foram feitos.
