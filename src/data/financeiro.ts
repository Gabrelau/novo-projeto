import { lerDia } from '@/lib/datas';
import type { Enums } from '@/lib/database.types';
import { rotuloFormaPagamento, rotuloTipoCobranca } from '@/lib/formato';
import { supabase } from '@/lib/supabase';

type Origem = {
  tipo: Enums<'tipo_cobranca'> | null;
  descricao: string | null;
  reservas: { servicos: { nome: string } } | null;
  pacotes?: { servicos: { nome: string } } | null;
};

const servicoDa = (origem: Origem) =>
  origem.reservas?.servicos.nome ?? origem.pacotes?.servicos.nome ?? null;

/** A descrição digitada, ou "Sinal · Hospedagem" montado do tipo e do serviço. */
function descrever(origem: Origem) {
  if (origem.descricao?.trim()) return origem.descricao.trim();
  const tipo = origem.tipo ? rotuloTipoCobranca[origem.tipo] : 'Cobrança';
  const servico = servicoDa(origem);
  return servico ? `${tipo} · ${servico}` : tipo;
}

export type CobrancaAberta = {
  id: string;
  tutor: string;
  descricao: string;
  /** O que falta pagar. */
  valor: number;
  vencimento: Date;
  atrasada: boolean;
  reservaId: string | null;
};

/** Cobranças com valor em aberto, da que vence primeiro para a última. */
export async function buscarCobrancasAbertas(negocioId: string): Promise<CobrancaAberta[]> {
  const { data, error } = await supabase
    .from('cobrancas_situacao')
    .select('id, tipo, descricao, valor_aberto, vencimento, situacao, reserva_id, tutores(nome), reservas(servicos(nome))')
    .eq('negocio_id', negocioId)
    .in('situacao', ['pendente', 'atrasada'])
    .order('vencimento');
  if (error) throw error;

  return data.map((cobranca) => ({
    // As colunas da view vêm como opcionais nos tipos, mas id e vencimento
    // existem sempre: são da tabela cobrancas.
    id: cobranca.id!,
    tutor: cobranca.tutores?.nome ?? '',
    descricao: descrever(cobranca),
    valor: cobranca.valor_aberto ?? 0,
    vencimento: lerDia(cobranca.vencimento!),
    atrasada: cobranca.situacao === 'atrasada',
    reservaId: cobranca.reserva_id,
  }));
}

export type Pagamento = {
  id: string;
  tutor: string;
  descricao: string;
  /** Serviço da reserva ou do pacote; null nas cobranças avulsas. */
  servico: string | null;
  valor: number;
  forma: string;
  pagoEm: Date;
};

const CAMPOS_PAGAMENTO =
  'id, valor, forma, pago_em, cobrancas(tipo, descricao, tutores(nome), reservas(servicos(nome)), pacotes(servicos(nome)))' as const;

type PagamentoDoBanco = {
  id: string;
  valor: number;
  forma: Enums<'forma_pagamento'>;
  pago_em: string;
  cobrancas: Origem & { tutores: { nome: string } };
};

function lerPagamento(pagamento: PagamentoDoBanco): Pagamento {
  return {
    id: pagamento.id,
    tutor: pagamento.cobrancas.tutores.nome,
    descricao: descrever(pagamento.cobrancas),
    servico: servicoDa(pagamento.cobrancas),
    valor: pagamento.valor,
    forma: rotuloFormaPagamento[pagamento.forma],
    pagoEm: new Date(pagamento.pago_em),
  };
}

/** Pagamentos recebidos entre `de` (inclusive) e `ate` (exclusive). */
export async function buscarPagamentos(negocioId: string, de: Date, ate: Date): Promise<Pagamento[]> {
  const { data, error } = await supabase
    .from('pagamentos')
    .select(CAMPOS_PAGAMENTO)
    .eq('negocio_id', negocioId)
    .gte('pago_em', de.toISOString())
    .lt('pago_em', ate.toISOString())
    .order('pago_em', { ascending: false });
  if (error) throw error;
  return data.map(lerPagamento);
}

export async function buscarUltimosPagamentos(negocioId: string, quantidade: number): Promise<Pagamento[]> {
  const { data, error } = await supabase
    .from('pagamentos')
    .select(CAMPOS_PAGAMENTO)
    .eq('negocio_id', negocioId)
    .order('pago_em', { ascending: false })
    .limit(quantidade);
  if (error) throw error;
  return data.map(lerPagamento);
}

/** "Recebi": registra um pagamento. Sem `valor`, quita o que falta. */
export async function registrarPagamento(cobrancaId: string, forma: Enums<'forma_pagamento'>, valor?: number) {
  const { error } = await supabase.rpc('registrar_pagamento', {
    cobranca_id: cobrancaId,
    forma,
    ...(valor !== undefined ? { valor } : {}),
  });
  if (error) throw error;
}

/** "Avisei o tutor": registra quando a cobrança foi feita. */
export async function marcarTutorAvisado(cobrancaId: string) {
  const { error } = await supabase
    .from('cobrancas')
    .update({ tutor_avisado_em: new Date().toISOString() })
    .eq('id', cobrancaId);
  if (error) throw error;
}
