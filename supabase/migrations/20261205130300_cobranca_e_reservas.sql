-- Cobrança modular e regras das reservas de hospedagem e creche.
--
-- Cada negócio escolhe como cobra; cada reserva guarda a escolha do momento
-- em que foi criada e pode usar outra. O valor sai da tabela de preços que o
-- próprio negócio cadastra (precos).

create type public.forma_cobranca as enum ('sinal_e_restante', 'na_entrada', 'na_saida');
create type public.momento_estadia as enum ('entrada', 'saida');
-- Cão especial: soma um valor por dia à faixa, ou paga uma diária própria
-- e fica fora da faixa.
create type public.cobranca_especial as enum ('valor_extra', 'diaria_propria');

alter table public.negocios
  add column forma_cobranca public.forma_cobranca not null default 'sinal_e_restante',
  add column sinal_percentual numeric(5, 2) not null default 50
    check (sinal_percentual > 0 and sinal_percentual < 100),
  add column restante_em public.momento_estadia not null default 'entrada',
  add column cobranca_especial public.cobranca_especial not null default 'valor_extra';

alter table public.reservas
  add column forma_cobranca public.forma_cobranca,
  add column sinal_percentual numeric(5, 2) check (sinal_percentual > 0 and sinal_percentual < 100),
  add column restante_em public.momento_estadia;

update public.reservas r
set forma_cobranca = n.forma_cobranca,
    sinal_percentual = n.sinal_percentual,
    restante_em = n.restante_em
from public.negocios n
where n.id = r.negocio_id;

alter table public.reservas
  alter column forma_cobranca set not null,
  alter column sinal_percentual set not null,
  alter column restante_em set not null;

-- A reserva sem forma de cobrança herda a do negócio.
create function privado.reserva_herda_cobranca()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  select
    coalesce(new.forma_cobranca, n.forma_cobranca),
    coalesce(new.sinal_percentual, n.sinal_percentual),
    coalesce(new.restante_em, n.restante_em)
  into new.forma_cobranca, new.sinal_percentual, new.restante_em
  from public.negocios n
  where n.id = new.negocio_id;
  return new;
end;
$$;

create trigger reservas_herda_cobranca
  before insert on public.reservas
  for each row execute function privado.reserva_herda_cobranca();

-- "Avisei o tutor": registra que a cobrança foi feita.
alter table public.cobrancas add column tutor_avisado_em timestamptz;

-- A view lista c.*, então precisa ser recriada para mostrar a coluna nova.
create or replace view public.cobrancas_situacao
with (security_invoker = true)
as
select
  c.id,
  c.negocio_id,
  c.tutor_id,
  c.reserva_id,
  c.pacote_id,
  c.tipo,
  c.descricao,
  c.valor,
  c.vencimento,
  c.cancelada_em,
  c.criado_em,
  c.atualizado_em,
  coalesce(p.pago, 0)::numeric(10, 2) as valor_pago,
  (c.valor - coalesce(p.pago, 0))::numeric(10, 2) as valor_aberto,
  case
    when c.cancelada_em is not null then 'cancelada'
    when coalesce(p.pago, 0) >= c.valor then 'paga'
    when c.vencimento < (now() at time zone 'America/Sao_Paulo')::date then 'atrasada'
    else 'pendente'
  end as situacao,
  c.tutor_avisado_em
from public.cobrancas c
left join (
  select cobranca_id, sum(valor) as pago
  from public.pagamentos
  group by cobranca_id
) p on p.cobranca_id = c.id;

-- Preços --------------------------------------------------------------------

-- Diária para `quantidade` cães da mesma família. Procura a faixa exata; sem
-- ela, usa a maior faixa abaixo mais o valor de cada cão extra. Na alta
-- temporada, sem preço próprio, vale o preço normal.
create function privado.preco_diaria(servico uuid, alta boolean, quantidade integer)
returns numeric
language plpgsql
stable
set search_path = ''
as $$
declare
  tabela boolean;
  valor_exato numeric;
  maior_faixa integer;
  valor_maior_faixa numeric;
  valor_extra numeric;
begin
  foreach tabela in array case when alta then array[true, false] else array[false] end loop
    select p.valor into valor_exato
    from public.precos p
    where p.servico_id = preco_diaria.servico and p.tipo = 'faixa'
      and p.alta_temporada = tabela and p.caes = quantidade;
    if found then
      return valor_exato;
    end if;

    select p.caes, p.valor into maior_faixa, valor_maior_faixa
    from public.precos p
    where p.servico_id = preco_diaria.servico and p.tipo = 'faixa'
      and p.alta_temporada = tabela and p.caes < quantidade
    order by p.caes desc
    limit 1;
    if found then
      select p.valor into valor_extra
      from public.precos p
      where p.servico_id = preco_diaria.servico and p.tipo = 'cao_extra' and p.alta_temporada = tabela;
      if found then
        return valor_maior_faixa + (quantidade - maior_faixa) * valor_extra;
      end if;
    end if;
  end loop;

  raise exception 'Cadastre o preço da diária de % para % %.',
    (select s.nome from public.servicos s where s.id = preco_diaria.servico),
    quantidade, case when quantidade = 1 then 'cão' else 'cães' end
    using hint = 'sem_preco';
end;
$$;

-- Valor por dia de um cão especial.
create function privado.preco_especial(servico uuid, alta boolean)
returns numeric
language plpgsql
stable
set search_path = ''
as $$
declare
  valor_especial numeric;
begin
  select p.valor into valor_especial
  from public.precos p
  where p.servico_id = preco_especial.servico and p.tipo = 'especial'
    and p.alta_temporada in (alta, false)
  order by p.alta_temporada desc
  limit 1;
  if found then
    return valor_especial;
  end if;
  raise exception 'Cadastre o preço do cão especial em %.',
    (select s.nome from public.servicos s where s.id = preco_especial.servico)
    using hint = 'sem_preco';
end;
$$;

-- Preço por vez de um adicional.
create function privado.preco_adicional(servico uuid)
returns numeric
language plpgsql
stable
set search_path = ''
as $$
declare
  valor_adicional numeric;
begin
  select p.valor into valor_adicional
  from public.precos p
  where p.servico_id = preco_adicional.servico and p.tipo = 'fixo' and not p.alta_temporada;
  if found then
    return valor_adicional;
  end if;
  raise exception 'Cadastre o preço de %.',
    (select s.nome from public.servicos s where s.id = preco_adicional.servico)
    using hint = 'sem_preco';
end;
$$;

revoke execute on function privado.preco_diaria(uuid, boolean, integer) from public, anon;
revoke execute on function privado.preco_especial(uuid, boolean) from public, anon;
revoke execute on function privado.preco_adicional(uuid) from public, anon;
grant execute on function privado.preco_diaria(uuid, boolean, integer) to authenticated;
grant execute on function privado.preco_especial(uuid, boolean) to authenticated;
grant execute on function privado.preco_adicional(uuid) to authenticated;

-- Orçamento -----------------------------------------------------------------

-- Calcula o valor de uma estadia (hospedagem ou creche) sem gravar nada.
-- `adicionais` lista um id por vez que o adicional é feito (ex.: dois
-- translados = o id do translado duas vezes).
-- Devolve: diarias, dias [{dia, alta_temporada, valor}], valor_diarias,
-- adicionais [{servico_id, nome, valor}], valor_adicionais e total.
create function public.calcular_orcamento(
  servico_id uuid,
  caes uuid[],
  entrada timestamptz,
  saida timestamptz,
  adicionais uuid[] default '{}'
)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
declare
  servico record;
  negocio record;
  total_caes integer := coalesce(cardinality(calcular_orcamento.caes), 0);
  encontrados integer;
  especiais integer;
  na_faixa integer;
  dias date[];
  dia date;
  alta boolean;
  valor_dia numeric(10, 2);
  lista_dias jsonb := '[]';
  valor_diarias numeric(10, 2) := 0;
  adicional record;
  valor_adicional numeric(10, 2);
  lista_adicionais jsonb := '[]';
  valor_adicionais numeric(10, 2) := 0;
begin
  if calcular_orcamento.saida <= calcular_orcamento.entrada then
    raise exception 'A saída precisa ser depois da entrada.';
  end if;
  if total_caes = 0 then
    raise exception 'Escolha pelo menos um cão.';
  end if;
  if total_caes <> (select count(distinct c) from unnest(calcular_orcamento.caes) as c) then
    raise exception 'O mesmo cão foi escolhido duas vezes.';
  end if;

  select s.negocio_id, s.nome, s.modalidade into servico
  from public.servicos s
  where s.id = calcular_orcamento.servico_id;
  if not found then
    raise exception 'Serviço não encontrado.';
  end if;
  if servico.modalidade not in ('estadia', 'diaria') then
    raise exception 'O cálculo de % ainda não está disponível.', servico.nome;
  end if;

  select n.horario_corte, n.cobranca_especial into negocio
  from public.negocios n
  where n.id = servico.negocio_id;

  select count(*), count(*) filter (where c.especial) into encontrados, especiais
  from public.caes c
  where c.id = any (calcular_orcamento.caes) and c.negocio_id = servico.negocio_id;
  if encontrados <> total_caes then
    raise exception 'Algum dos cães não foi encontrado.';
  end if;

  na_faixa := case when negocio.cobranca_especial = 'valor_extra' then total_caes else total_caes - especiais end;

  -- Uma estadia curta que não pega nenhuma janela de vaga (ex.: creche que
  -- termina antes do horário de corte) conta como um dia.
  select coalesce(
    array_agg(d order by d),
    array[(calcular_orcamento.entrada at time zone 'America/Sao_Paulo')::date]
  ) into dias
  from privado.dias_ocupados(calcular_orcamento.entrada, calcular_orcamento.saida, negocio.horario_corte) as d;

  foreach dia in array dias loop
    alta := exists (
      select 1 from public.temporadas t
      where t.negocio_id = servico.negocio_id and dia between t.inicio and t.fim
    );
    valor_dia := 0;
    if na_faixa > 0 then
      valor_dia := privado.preco_diaria(calcular_orcamento.servico_id, alta, na_faixa);
    end if;
    if especiais > 0 then
      valor_dia := valor_dia + especiais * privado.preco_especial(calcular_orcamento.servico_id, alta);
    end if;
    lista_dias := lista_dias || jsonb_build_object('dia', dia, 'alta_temporada', alta, 'valor', valor_dia);
    valor_diarias := valor_diarias + valor_dia;
  end loop;

  for adicional in
    select a.id, s.nome, s.modalidade,
           exists (
             select 1 from public.servico_adicionais sa
             where sa.servico_id = calcular_orcamento.servico_id and sa.adicional_id = a.id
           ) as aceito
    from unnest(calcular_orcamento.adicionais) with ordinality as a (id, ordem)
    left join public.servicos s on s.id = a.id
    order by a.ordem
  loop
    if adicional.nome is null or adicional.modalidade <> 'adicional' then
      raise exception 'Adicional não encontrado.';
    end if;
    if not adicional.aceito then
      raise exception '% não é oferecido em %.', adicional.nome, servico.nome;
    end if;
    valor_adicional := privado.preco_adicional(adicional.id);
    lista_adicionais := lista_adicionais
      || jsonb_build_object('servico_id', adicional.id, 'nome', adicional.nome, 'valor', valor_adicional);
    valor_adicionais := valor_adicionais + valor_adicional;
  end loop;

  return jsonb_build_object(
    'diarias', cardinality(dias),
    'dias', lista_dias,
    'valor_diarias', valor_diarias,
    'adicionais', lista_adicionais,
    'valor_adicionais', valor_adicionais,
    'total', valor_diarias + valor_adicionais
  );
end;
$$;

revoke execute on function public.calcular_orcamento(uuid, uuid[], timestamptz, timestamptz, uuid[]) from public, anon;
grant execute on function public.calcular_orcamento(uuid, uuid[], timestamptz, timestamptz, uuid[]) to authenticated;

-- Vagas e cobranças -----------------------------------------------------------

-- Lança erro (hint 'sem_vaga') se algum dia da estadia passar da capacidade.
-- Um cão que já está em outra reserva no mesmo dia conta uma vez só.
create function privado.conferir_vagas(
  negocio uuid,
  caes uuid[],
  entrada timestamptz,
  saida timestamptz,
  ignorar_reserva uuid default null
)
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  capacidade integer;
  corte time;
  dia date;
  ocupadas integer;
begin
  select n.capacidade, n.horario_corte into capacidade, corte
  from public.negocios n
  where n.id = conferir_vagas.negocio;

  for dia in select d from privado.dias_ocupados(conferir_vagas.entrada, conferir_vagas.saida, corte) as d loop
    select count(distinct rc.cao_id) into ocupadas
    from public.reservas r
    join public.servicos s on s.id = r.servico_id
    join public.reserva_caes rc on rc.reserva_id = r.id
    where r.negocio_id = conferir_vagas.negocio
      and r.etapa in ('confirmada', 'em_andamento', 'finalizada')
      and s.ocupa_vaga
      and r.id is distinct from conferir_vagas.ignorar_reserva
      and rc.cao_id <> all (conferir_vagas.caes)
      and r.entrada < ((dia + 1)::timestamp at time zone 'America/Sao_Paulo')
      and r.saida > ((dia + corte) at time zone 'America/Sao_Paulo');

    if ocupadas + cardinality(conferir_vagas.caes) > capacidade then
      raise exception 'Sem vaga em %: % de % vagas já ocupadas.', to_char(dia, 'DD/MM'), ocupadas, capacidade
        using hint = 'sem_vaga';
    end if;
  end loop;
end;
$$;

-- Cria as cobranças de uma reserva confirmada conforme a forma de cobrança
-- dela. Não faz nada se a reserva já tem cobranças ou não tem valor.
create function privado.gerar_cobrancas(reserva uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  r public.reservas;
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  dia_entrada date;
  dia_saida date;
  total numeric(10, 2);
  sinal numeric(10, 2);
begin
  select * into r from public.reservas where id = gerar_cobrancas.reserva;
  if not found then
    raise exception 'Reserva não encontrada.';
  end if;
  if exists (select 1 from public.cobrancas c where c.reserva_id = r.id and c.cancelada_em is null) then
    return;
  end if;

  total := coalesce(r.valor_final, 0);
  if total <= 0 then
    return;
  end if;
  dia_entrada := (r.entrada at time zone 'America/Sao_Paulo')::date;
  dia_saida := (r.saida at time zone 'America/Sao_Paulo')::date;

  case r.forma_cobranca
    when 'sinal_e_restante' then
      sinal := round(total * r.sinal_percentual / 100, 2);
      if sinal > 0 then
        insert into public.cobrancas (negocio_id, tutor_id, reserva_id, tipo, valor, vencimento)
        values (r.negocio_id, r.tutor_id, r.id, 'sinal', sinal, least(hoje, dia_entrada));
      end if;
      if total - sinal > 0 then
        insert into public.cobrancas (negocio_id, tutor_id, reserva_id, tipo, valor, vencimento)
        values (
          r.negocio_id, r.tutor_id, r.id, 'restante', total - sinal,
          case r.restante_em when 'entrada' then dia_entrada else dia_saida end
        );
      end if;
    when 'na_entrada' then
      insert into public.cobrancas (negocio_id, tutor_id, reserva_id, tipo, valor, vencimento)
      values (r.negocio_id, r.tutor_id, r.id, 'integral', total, dia_entrada);
    when 'na_saida' then
      insert into public.cobrancas (negocio_id, tutor_id, reserva_id, tipo, valor, vencimento)
      values (r.negocio_id, r.tutor_id, r.id, 'integral', total, dia_saida);
  end case;
end;
$$;

revoke execute on function privado.conferir_vagas(uuid, uuid[], timestamptz, timestamptz, uuid) from public, anon;
revoke execute on function privado.gerar_cobrancas(uuid) from public, anon;
grant execute on function privado.conferir_vagas(uuid, uuid[], timestamptz, timestamptz, uuid) to authenticated;
grant execute on function privado.gerar_cobrancas(uuid) to authenticated;

-- Reservas --------------------------------------------------------------------

-- Cria uma reserva de hospedagem ou creche de uma vez: reserva, cães,
-- adicionais e, se confirmada, as cobranças. Confere as vagas, a não ser que
-- `ignorar_lotacao` seja true. Sem `valor_final`, usa o calculado menos o
-- desconto. Sem forma de cobrança, herda a do negócio.
create function public.criar_reserva(
  tutor_id uuid,
  servico_id uuid,
  caes uuid[],
  entrada timestamptz,
  saida timestamptz,
  adicionais uuid[] default '{}',
  desconto numeric default 0,
  valor_final numeric default null,
  etapa public.etapa_reserva default 'confirmada',
  forma_cobranca public.forma_cobranca default null,
  sinal_percentual numeric default null,
  restante_em public.momento_estadia default null,
  observacoes text default null,
  ignorar_lotacao boolean default false
)
returns uuid
language plpgsql
set search_path = ''
as $$
#variable_conflict use_column
declare
  orcamento jsonb;
  negocio uuid;
  ocupa_vaga boolean;
  nova_reserva uuid;
begin
  if criar_reserva.etapa not in ('orcamento', 'confirmada') then
    raise exception 'Uma reserva nova começa como orçamento ou confirmada.';
  end if;
  if coalesce(criar_reserva.desconto, 0) < 0 then
    raise exception 'O desconto não pode ser negativo.';
  end if;

  orcamento := public.calcular_orcamento(
    criar_reserva.servico_id, criar_reserva.caes, criar_reserva.entrada, criar_reserva.saida, criar_reserva.adicionais
  );

  select s.negocio_id, s.ocupa_vaga into negocio, ocupa_vaga
  from public.servicos s
  where s.id = criar_reserva.servico_id;

  if (
    select count(*) from public.cao_tutores ct
    where ct.tutor_id = criar_reserva.tutor_id and ct.cao_id = any (criar_reserva.caes)
  ) <> cardinality(criar_reserva.caes) then
    raise exception 'Todos os cães precisam ser do tutor da reserva.';
  end if;

  -- Uma reserva por vez em cada negócio, para duas pessoas não ocuparem a
  -- mesma última vaga.
  perform pg_advisory_xact_lock(hashtextextended(negocio::text, 0));

  if criar_reserva.etapa = 'confirmada' and ocupa_vaga and not criar_reserva.ignorar_lotacao then
    perform privado.conferir_vagas(negocio, criar_reserva.caes, criar_reserva.entrada, criar_reserva.saida);
  end if;

  insert into public.reservas (
    negocio_id, tutor_id, servico_id, entrada, saida, etapa,
    valor_calculado, desconto, valor_final,
    forma_cobranca, sinal_percentual, restante_em, observacoes
  )
  values (
    negocio, criar_reserva.tutor_id, criar_reserva.servico_id, criar_reserva.entrada, criar_reserva.saida,
    criar_reserva.etapa,
    (orcamento ->> 'total')::numeric,
    coalesce(criar_reserva.desconto, 0),
    coalesce(criar_reserva.valor_final, greatest((orcamento ->> 'total')::numeric - coalesce(criar_reserva.desconto, 0), 0)),
    criar_reserva.forma_cobranca, criar_reserva.sinal_percentual, criar_reserva.restante_em, criar_reserva.observacoes
  )
  returning id into nova_reserva;

  insert into public.reserva_caes (negocio_id, reserva_id, cao_id)
  select negocio, nova_reserva, c
  from unnest(criar_reserva.caes) as c;

  insert into public.adicionais_reserva (negocio_id, reserva_id, servico_id, valor)
  select negocio, nova_reserva, (a ->> 'servico_id')::uuid, (a ->> 'valor')::numeric
  from jsonb_array_elements(orcamento -> 'adicionais') as a;

  if criar_reserva.etapa = 'confirmada' then
    perform privado.gerar_cobrancas(nova_reserva);
  end if;

  return nova_reserva;
end;
$$;

revoke execute on function public.criar_reserva(
  uuid, uuid, uuid[], timestamptz, timestamptz, uuid[], numeric, numeric, public.etapa_reserva,
  public.forma_cobranca, numeric, public.momento_estadia, text, boolean
) from public, anon;
grant execute on function public.criar_reserva(
  uuid, uuid, uuid[], timestamptz, timestamptz, uuid[], numeric, numeric, public.etapa_reserva,
  public.forma_cobranca, numeric, public.momento_estadia, text, boolean
) to authenticated;

-- Transforma um orçamento em reserva confirmada: confere as vagas e cria as
-- cobranças.
create function public.confirmar_reserva(reserva_id uuid, ignorar_lotacao boolean default false)
returns void
language plpgsql
set search_path = ''
as $$
#variable_conflict use_column
declare
  r public.reservas;
  ocupa_vaga boolean;
begin
  select * into r from public.reservas where id = confirmar_reserva.reserva_id for update;
  if not found then
    raise exception 'Reserva não encontrada.';
  end if;
  if r.etapa <> 'orcamento' then
    raise exception 'Só um orçamento pode ser confirmado.';
  end if;

  select s.ocupa_vaga into ocupa_vaga from public.servicos s where s.id = r.servico_id;

  perform pg_advisory_xact_lock(hashtextextended(r.negocio_id::text, 0));

  if ocupa_vaga and not confirmar_reserva.ignorar_lotacao then
    perform privado.conferir_vagas(
      r.negocio_id,
      array(select rc.cao_id from public.reserva_caes rc where rc.reserva_id = r.id),
      r.entrada, r.saida, r.id
    );
  end if;

  update public.reservas set etapa = 'confirmada' where id = r.id;
  perform privado.gerar_cobrancas(r.id);
end;
$$;

revoke execute on function public.confirmar_reserva(uuid, boolean) from public, anon;
grant execute on function public.confirmar_reserva(uuid, boolean) to authenticated;

-- Pagamentos ------------------------------------------------------------------

-- Registra um pagamento ("Recebi"). Sem `valor`, quita o que falta. Não
-- aceita pagar mais do que está em aberto.
create function public.registrar_pagamento(
  cobranca_id uuid,
  forma public.forma_pagamento,
  valor numeric default null,
  pago_em timestamptz default now(),
  observacoes text default null
)
returns uuid
language plpgsql
set search_path = ''
as $$
#variable_conflict use_column
declare
  cobranca public.cobrancas;
  em_aberto numeric(10, 2);
  valor_pago numeric(10, 2);
  novo_pagamento uuid;
begin
  -- A trava na cobrança impede dois pagamentos simultâneos passarem do total.
  select * into cobranca from public.cobrancas where id = registrar_pagamento.cobranca_id for update;
  if not found then
    raise exception 'Cobrança não encontrada.';
  end if;
  if cobranca.cancelada_em is not null then
    raise exception 'Essa cobrança foi cancelada.';
  end if;

  select cs.valor_aberto into em_aberto from public.cobrancas_situacao cs where cs.id = cobranca.id;
  if em_aberto <= 0 then
    raise exception 'Essa cobrança já está paga.';
  end if;

  valor_pago := coalesce(registrar_pagamento.valor, em_aberto);
  if valor_pago <= 0 then
    raise exception 'O valor precisa ser maior que zero.';
  end if;
  if valor_pago > em_aberto then
    raise exception 'O valor passa do que falta pagar (R$ %).', replace(em_aberto::text, '.', ',');
  end if;

  insert into public.pagamentos (negocio_id, cobranca_id, valor, forma, pago_em, observacoes)
  values (
    cobranca.negocio_id, cobranca.id, valor_pago, registrar_pagamento.forma,
    coalesce(registrar_pagamento.pago_em, now()), registrar_pagamento.observacoes
  )
  returning id into novo_pagamento;

  return novo_pagamento;
end;
$$;

revoke execute on function public.registrar_pagamento(uuid, public.forma_pagamento, numeric, timestamptz, text) from public, anon;
grant execute on function public.registrar_pagamento(uuid, public.forma_pagamento, numeric, timestamptz, text) to authenticated;
