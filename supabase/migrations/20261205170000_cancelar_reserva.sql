-- Cancela uma reserva de uma vez: a reserva sai da agenda e libera a vaga,
-- as cobranças ainda sem nenhum pagamento são canceladas e os lembretes
-- pendentes de hoje em diante somem. Cobranças com pagamento continuam,
-- para o negócio decidir se devolve ou guarda o valor.

create function public.cancelar_reserva(reserva_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
#variable_conflict use_column
declare
  r public.reservas;
begin
  select * into r from public.reservas where id = cancelar_reserva.reserva_id for update;
  if not found then
    raise exception 'Reserva não encontrada.';
  end if;
  if r.etapa = 'finalizada' then
    raise exception 'Essa reserva já foi finalizada.';
  end if;
  if r.etapa = 'cancelada' then
    raise exception 'Essa reserva já está cancelada.';
  end if;

  update public.reservas set etapa = 'cancelada' where id = r.id;

  update public.cobrancas c
  set cancelada_em = now()
  where c.reserva_id = r.id
    and c.cancelada_em is null
    and not exists (select 1 from public.pagamentos p where p.cobranca_id = c.id);

  delete from public.tarefas t
  where t.reserva_id = r.id
    and t.feita_em is null
    and t.dia >= (now() at time zone 'America/Sao_Paulo')::date;
end;
$$;

revoke execute on function public.cancelar_reserva(uuid) from public, anon;
grant execute on function public.cancelar_reserva(uuid) to authenticated;
