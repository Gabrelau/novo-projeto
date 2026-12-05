-- Relato de como foi a estadia de cada cão, preenchido na saída. Vale para
-- qualquer serviço, porque fica na ligação entre o cão e a reserva. O app
-- junta o relato com os remédios dados (tarefas) e as ocorrências para montar
-- o texto ou o PDF enviado ao tutor.

create type public.comportamento as enum ('otimo', 'bom', 'precisou_atencao', 'dificil');

alter table public.reserva_caes
  -- true: tudo certo; false: teve algum problema (detalhado no relato e nas ocorrências).
  add column correu_bem boolean,
  add column comportamento public.comportamento,
  add column relato text,
  -- Caminhos no bucket "arquivos".
  add column fotos text[] not null default '{}',
  add column relatado_em timestamptz,
  -- Quando o relato foi mandado ao tutor (WhatsApp, PDF...).
  add column relato_enviado_em timestamptz;
