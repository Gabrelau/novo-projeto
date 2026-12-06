-- Tirar um cão da lista do tutor: porque faleceu ou porque não frequenta
-- mais. O cão fica inativo e o histórico de estadias continua. Cadastro feito
-- por engano, sem nenhuma reserva, pode ser apagado de vez.

alter table public.caes
  add column motivo_inativo text check (motivo_inativo in ('faleceu', 'nao_frequenta')),
  add column inativo_em timestamptz;

-- Cães que já estavam inativos ficam como "não frequenta mais".
update public.caes set motivo_inativo = 'nao_frequenta', inativo_em = now() where not ativo;

-- situacao: 'ativo', 'faleceu' ou 'nao_frequenta'.
create function public.mudar_situacao_cao(cao_id uuid, situacao text)
returns void
language plpgsql
set search_path = ''
as $$
#variable_conflict use_column
declare
  cao public.caes;
  proxima date;
begin
  if mudar_situacao_cao.situacao not in ('ativo', 'faleceu', 'nao_frequenta') then
    raise exception 'Situação inválida.';
  end if;

  select * into cao from public.caes where id = mudar_situacao_cao.cao_id for update;
  if not found then
    raise exception 'Cão não encontrado.';
  end if;

  if mudar_situacao_cao.situacao = 'ativo' then
    update public.caes set ativo = true, motivo_inativo = null, inativo_em = null where id = cao.id;
    return;
  end if;

  -- Uma reserva ainda por acontecer (ou em andamento) precisa ser resolvida antes.
  select min((r.entrada at time zone 'America/Sao_Paulo')::date) into proxima
  from public.reservas r
  join public.reserva_caes rc on rc.reserva_id = r.id
  where rc.cao_id = cao.id
    and r.etapa in ('orcamento', 'confirmada', 'em_andamento')
    and r.saida > now();
  if proxima is not null then
    raise exception '% tem uma reserva a partir de %. Cancele ou finalize a reserva antes.',
      cao.nome, to_char(proxima, 'DD/MM')
      using hint = 'reserva_futura';
  end if;

  update public.caes
  set ativo = false, motivo_inativo = mudar_situacao_cao.situacao, inativo_em = now()
  where id = cao.id;

  -- Remédios deixam de ser lembrados.
  delete from public.tarefas t
  where t.cao_id = cao.id
    and t.feita_em is null
    and t.dia >= (now() at time zone 'America/Sao_Paulo')::date;
end;
$$;

revoke execute on function public.mudar_situacao_cao(uuid, text) from public, anon;
grant execute on function public.mudar_situacao_cao(uuid, text) to authenticated;

-- Apaga de vez um cão cadastrado por engano. Com reserva, não deixa.
create function public.apagar_cao(cao_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
#variable_conflict use_column
declare
  cao public.caes;
begin
  select * into cao from public.caes where id = apagar_cao.cao_id for update;
  if not found then
    raise exception 'Cão não encontrado.';
  end if;
  if exists (select 1 from public.reserva_caes rc where rc.cao_id = cao.id) then
    raise exception '% já teve reservas. Para guardar o histórico, marque como "Faleceu" ou "Não frequenta mais".', cao.nome
      using hint = 'tem_historico';
  end if;
  -- Ligações com tutores, vacinas, remédios e tarefas vão junto (on delete cascade).
  delete from public.caes where id = cao.id;
end;
$$;

revoke execute on function public.apagar_cao(uuid) from public, anon;
grant execute on function public.apagar_cao(uuid) to authenticated;
