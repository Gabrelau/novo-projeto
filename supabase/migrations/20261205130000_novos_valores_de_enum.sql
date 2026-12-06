-- Valores novos em tipos que já existem. Ficam numa migration separada porque
-- um valor novo de enum só pode ser usado depois que a transação que o criou
-- termina.

-- Preço fixo por vez, usado pelos adicionais (banho, tosa, translado).
alter type public.tipo_preco add value if not exists 'fixo';

-- Passeio da rotina do dia, ao lado de refeição e remédio.
alter type public.tipo_tarefa add value if not exists 'passeio';
