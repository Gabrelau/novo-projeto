-- Cadastro de um cliente de uma vez: o tutor, os cães dele e os remédios de
-- cada cão. Ou entra tudo, ou nada, para não sobrar um tutor sem os cães se
-- a conexão cair no meio.
--
-- `caes` é uma lista de objetos com: nome (obrigatório), raca, porte, sexo,
-- nascimento (AAAA-MM-DD), castrado, aparencia ({"coat": "...", "spot": true}),
-- especial, especial_detalhe, saude, comportamento, alimentacao, observacoes
-- e medicacoes [{remedio, dose, horarios: ["08:00"], instrucoes}].

create function public.criar_cliente(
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
  novo_cao uuid;
  medicacao jsonb;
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

  for cao in select value from jsonb_array_elements(coalesce(criar_cliente.caes, '[]')) loop
    if coalesce(trim(cao ->> 'nome'), '') = '' then
      raise exception 'Dê um nome a cada cão.';
    end if;

    insert into public.caes (
      negocio_id, nome, raca, porte, sexo, nascimento, castrado, aparencia,
      especial, especial_detalhe, saude, comportamento, alimentacao, observacoes
    )
    values (
      criar_cliente.negocio_id,
      trim(cao ->> 'nome'),
      nullif(trim(cao ->> 'raca'), ''),
      (cao ->> 'porte')::public.porte,
      (cao ->> 'sexo')::public.sexo,
      (cao ->> 'nascimento')::date,
      (cao ->> 'castrado')::boolean,
      coalesce(cao -> 'aparencia', '{}'),
      coalesce((cao ->> 'especial')::boolean, false),
      nullif(trim(cao ->> 'especial_detalhe'), ''),
      nullif(trim(cao ->> 'saude'), ''),
      nullif(trim(cao ->> 'comportamento'), ''),
      nullif(trim(cao ->> 'alimentacao'), ''),
      nullif(trim(cao ->> 'observacoes'), '')
    )
    returning id into novo_cao;

    insert into public.cao_tutores (negocio_id, cao_id, tutor_id, principal)
    values (criar_cliente.negocio_id, novo_cao, novo_tutor, true);

    for medicacao in select value from jsonb_array_elements(coalesce(cao -> 'medicacoes', '[]')) loop
      if coalesce(trim(medicacao ->> 'remedio'), '') = '' then
        raise exception 'Informe o nome de cada remédio de %.', trim(cao ->> 'nome');
      end if;
      insert into public.medicacoes (negocio_id, cao_id, remedio, dose, horarios, instrucoes)
      values (
        criar_cliente.negocio_id,
        novo_cao,
        trim(medicacao ->> 'remedio'),
        nullif(trim(medicacao ->> 'dose'), ''),
        coalesce(
          array(select h::time from jsonb_array_elements_text(coalesce(medicacao -> 'horarios', '[]')) as h order by 1),
          '{}'
        ),
        nullif(trim(medicacao ->> 'instrucoes'), '')
      );
    end loop;
  end loop;

  return novo_tutor;
end;
$$;

revoke execute on function public.criar_cliente(uuid, text, text, text, text, text, jsonb) from public, anon;
grant execute on function public.criar_cliente(uuid, text, text, text, text, text, jsonb) to authenticated;
