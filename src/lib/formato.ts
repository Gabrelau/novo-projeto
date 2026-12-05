import type { Enums } from '@/lib/database.types';

export const brl = (valor: number) =>
  valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2 });

export const rotuloPorte: Record<Enums<'porte'>, string> = {
  pequeno: 'Pequeno',
  medio: 'Médio',
  grande: 'Grande',
};

export const rotuloModalidade: Record<Enums<'modalidade'>, string> = {
  estadia: 'Estadia',
  diaria: 'Diária',
  sessao: 'Sessão',
  adicional: 'Adicional',
};

export const rotuloTipoCobranca: Record<Enums<'tipo_cobranca'>, string> = {
  integral: 'Pagamento',
  sinal: 'Sinal',
  restante: 'Restante',
  avulsa: 'Cobrança',
};

export const rotuloFormaPagamento: Record<Enums<'forma_pagamento'>, string> = {
  pix: 'Pix',
  dinheiro: 'Dinheiro',
};

/** "1 pet", "2 pets". */
export const plural = (quantidade: number, singular: string, pluralDe = `${singular}s`) =>
  `${quantidade} ${quantidade === 1 ? singular : pluralDe}`;
