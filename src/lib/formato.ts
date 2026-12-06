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

/** Telefone com DDD no formato (61) 99812-4410, a partir do que foi digitado. */
export function formatarTelefone(texto: string) {
  const digitos = texto.replace(/\D/g, '').slice(0, 11);
  if (!digitos) return '';
  if (digitos.length <= 2) return `(${digitos}`;
  const ddd = digitos.slice(0, 2);
  const numero = digitos.slice(2);
  // Celular tem 9 dígitos (99812-4410); fixo, 8 (3812-4410).
  const corte = numero.length > 8 ? 5 : 4;
  if (numero.length <= corte) return `(${ddd}) ${numero}`;
  return `(${ddd}) ${numero.slice(0, corte)}-${numero.slice(corte)}`;
}

/**
 * Lê horários digitados como "8, 20h" ou "08:00; 20:30" e devolve ["08:00", "20:00"]
 * em ordem. Devolve null se algum não for um horário válido.
 */
export function lerHorarios(texto: string): string[] | null {
  const partes = texto.split(/[,;\s]+/).filter(Boolean);
  const horarios: string[] = [];
  for (const parte of partes) {
    const achado = /^(\d{1,2})(?:[:h](\d{2})?)?$/i.exec(parte);
    if (!achado) return null;
    const horas = Number(achado[1]);
    const minutos = Number(achado[2] ?? 0);
    if (horas > 23 || minutos > 59) return null;
    horarios.push(`${String(horas).padStart(2, '0')}:${String(minutos).padStart(2, '0')}`);
  }
  return [...new Set(horarios)].sort();
}

/** "1 pet", "2 pets". */
export const plural = (quantidade: number, singular: string, pluralDe = `${singular}s`) =>
  `${quantidade} ${quantidade === 1 ? singular : pluralDe}`;
