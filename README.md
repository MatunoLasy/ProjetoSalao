# 🌿 Gestão do Salão (uso interno)

Sistema para organizar o salão: agenda por profissional, estoque, financeiro e relatórios.
Abra o `index.html` no navegador. Não precisa instalar nada.

## Acesso
No primeiro uso, o sistema pede para criar um e-mail e senha. Depois disso, sempre abre na tela de entrada.
- "Lembrar de mim" mantém o acesso por 30 dias neste computador.
- Após 5 senhas erradas, o login fica bloqueado por 30 segundos.
- E-mail e senha podem ser trocados em *Configurações → Acesso ao sistema*.
- A senha não é recuperável: "Esqueci a senha" cria um novo acesso e apaga os dados (importe um backup depois).

> O login protege o sistema neste navegador, mas não é segurança de servidor: quem tiver o computador e conhecimento técnico consegue acessar os dados. Para vender como produto online, o próximo passo é ter um servidor com contas e banco de dados.

## Menu
- **Agenda**: grade de horários do dia com uma coluna por profissional. Clique num horário vazio para agendar e num agendamento para editar ou mudar a situação (Agendado, Confirmado, Concluído, Faltou). Não deixa marcar duas clientes no mesmo horário com a mesma profissional.
- **Profissionais**: cadastro (nome, função, telefone, % de comissão, ativa/inativa).
- **Serviços**: lista de serviços com duração e preço (usados para preencher o agendamento).
- **Estoque**: produtos, quantidade, estoque mínimo com alerta, entradas, uso no salão e vendas.
- **Financeiro**: entradas e saídas do mês. Atendimentos concluídos entram sozinhos.
- **Relatórios**: faturamento por profissional, comissões, serviços mais feitos, clientes frequentes, lucro estimado.
- **Configurações**: nome do salão, horário de funcionamento, intervalo da grade, backup.

## Importante: backup
Os dados ficam salvos **no navegador do computador onde você usa o sistema**.
Use *Configurações → Baixar backup* com frequência e guarde o arquivo em local seguro.
