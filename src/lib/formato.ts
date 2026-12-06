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

/** Valor em reais digitado só com números: "12000" vira "120,00". Vazio continua vazio. */
export function mascaraDinheiro(texto: string) {
  const digitos = texto.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 9);
  if (!digitos) return '';
  return (Number(digitos) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** "1.234,50" vira 1234.5; vazio vira null. */
export function lerDinheiro(texto: string): number | null {
  const limpo = texto.replace(/\./g, '').replace(',', '.').trim();
  if (!limpo) return null;
  const valor = Number(limpo);
  return Number.isFinite(valor) ? valor : null;
}

/** 1234.5 vira "1.234,50", para preencher um campo de dinheiro. */
export const dinheiroParaCampo = (valor: number) =>
  valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Horário digitado só com números: "1430" vira "14:30". */
export function mascaraHora(texto: string) {
  const d = texto.replace(/\D/g, '').slice(0, 4);
  return d.length <= 2 ? d : `${d.slice(0, 2)}:${d.slice(2)}`;
}

/** Data e "14:30" viram o momento; null se o horário não for válido. */
export function juntarDataEHora(data: Date, hora: string): Date | null {
  const achado = /^(\d{2}):(\d{2})$/.exec(hora.trim());
  if (!achado) return null;
  const [horas, minutos] = [Number(achado[1]), Number(achado[2])];
  if (horas > 23 || minutos > 59) return null;
  return new Date(data.getFullYear(), data.getMonth(), data.getDate(), horas, minutos);
}

/** Data como "10/12/2026", para preencher um campo de data. */
export const dataParaCampo = (data: Date) =>
  data.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });

/** "1 pet", "2 pets". */
export const plural = (quantidade: number, singular: string, pluralDe = `${singular}s`) =>
  `${quantidade} ${quantidade === 1 ? singular : pluralDe}`;

export const rotuloEtapa: Record<Enums<'etapa_reserva'>, string> = {
  orcamento: 'Orçamento',
  confirmada: 'Confirmada',
  em_andamento: 'Hospedado',
  finalizada: 'Finalizada',
  cancelada: 'Cancelada',
};
