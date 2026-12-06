-- Cada item da rotina padrão passa a ser criado quando há algum cão no hotel
-- naquele horário. Antes, a rotina inteira dependia de o dia contar como
-- diária, e o cão que sai ao meio-dia ficava sem o café da manhã.

create or replace function public.gerar_tarefas(negocio_id uuid, dia date)
returns integer
language plpgsql
set search_path = ''
as $$
#variable_conflict use_column
declare
  criadas integer := 0;
  linhas integer;
begin
  if not exists (select 1 from public.negocios n where n.id = gerar_tarefas.negocio_id) then
    raise exception 'Negócio não encontrado.';
  end if;

  -- Rotina padrão: cada item, se houver hóspede naquele horário.
  insert into public.tarefas (negocio_id, rotina_id, tipo, titulo, detalhe, dia, horario)
  select rp.negocio_id, rp.id, rp.tipo, rp.titulo, rp.detalhe, gerar_tarefas.dia, rp.horario
  from public.rotina_padrao rp
  where rp.negocio_id = gerar_tarefas.negocio_id
    and rp.ativo
    and exists (
      select 1
      from public.reservas r
      join public.servicos s on s.id = r.servico_id
      where r.negocio_id = gerar_tarefas.negocio_id
        and r.etapa in ('confirmada', 'em_andamento', 'finalizada')
        and s.ocupa_vaga
        and ((gerar_tarefas.dia + rp.horario) at time zone 'America/Sao_Paulo') >= r.entrada
        and ((gerar_tarefas.dia + rp.horario) at time zone 'America/Sao_Paulo') < r.saida
    )
  on conflict (rotina_id, dia) where rotina_id is not null do nothing;
  get diagnostics linhas = row_count;
  criadas := linhas;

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
