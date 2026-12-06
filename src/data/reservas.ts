import { CAMPOS_PET, lerPet, type Pet } from '@/data/pets';
import { diaISO, janelaDaVaga } from '@/lib/datas';
import type { Enums } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

/** Orçamentos e canceladas não ocupam vaga. */
const ETAPAS_COM_VAGA: Enums<'etapa_reserva'>[] = ['confirmada', 'em_andamento', 'finalizada'];

export type CaoNaReserva = Pet & {
  /** Pertences ainda não devolvidos. */
  pertences: number;
};

export type Reserva = {
  id: string;
  entrada: Date;
  saida: Date;
  tutor: { id: string; nome: string };
  servico: string;
  ocupaVaga: boolean;
  caes: CaoNaReserva[];
};

/** Reservas confirmadas que passam por algum momento entre `de` e `ate`. */
export async function buscarReservas(negocioId: string, de: Date, ate: Date): Promise<Reserva[]> {
  const { data, error } = await supabase
    .from('reservas')
    .select(
      `id, entrada, saida, tutores(id, nome), servicos(nome, ocupa_vaga),
       reserva_caes(caes(${CAMPOS_PET}), pertences(quantidade, devolvido_em))`,
    )
    .eq('negocio_id', negocioId)
    .in('etapa', ETAPAS_COM_VAGA)
    .lt('entrada', ate.toISOString())
    .gt('saida', de.toISOString())
    .order('entrada');
  if (error) throw error;

  return data.map((reserva) => ({
    id: reserva.id,
    entrada: new Date(reserva.entrada),
    saida: new Date(reserva.saida),
    tutor: reserva.tutores,
    servico: reserva.servicos.nome,
    ocupaVaga: reserva.servicos.ocupa_vaga,
    caes: reserva.reserva_caes.map((item) => ({
      ...lerPet(item.caes),
      pertences: item.pertences
        .filter((pertence) => !pertence.devolvido_em)
        .reduce((soma, pertence) => soma + pertence.quantidade, 0),
    })),
  }));
}

/** A reserva ocupa vaga no dia? Ver `janelaDaVaga`. */
export function ocupaVagaNoDia(reserva: Reserva, dia: Date, horarioCorte: string) {
  if (!reserva.ocupaVaga) return false;
  const { inicio, fim } = janelaDaVaga(dia, horarioCorte);
  return reserva.entrada < fim && reserva.saida > inicio;
}

/** Famílias (tutor e seus cães) que ocupam vaga no dia, e o total de cães. */
export function hospedesDoDia(reservas: Reserva[], dia: Date, horarioCorte: string) {
  const porTutor = new Map<string, { tutor: Reserva['tutor']; caes: Map<string, CaoNaReserva> }>();
  for (const reserva of reservas) {
    if (!ocupaVagaNoDia(reserva, dia, horarioCorte)) continue;
    const familia = porTutor.get(reserva.tutor.id) ?? { tutor: reserva.tutor, caes: new Map() };
    // O mesmo cão em duas reservas do dia (saída e nova entrada) conta uma vez.
    for (const cao of reserva.caes) familia.caes.set(cao.id, cao);
    porTutor.set(reserva.tutor.id, familia);
  }
  const familias = [...porTutor.values()]
    .map(({ tutor, caes }) => ({ tutor, caes: [...caes.values()] }))
    .sort((a, b) => a.tutor.nome.localeCompare(b.tutor.nome, 'pt-BR'));
  return { familias, total: familias.reduce((soma, f) => soma + f.caes.length, 0) };
}

export type Temporada = { nome: string; inicio: string; fim: string };

/** Períodos de alta temporada que tocam o intervalo de dias (inclusive). */
export async function buscarTemporadas(negocioId: string, de: Date, ate: Date): Promise<Temporada[]> {
  const { data, error } = await supabase
    .from('temporadas')
    .select('nome, inicio, fim')
    .eq('negocio_id', negocioId)
    .lte('inicio', diaISO(ate))
    .gte('fim', diaISO(de))
    .order('inicio');
  if (error) throw error;
  return data;
}

export type TemporadaSalva = Temporada & { id: string };

/** Períodos de alta temporada que ainda não acabaram, do mais próximo ao mais distante. */
export async function buscarTemporadasFuturas(negocioId: string): Promise<TemporadaSalva[]> {
  const { data, error } = await supabase
    .from('temporadas')
    .select('id, nome, inicio, fim')
    .eq('negocio_id', negocioId)
    .gte('fim', diaISO(new Date()))
    .order('inicio');
  if (error) throw error;
  return data;
}

export async function criarTemporada(negocioId: string, nome: string, inicio: Date, fim: Date) {
  const { error } = await supabase
    .from('temporadas')
    .insert({ negocio_id: negocioId, nome: nome.trim(), inicio: diaISO(inicio), fim: diaISO(fim) });
  if (error) throw error;
}

export async function apagarTemporada(id: string) {
  const { error } = await supabase.from('temporadas').delete().eq('id', id);
  if (error) throw error;
}

export function ehAltaTemporada(temporadas: Temporada[], dia: Date) {
  const iso = diaISO(dia);
  return temporadas.some((t) => t.inicio <= iso && iso <= t.fim);
}

export type PedidoDeEspera = { entrada: Date; saida: Date };

/** Pedidos da lista de espera ainda aguardando vaga no intervalo. */
export async function buscarListaDeEspera(negocioId: string, de: Date, ate: Date): Promise<PedidoDeEspera[]> {
  const { data, error } = await supabase
    .from('lista_espera')
    .select('entrada, saida')
    .eq('negocio_id', negocioId)
    .eq('situacao', 'aguardando')
    .lt('entrada', ate.toISOString())
    .gt('saida', de.toISOString());
  if (error) throw error;
  return data.map((pedido) => ({ entrada: new Date(pedido.entrada), saida: new Date(pedido.saida) }));
}

export function esperaNoDia(pedidos: PedidoDeEspera[], dia: Date, horarioCorte: string) {
  const { inicio, fim } = janelaDaVaga(dia, horarioCorte);
  return pedidos.filter((pedido) => pedido.entrada < fim && pedido.saida > inicio).length;
}
