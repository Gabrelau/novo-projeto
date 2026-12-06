-- Cria ou edita um cão de um tutor com os remédios dele, de uma vez. O
-- cadastro de cliente (criar_cliente) passa a usar a mesma função, para as
-- regras do cão ficarem num lugar só.
--
-- `cao` tem os campos descritos em criar_cliente e, para editar, `id`. Cada
-- remédio pode ter `id`: com id é editado, sem id é criado. Remédio que sai
-- da lista fica inativo, para o histórico das doses continuar.

create function public.salvar_cao(negocio_id uuid, tutor_id uuid, cao jsonb)
returns uuid
language plpgsql
set search_path = ''
as $$
#variable_conflict use_column
declare
  id_do_cao uuid := nullif(salvar_cao.cao ->> 'id', '')::uuid;
  nome_do_cao text := trim(salvar_cao.cao ->> 'nome');
  medicacao jsonb;
  id_do_remedio uuid;
  mantidos uuid[] := '{}';
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if coalesce(nome_do_cao, '') = '' then
    raise exception 'Dê um nome a cada cão.';
  end if;
  if not exists (
    select 1 from public.tutores t
    where t.id = salvar_cao.tutor_id and t.negocio_id = salvar_cao.negocio_id
  ) then
    raise exception 'Tutor não encontrado.';
  end if;

  if id_do_cao is null then
    insert into public.caes (negocio_id, nome) values (salvar_cao.negocio_id, nome_do_cao)
    returning id into id_do_cao;
    insert into public.cao_tutores (negocio_id, cao_id, tutor_id, principal)
    values (salvar_cao.negocio_id, id_do_cao, salvar_cao.tutor_id, true);
  elsif not exists (
    select 1 from public.cao_tutores ct
    where ct.cao_id = id_do_cao and ct.tutor_id = salvar_cao.tutor_id
  ) then
    raise exception 'Esse cão não é desse tutor.';
  end if;

  update public.caes c
  set nome = nome_do_cao,
      raca = nullif(trim(salvar_cao.cao ->> 'raca'), ''),
      porte = (salvar_cao.cao ->> 'porte')::public.porte,
      sexo = (salvar_cao.cao ->> 'sexo')::public.sexo,
      nascimento = (salvar_cao.cao ->> 'nascimento')::date,
      castrado = (salvar_cao.cao ->> 'castrado')::boolean,
      aparencia = coalesce(salvar_cao.cao -> 'aparencia', '{}'),
      especial = coalesce((salvar_cao.cao ->> 'especial')::boolean, false),
      especial_detalhe = nullif(trim(salvar_cao.cao ->> 'especial_detalhe'), ''),
      saude = nullif(trim(salvar_cao.cao ->> 'saude'), ''),
      comportamento = nullif(trim(salvar_cao.cao ->> 'comportamento'), ''),
      alimentacao = nullif(trim(salvar_cao.cao ->> 'alimentacao'), ''),
      observacoes = nullif(trim(salvar_cao.cao ->> 'observacoes'), '')
  where c.id = id_do_cao and c.negocio_id = salvar_cao.negocio_id;
  if not found then
    raise exception 'Cão não encontrado.';
  end if;

  for medicacao in select value from jsonb_array_elements(coalesce(salvar_cao.cao -> 'medicacoes', '[]')) loop
    if coalesce(trim(medicacao ->> 'remedio'), '') = '' then
      raise exception 'Informe o nome de cada remédio de %.', nome_do_cao;
    end if;
    id_do_remedio := nullif(medicacao ->> 'id', '')::uuid;

    if id_do_remedio is null then
      insert into public.medicacoes (negocio_id, cao_id, remedio)
      values (salvar_cao.negocio_id, id_do_cao, trim(medicacao ->> 'remedio'))
      returning id into id_do_remedio;
    end if;

    update public.medicacoes m
    set remedio = trim(medicacao ->> 'remedio'),
        dose = nullif(trim(medicacao ->> 'dose'), ''),
        horarios = coalesce(
          array(
            select distinct h::time
            from jsonb_array_elements_text(coalesce(medicacao -> 'horarios', '[]')) as h
            order by 1
          ),
          '{}'
        ),
        instrucoes = nullif(trim(medicacao ->> 'instrucoes'), ''),
        ativo = true
    where m.id = id_do_remedio and m.cao_id = id_do_cao;
    if not found then
      raise exception 'Remédio não encontrado.';
    end if;

    mantidos := mantidos || id_do_remedio;
  end loop;

  update public.medicacoes m
  set ativo = false
  where m.cao_id = id_do_cao and m.ativo and m.id <> all (mantidos);

  -- As doses ainda não dadas de hoje em diante são refeitas pelo
  -- gerar_tarefas com os remédios e horários novos.
  delete from public.tarefas t
  using public.medicacoes m
  where t.medicacao_id = m.id
    and m.cao_id = id_do_cao
    and t.feita_em is null
    and t.dia >= hoje;

  return id_do_cao;
end;
$$;

revoke execute on function public.salvar_cao(uuid, uuid, jsonb) from public, anon;
grant execute on function public.salvar_cao(uuid, uuid, jsonb) to authenticated;

create or replace function public.criar_cliente(
  negocio_id uuid,
  nome text,
  telefone text default null,
  email text default null,
  endereco text default null,
  observacoes text default null,
  caes jsonb default '[]'
)
returns uuid
language plpgsql
set search_path = ''
as $$
#variable_conflict use_column
declare
  novo_tutor uuid;
  cao jsonb;
begin
  if coalesce(trim(criar_cliente.nome), '') = '' then
    raise exception 'Informe o nome do tutor.';
  end if;
  if jsonb_typeof(coalesce(criar_cliente.caes, '[]')) <> 'array' then
    raise exception 'A lista de cães veio num formato inválido.';
  end if;

  insert into public.tutores (negocio_id, nome, telefone, email, endereco, observacoes)
  values (
    criar_cliente.negocio_id,
    trim(criar_cliente.nome),
    nullif(trim(criar_cliente.telefone), ''),
    nullif(lower(trim(criar_cliente.email)), ''),
    nullif(trim(criar_cliente.endereco), ''),
    nullif(trim(criar_cliente.observacoes), '')
  )
  returning id into novo_tutor;

  -- Um cão novo nunca traz id; sem isso, o cadastro poderia editar um cão existente.
  for cao in select value - 'id' from jsonb_array_elements(coalesce(criar_cliente.caes, '[]')) loop
    perform public.salvar_cao(criar_cliente.negocio_id, novo_tutor, cao);
  end loop;

  return novo_tutor;
end;
$$;
