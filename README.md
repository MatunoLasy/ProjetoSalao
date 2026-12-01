# 🌿 Gestão do Salão

Sistema completo para salão de beleza, com visual botânico. Abra o `index.html` no navegador. Não precisa instalar nada.

## Funcionalidades

**Atendimento**
- **Agenda**: grade do dia com uma coluna por profissional. Agendamentos recorrentes (semanal, quinzenal, mensal), bloqueio de horário (almoço, folga, férias), situações (agendado, confirmado, concluído, faltou), uso de sessão de pacote e conflito de horário bloqueado.
- **Lista de espera**: clientes aguardando vaga, com botão para agendar e para avisar pelo WhatsApp.
- **Comandas (PDV)**: serviços, produtos, venda e uso de pacotes, serviço dividido entre duas profissionais, desconto por item e geral, resgate de pontos, várias formas de pagamento na mesma comanda, troco, fiado e crédito da cliente. Recibo para imprimir. Ao fechar: lança no financeiro, baixa o estoque, calcula as comissões e conclui o agendamento.
- **Caixa**: abertura, sangria, suprimento, resumo por forma de pagamento, dinheiro esperado e fechamento com conferência.
- **Clientes (CRM)**: ficha com histórico, ficha técnica/anamnese, etiquetas, pacotes, débitos, créditos e pontos. Filtros para aniversariantes e clientes afastadas (30/60/90 dias).
- **Lembretes & WhatsApp**: confirmação dos horários de amanhã, aniversariantes e recuperação de clientes afastadas, com mensagens prontas e editáveis.

**Gestão**
- **Financeiro**: receitas e despesas, contas a pagar e a receber, despesas recorrentes, pagamento parcial e fluxo de caixa diário.
- **Comissões**: % por profissional, % específica por serviço, % para produtos, divisão de serviço, opção de descontar a taxa do cartão. Detalhamento por período e registro do pagamento.
- **Estoque**: com consumo fracionado (ex.: cada escova usa 30 ml de shampoo e o estoque baixa sozinho), alerta de mínimo, entradas, vendas e ajustes.
- **Pacotes**: ex.: 4 escovas por R$ 200, com validade e controle de sessões.
- **Relatórios**: faturamento por dia, por profissional, por serviço e por forma de pagamento, produtos vendidos, clientes que mais gastaram, faltas e DRE simplificado.

**Cadastros**
- Profissionais, serviços, **usuários com permissões** (Administração, Recepção, Profissional) e configurações (horários, fidelidade, taxas de cartão, mensagens e backup).

## Acesso
- No primeiro uso, cria-se o acesso de administração. Outros usuários são criados em *Usuários*.
- A profissional vê só a própria agenda e as próprias comissões. A recepção não vê financeiro, relatórios nem configurações.
- "Lembrar de mim" mantém o acesso por 30 dias. Após 5 senhas erradas, o login fica bloqueado por 30 segundos.

## Estrutura
- `index.html`: página, tela de login e menu
- `styles.css`, `auth.css`: visual
- `auth.js`: login, usuários e cenário de plantas
- `js/core.js`: dados, utilitários, formulários, navegação
- `js/agenda.js`, `js/comandas.js`, `js/clientes.js`, `js/gestao.js`, `js/cadastros.js`: módulos

## Importante
Os dados ficam salvos **no navegador do computador** onde o sistema é usado. Faça backup em *Configurações → Baixar backup*.
O login protege o uso no navegador, mas não substitui um servidor. Agendamento online pela cliente, envio automático de WhatsApp, pagamento online, app próprio e nota fiscal **precisam de um servidor**.
