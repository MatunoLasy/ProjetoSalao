# 🌿 Folha Verde · Salão de Beleza

Site com tema botânico para salão de beleza, com agendamento online.

## Como usar
Abra o `index.html` no navegador. Não precisa instalar nada.

## Funcionalidades
- **Serviços** com filtro por categoria (Cabelo, Unhas, Pele, Rosto)
- **Equipe** com 6 profissionais e suas especialidades
- **Agendamento em 4 passos**: serviço → profissional (ou "sem preferência") → data e horário → dados da cliente
- Horários ocupados são bloqueados automaticamente, considerando a duração de cada serviço
- **Agenda do salão**: lista os agendamentos mostrando qual profissional atende cada cliente, com filtro por profissional e data, estatísticas e cancelamento
- Animações: folhas caindo, planta que cresce, revelação ao rolar, contadores

## Personalizar
Edite as listas `PROS`, `SERVICES` e `HOURS` no início do `script.js`.

> Os agendamentos ficam salvos no navegador (localStorage). Para vários computadores compartilharem a mesma agenda, é preciso um back-end/banco de dados.
