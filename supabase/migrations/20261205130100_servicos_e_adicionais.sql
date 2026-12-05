-- Adicionais (banho, tosa, translado) são serviços de modalidade "adicional",
-- cadastrados uma vez por negócio, com um preço só. Cada serviço principal
-- marca quais adicionais aceita.

create table public.servico_adicionais (
  negocio_id uuid not null references public.negocios (id) on delete cascade,
  servico_id uuid not null,
  adicional_id uuid not null,
  primary key (servico_id, adicional_id),
  foreign key (negocio_id, servico_id) references public.servicos (negocio_id, id) on delete cascade,
  foreign key (negocio_id, adicional_id) references public.servicos (negocio_id, id) on delete cascade,
  check (servico_id <> adicional_id)
);

create index servico_adicionais_adicional_id_idx on public.servico_adicionais (adicional_id);

-- O serviço precisa ser principal e o adicional, de modalidade "adicional".
create function privado.validar_servico_adicional()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  modalidade_servico public.modalidade;
  modalidade_adicional public.modalidade;
  nome_adicional text;
begin
  select s.modalidade into modalidade_servico from public.servicos s where s.id = new.servico_id;
  select s.modalidade, s.nome into modalidade_adicional, nome_adicional
  from public.servicos s where s.id = new.adicional_id;

  if modalidade_servico = 'adicional' then
    raise exception 'Um adicional não pode ter adicionais.';
  end if;
  if modalidade_adicional <> 'adicional' then
    raise exception '% não é um adicional.', nome_adicional;
  end if;
  return new;
end;
$$;

create trigger servico_adicionais_validar
  before insert or update on public.servico_adicionais
  for each row execute function privado.validar_servico_adicional();

alter table public.servico_adicionais enable row level security;

create policy "membros do negócio" on public.servico_adicionais for all to authenticated
  using (negocio_id in (select privado.meus_negocios()))
  with check (negocio_id in (select privado.meus_negocios()));

comment on column public.precos.tipo is
  'faixa: diária para N cães da mesma família; cao_extra: soma por cão além da maior faixa; '
  'especial: valor do cão especial (somado ou diária própria, conforme negocios.cobranca_especial); '
  'fixo: preço por vez de um adicional.';

-- Serviços com que um negócio novo começa. Os principais dependem das
-- modalidades escolhidas no cadastro; os adicionais entram sempre, aceitos
-- por todos os principais. Tudo pode ser mudado depois em Ajustes.
create function privado.criar_servicos_padrao(negocio uuid, modalidades public.modalidade[])
returns void
language plpgsql
set search_path = ''
as $$
begin
  if exists (select 1 from public.servicos s where s.negocio_id = criar_servicos_padrao.negocio) then
    return;
  end if;

  insert into public.servicos (negocio_id, nome, modalidade, duracao_min, ocupa_vaga, ordem)
  select criar_servicos_padrao.negocio, padrao.nome, padrao.modalidade, padrao.duracao_min, padrao.ocupa_vaga, padrao.ordem
  from (
    values
      ('Hospedagem', 'estadia'::public.modalidade, null::integer, true, 1),
      ('Creche', 'diaria', null, true, 2),
      ('Passeio', 'sessao', 60, false, 3),
      ('Visita de cuidador', 'sessao', 60, false, 4),
      ('Adestramento', 'sessao', 60, false, 5),
      ('Banho', 'adicional', null, false, 10),
      ('Tosa', 'adicional', null, false, 11),
      ('Translado', 'adicional', null, false, 12)
  ) as padrao (nome, modalidade, duracao_min, ocupa_vaga, ordem)
  where padrao.modalidade = 'adicional'
     or padrao.modalidade = any (criar_servicos_padrao.modalidades);

  insert into public.servico_adicionais (negocio_id, servico_id, adicional_id)
  select principal.negocio_id, principal.id, adicional.id
  from public.servicos principal
  join public.servicos adicional
    on adicional.negocio_id = principal.negocio_id and adicional.modalidade = 'adicional'
  where principal.negocio_id = criar_servicos_padrao.negocio
    and principal.modalidade <> 'adicional';
end;
$$;

-- Só é chamada por criar_negocio, que roda como dono das funções.
revoke execute on function privado.criar_servicos_padrao(uuid, public.modalidade[]) from public, anon, authenticated;
