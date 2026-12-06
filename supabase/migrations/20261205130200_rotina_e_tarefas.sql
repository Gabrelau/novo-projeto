-- Rotina padrão do negócio (refeições e passeios de todos os hóspedes) e
-- geração das tarefas do dia, incluindo os remédios de cada cão hospedado.
-- As notificações são agendadas no aparelho a partir das tarefas.

-- Dias e horários seguem o fuso de Brasília, como a view cobrancas_situacao.

create table public.rotina_padrao (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios (id) on delete cascade,
  -- Remédios vêm da ficha de cada cão (medicacoes), não da rotina.
  tipo public.tipo_tarefa not null check (tipo <> 'remedio'),
  titulo text not null check (length(trim(titulo)) > 0),
  detalhe text,
  horario time not null,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (negocio_id, id)
);

create index rotina_padrao_negocio_id_idx on public.rotina_padrao (negocio_id, horario);

create trigger rotina_padrao_atualizado_em
  before update on public.rotina_padrao
  for each row execute function privado.tocar_atualizado_em();

alter table public.rotina_padrao enable row level security;

create policy "membros do negócio" on public.rotina_padrao for all to authenticated
  using (negocio_id in (select privado.meus_negocios()))
  with check (negocio_id in (select privado.meus_negocios()));

alter table public.tarefas
  add column rotina_id uuid,
  -- Ex.: "recusou o remédio", "comeu metade".
  add column observacao text,
  add foreign key (negocio_id, rotina_id)
    references public.rotina_padrao (negocio_id, id) on delete set null (rotina_id);

-- Garantem que gerar as tarefas do mesmo dia duas vezes não duplica nada.
-- Também servem de índice para as chaves estrangeiras rotina_id e medicacao_id.
create unique index tarefas_rotina_dia_idx on public.tarefas (rotina_id, dia)
  where rotina_id is not null;
create unique index tarefas_medicacao_dia_idx on public.tarefas (medicacao_id, cao_id, dia, horario)
  where medicacao_id is not null;

create index tarefas_reserva_id_idx on public.tarefas (reserva_id) where reserva_id is not null;
create index tarefas_cao_id_idx on public.tarefas (cao_id) where cao_id is not null;

-- Dias em que uma estadia ocupa vaga: o cão está no hotel em algum momento
-- entre o horário de corte e a meia-noite. É a mesma regra do app
-- (janelaDaVaga em src/lib/datas.ts).
create function privado.dias_ocupados(entrada timestamptz, saida timestamptz, horario_corte time)
returns setof date
language sql
stable
set search_path = ''
as $$
  select dia
  from (
    select (entrada at time zone 'America/Sao_Paulo')::date + i as dia
    from generate_series(
      0,
      (saida at time zone 'America/Sao_Paulo')::date - (entrada at time zone 'America/Sao_Paulo')::date
    ) as i
  ) as dias
  where entrada < ((dia + 1)::timestamp at time zone 'America/Sao_Paulo')
    and saida > ((dia + horario_corte) at time zone 'America/Sao_Paulo');
$$;

revoke execute on function privado.dias_ocupados(timestamptz, timestamptz, time) from public, anon;
grant execute on function privado.dias_ocupados(timestamptz, timestamptz, time) to authenticated;

-- Cria as tarefas do dia que ainda não existem e devolve quantas criou.
-- O app chama ao abrir a aba Hoje e para o dia seguinte, antes de agendar
-- as notificações.
create function public.gerar_tarefas(negocio_id uuid, dia date)
returns integer
language plpgsql
set search_path = ''
as $$
#variable_conflict use_column
declare
  corte time;
  criadas integer := 0;
  linhas integer;
begin
  select n.horario_corte into corte from public.negocios n where n.id = gerar_tarefas.negocio_id;
  if not found then
    raise exception 'Negócio não encontrado.';
  end if;

  -- Rotina padrão, só nos dias com algum hóspede.
  if exists (
    select 1
    from public.reservas r
    join public.servicos s on s.id = r.servico_id
    where r.negocio_id = gerar_tarefas.negocio_id
      and r.etapa in ('confirmada', 'em_andamento', 'finalizada')
      and s.ocupa_vaga
      and r.entrada < ((gerar_tarefas.dia + 1)::timestamp at time zone 'America/Sao_Paulo')
      and r.saida > ((gerar_tarefas.dia + corte) at time zone 'America/Sao_Paulo')
  ) then
    insert into public.tarefas (negocio_id, rotina_id, tipo, titulo, detalhe, dia, horario)
    select rp.negocio_id, rp.id, rp.tipo, rp.titulo, rp.detalhe, gerar_tarefas.dia, rp.horario
    from public.rotina_padrao rp
    where rp.negocio_id = gerar_tarefas.negocio_id and rp.ativo
    on conflict (rotina_id, dia) where rotina_id is not null do nothing;
    get diagnostics linhas = row_count;
    criadas := criadas + linhas;
  end if;

  -- Remédios de cada cão, nos horários em que ele está no hotel.
  insert into public.tarefas (negocio_id, cao_id, reserva_id, medicacao_id, tipo, titulo, detalhe, dia, horario)
  select r.negocio_id, c.id, r.id, m.id, 'remedio',
         c.nome || ' · ' || m.remedio || coalesce(' ' || nullif(trim(m.dose), ''), ''),
         m.instrucoes, gerar_tarefas.dia, h.horario
  from public.reservas r
  join public.reserva_caes rc on rc.reserva_id = r.id
  join public.caes c on c.id = rc.cao_id
  join public.medicacoes m on m.cao_id = c.id and m.ativo
  cross join lateral unnest(m.horarios) as h (horario)
  where r.negocio_id = gerar_tarefas.negocio_id
    and r.etapa in ('confirmada', 'em_andamento', 'finalizada')
    and (m.inicio is null or m.inicio <= gerar_tarefas.dia)
    and (m.fim is null or m.fim >= gerar_tarefas.dia)
    and ((gerar_tarefas.dia + h.horario) at time zone 'America/Sao_Paulo') >= r.entrada
    and ((gerar_tarefas.dia + h.horario) at time zone 'America/Sao_Paulo') < r.saida
  on conflict (medicacao_id, cao_id, dia, horario) where medicacao_id is not null do nothing;
  get diagnostics linhas = row_count;

  return criadas + linhas;
end;
$$;

revoke execute on function public.gerar_tarefas(uuid, date) from public, anon;
grant execute on function public.gerar_tarefas(uuid, date) to authenticated;

-- Rotina com que um negócio novo começa; editável em Ajustes.
create function privado.criar_rotina_padrao(negocio uuid)
returns void
language sql
set search_path = ''
as $$
  insert into public.rotina_padrao (negocio_id, tipo, titulo, detalhe, horario)
  select criar_rotina_padrao.negocio, padrao.tipo::public.tipo_tarefa, padrao.titulo, 'Todos os hóspedes', padrao.horario::time
  from (
    values
      ('refeicao', 'Café da manhã', '08:00'),
      ('passeio', 'Passeio da manhã', '10:00'),
      ('passeio', 'Passeio da tarde', '16:00'),
      ('refeicao', 'Jantar', '18:00')
  ) as padrao (tipo, titulo, horario)
  where not exists (select 1 from public.rotina_padrao rp where rp.negocio_id = criar_rotina_padrao.negocio);
$$;

revoke execute on function privado.criar_rotina_padrao(uuid) from public, anon, authenticated;
