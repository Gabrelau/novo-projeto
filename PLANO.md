# Plano do MVP

App para profissionais do mundo pet canino: donos de hotel, passeadores, cuidadores e adestradores. Serve para organizar a rotina de trabalho.

## Decisões

| Tema | Decisão |
|---|---|
| Plataforma | Mobile com Expo (SDK 57, Expo Router), Android e iOS |
| Backend | Supabase (Postgres, Auth, Storage) |
| Usuários | Só quem presta o serviço usa o app: uma conta (o dono) no MVP, com os dados por negócio para os ajudantes entrarem na Fase 2. O tutor é um cadastro, sem conta nem acesso |
| Idioma | pt-BR |
| Foco atual | Hospedagem e creche. Passeio, visita de cuidador e adestramento vêm depois, cada um com as telas adaptadas ao seu jeito de trabalhar |
| Serviços | Principais (hospedagem, creche, passeio, visita de cuidador, adestramento) e adicionais (banho, tosa, translado). Cada adicional existe uma vez, com um preço, e cada serviço principal marca quais aceita |
| Cobrança | Modular: o negócio escolhe sinal + restante (percentual e se o restante vence na entrada ou na saída), tudo na entrada ou tudo na saída, e cada reserva pode usar outra forma. O valor sai da diária que o próprio negócio cadastra. O cão especial soma um valor por dia ou paga uma diária própria, conforme o negócio |
| Lembretes | Remédio, comida, passeio e cobrança. Remédio e cobrança são marcados no app ("Dado", "Avisei o tutor", "Recebi") para ficar registrado o que foi feito |
| Relato da estadia | Na saída, como foi, comportamento, relato e fotos de cada cão; enviado ao tutor pelo WhatsApp ou como PDF |
| Região do banco | São Paulo (sa-east-1), recriado em 2026-12-05 com o banco vazio |

## Escopo do MVP

1. **Cadastro de clientes e cães**: tutores (nome, telefone, endereço) e cães (raça, porte, nascimento, vacinas, restrições, remédios, observações).
2. **Agenda de atendimentos**: passeio, hospedagem, creche, sessão de adestramento e visita de cuidador. Visão de dia e de semana, com status agendado, realizado ou cancelado e opção de recorrência.
3. **Lembretes e notificações**: aviso antes de um atendimento, vacina vencendo e horário de remédio durante a hospedagem. Notificações locais via `expo-notifications`.
4. **Financeiro**: preço por tipo de serviço, pacotes (ex.: 10 passeios), pagamentos recebidos e pendentes e resumo do mês.

## Modelo de dados (Supabase)

Aplicado pelas migrations de `supabase/migrations` (projeto de São Paulo, 2026-12-05). Os dados pertencem a um **negócio**, e não a uma pessoa: toda tabela tem `negocio_id`, e a RLS libera o acesso a quem está em `membros`. No MVP o único membro é o dono; os ajudantes entram na Fase 2 sem migrar dados. O app cria o negócio pela função `criar_negocio`, que também registra o dono.

| Área | Tabelas |
|---|---|
| Acesso | `negocios` (capacidade, horário da diária, modalidades, forma de cobrança padrão), `membros` |
| Clientes e cães | `tutores`, `caes`, `cao_tutores` (vários tutores por cão, um principal), `vacinas`, `anexos`, `medicacoes` |
| Serviços e preços | `servicos` (modalidade: estadia, diária, sessão ou adicional), `servico_adicionais`, `temporadas`, `precos` (faixa por número de cães, cão extra, especial e preço fixo dos adicionais, normal ou alta temporada) |
| Reservas e rotina | `reservas` (com a forma de cobrança), `reserva_caes` (com o relato da estadia), `adicionais_reserva`, `lista_espera`, `pertences`, `rotina_padrao`, `tarefas`, `ocorrencias` |
| Financeiro | `cobrancas` (integral, sinal, restante; "avisei o tutor"), `pagamentos`, `pacotes` e a view `cobrancas_situacao` |

Funções chamadas pelo app (RPC):

| Função | O que faz |
|---|---|
| `criar_negocio` | Cria o negócio, o dono, os serviços e adicionais padrão e a rotina padrão |
| `calcular_orcamento` | Valor de uma estadia de hospedagem ou creche, dia a dia, sem gravar |
| `criar_reserva` | Grava reserva, cães e adicionais de uma vez; confere as vagas e, se confirmada, cria as cobranças |
| `confirmar_reserva` | Transforma um orçamento em reserva, conferindo as vagas |
| `registrar_pagamento` | Registra um pagamento sem deixar passar do valor em aberto |
| `gerar_tarefas` | Cria as tarefas do dia: rotina padrão nos horários com hóspede e remédios de cada cão |

Um cão ocupa a vaga do dia (e conta uma diária) se está no hotel em algum momento entre o horário de corte e a meia-noite. A regra é a mesma no banco (`privado.dias_ocupados`) e no app (`janelaDaVaga`).

Fotos e anexos ficam no bucket privado `arquivos`, numa pasta por negócio. Não há tabela de lembretes: as notificações são agendadas no aparelho a partir das tarefas, reservas e cobranças.

Para mudar o banco, crie uma nova migration e aplique com `npx supabase db push --db-url "$SUPABASE_DB_URL"`. Depois, gere os tipos de novo (instruções no topo de `src/lib/database.types.ts`).

## Ordem de implementação

1. Limpar o template (`npm run reset-project`), definir tema, navegação em abas (Agenda, Clientes, Financeiro, Ajustes) e a pasta `src/lib`.
2. Configurar o Supabase: projeto, migrations em `supabase/migrations`, cliente com `@supabase/supabase-js` (`src/lib/supabase.ts`) e login por código enviado ao e-mail (`src/app/entrar.tsx`). Depois do primeiro login, o app pede o nome do negócio (`src/app/novo-negocio.tsx`).
3. CRUD de tutores e cães.
4. Agenda e atendimentos.
5. Lembretes (notificações locais).
6. Financeiro.
7. Builds de teste via EAS.

## Pendências

- Definir o nome do app (a pasta atual se chama `novo-projeto`).
- Apagar o projeto antigo do Supabase em Ohio, que ficou pausado, agora que o de São Paulo está em uso.
- Trocar a senha do banco antes de ter dados reais, porque a atual passou pelo chat com o Claude.
- No plano gratuito, o Supabase pausa o projeto depois de uns 7 dias sem uso e o endereço some do DNS. Para retomar: painel do Supabase > **Resume project**. Antes de ter clientes reais, passar para o plano pago.
- O código de login só chega se os modelos de e-mail "Magic link" e "Confirm signup" tiverem `{{ .Token }}`. Projetos gratuitos criados depois de 3 de junho de 2026 não podem editar os modelos usando o envio padrão do Supabase. Por enquanto o envio é pelo Gmail com senha de app (smtp.gmail.com:465); antes de lançar, trocar pelo Resend.
