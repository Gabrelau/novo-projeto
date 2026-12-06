-- Grava a tabela de preços de um serviço de uma vez, trocando a anterior, e,
-- para serviços principais, quais adicionais ele aceita.
--
-- `precos` é uma lista de {tipo, alta_temporada, caes, valor}:
-- * hospedagem e creche: faixa (com caes), cao_extra e especial;
-- * adicionais: fixo.
-- `adicionais` null mantém a lista atual de adicionais aceitos.

create function public.salvar_precos(servico_id uuid, precos jsonb, adicionais uuid[] default null)
returns void
language plpgsql
set search_path = ''
as $$
#variable_conflict use_column
declare
  servico record;
  preco jsonb;
  tipo public.tipo_preco;
begin
  select s.negocio_id, s.nome, s.modalidade into servico
  from public.servicos s
  where s.id = salvar_precos.servico_id;
  if not found then
    raise exception 'Serviço não encontrado.';
  end if;
  if jsonb_typeof(coalesce(salvar_precos.precos, '[]')) <> 'array' then
    raise exception 'A tabela de preços veio num formato inválido.';
  end if;

  for preco in select value from jsonb_array_elements(coalesce(salvar_precos.precos, '[]')) loop
    tipo := (preco ->> 'tipo')::public.tipo_preco;
    if (servico.modalidade = 'adicional') <> (tipo = 'fixo') then
      raise exception 'Esse tipo de preço não vale para %.', servico.nome;
    end if;
    if (preco ->> 'valor') is null or (preco ->> 'valor')::numeric < 0 then
      raise exception 'Os preços precisam ser zero ou mais.';
    end if;
    if tipo = 'faixa' and coalesce((preco ->> 'caes')::integer, 0) < 1 then
      raise exception 'Cada faixa precisa dizer para quantos cães vale.';
    end if;
  end loop;

  delete from public.precos p where p.servico_id = salvar_precos.servico_id;

  insert into public.precos (negocio_id, servico_id, tipo, alta_temporada, caes, valor)
  select
    servico.negocio_id,
    salvar_precos.servico_id,
    (x.value ->> 'tipo')::public.tipo_preco,
    coalesce((x.value ->> 'alta_temporada')::boolean, false),
    case when x.value ->> 'tipo' = 'faixa' then (x.value ->> 'caes')::smallint end,
    round((x.value ->> 'valor')::numeric, 2)
  from jsonb_array_elements(coalesce(salvar_precos.precos, '[]')) as x;

  if salvar_precos.adicionais is not null then
    if servico.modalidade = 'adicional' then
      raise exception 'Um adicional não pode ter adicionais.';
    end if;
    delete from public.servico_adicionais sa where sa.servico_id = salvar_precos.servico_id;
    insert into public.servico_adicionais (negocio_id, servico_id, adicional_id)
    select distinct servico.negocio_id, salvar_precos.servico_id, a
    from unnest(salvar_precos.adicionais) as a;
  end if;
end;
$$;

revoke execute on function public.salvar_precos(uuid, jsonb, uuid[]) from public, anon;
grant execute on function public.salvar_precos(uuid, jsonb, uuid[]) to authenticated;
