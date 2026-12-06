-- O negócio novo já começa com os serviços, os adicionais e a rotina padrão.

create or replace function public.criar_negocio(
  nome text,
  capacidade integer default 10,
  horario_corte time default '12:00',
  modalidades public.modalidade[] default '{}'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  novo_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'É preciso estar logado para criar um negócio';
  end if;

  insert into public.negocios (nome, capacidade, horario_corte, modalidades)
  values (
    criar_negocio.nome,
    criar_negocio.capacidade,
    criar_negocio.horario_corte,
    criar_negocio.modalidades
  )
  returning id into novo_id;

  insert into public.membros (negocio_id, usuario_id, papel)
  values (novo_id, (select auth.uid()), 'dono');

  perform privado.criar_servicos_padrao(novo_id, criar_negocio.modalidades);
  perform privado.criar_rotina_padrao(novo_id);

  return novo_id;
end;
$$;

revoke execute on function public.criar_negocio(text, integer, time, public.modalidade[]) from public, anon;
grant execute on function public.criar_negocio(text, integer, time, public.modalidade[]) to authenticated;

-- Negócios criados antes desta migration ganham os mesmos padrões; as
-- funções não fazem nada se já houver serviços ou rotina.
select privado.criar_servicos_padrao(n.id, n.modalidades) from public.negocios n;
select privado.criar_rotina_padrao(n.id) from public.negocios n;
