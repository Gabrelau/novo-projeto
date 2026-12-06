import { CAMPOS_PET, lerPet, type Pet } from '@/data/pets';
import { diaISO, janelaDaVaga, lerDia } from '@/lib/datas';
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

/**
 * Reservas que passam por algum momento do dia (de meia-noite a meia-noite),
 * para a lista da agenda: inclui quem só entra ou só sai naquele dia.
 */
export function reservasNoDia(reservas: Reserva[], dia: Date) {
  const inicio = new Date(dia.getFullYear(), dia.getMonth(), dia.getDate());
  const fim = new Date(dia.getFullYear(), dia.getMonth(), dia.getDate() + 1);
  return reservas.filter((r) => r.entrada < fim && r.saida > inicio);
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

export type Orcamento = {
  diarias: number;
  dias: { dia: string; alta_temporada: boolean; valor: number }[];
  valor_diarias: number;
  adicionais: { servico_id: string; nome: string; valor: number }[];
  valor_adicionais: number;
  total: number;
};

export type PedidoDeReserva = {
  tutorId: string;
  servicoId: string;
  caes: string[];
  entrada: Date;
  saida: Date;
  /** Um id por vez que o adicional é feito (dois translados = o id duas vezes). */
  adicionais: string[];
};

/** Valor da estadia, dia a dia, sem gravar nada. */
export async function calcularOrcamento(pedido: Omit<PedidoDeReserva, 'tutorId'>): Promise<Orcamento> {
  const { data, error } = await supabase.rpc('calcular_orcamento', {
    servico_id: pedido.servicoId,
    caes: pedido.caes,
    entrada: pedido.entrada.toISOString(),
    saida: pedido.saida.toISOString(),
    adicionais: pedido.adicionais,
  });
  if (error) throw error;
  return data as unknown as Orcamento;
}

export type NovaReserva = PedidoDeReserva & {
  etapa: 'orcamento' | 'confirmada';
  desconto: number;
  formaCobranca: Enums<'forma_cobranca'>;
  sinalPercentual: number;
  restanteEm: Enums<'momento_estadia'>;
  observacoes: string;
  /** Confirma mesmo sem vaga (overbooking consciente). */
  ignorarLotacao: boolean;
};

/**
 * Grava a reserva com os cães e os adicionais e, se confirmada, cria as
 * cobranças. Sem vaga, o erro vem com hint "sem_vaga".
 */
export async function criarReserva(reserva: NovaReserva): Promise<string> {
  const { data, error } = await supabase.rpc('criar_reserva', {
    tutor_id: reserva.tutorId,
    servico_id: reserva.servicoId,
    caes: reserva.caes,
    entrada: reserva.entrada.toISOString(),
    saida: reserva.saida.toISOString(),
    adicionais: reserva.adicionais,
    desconto: reserva.desconto,
    etapa: reserva.etapa,
    forma_cobranca: reserva.formaCobranca,
    sinal_percentual: reserva.sinalPercentual,
    restante_em: reserva.restanteEm,
    observacoes: reserva.observacoes.trim() || undefined,
    ignorar_lotacao: reserva.ignorarLotacao,
  });
  if (error) throw error;
  return data;
}

/** Para cada serviço principal, os ids dos adicionais que ele aceita. */
export async function buscarAdicionaisAceitos(negocioId: string): Promise<Record<string, string[]>> {
  const { data, error } = await supabase
    .from('servico_adicionais')
    .select('servico_id, adicional_id')
    .eq('negocio_id', negocioId);
  if (error) throw error;
  const porServico: Record<string, string[]> = {};
  for (const { servico_id, adicional_id } of data) (porServico[servico_id] ??= []).push(adicional_id);
  return porServico;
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

// Ficha da reserva -------------------------------------------------------------

export type PertenceDaReserva = { id: string; descricao: string; quantidade: number; devolvido: boolean };

export type CaoDaReserva = Pet & {
  pertences: PertenceDaReserva[];
  correuBem: boolean | null;
  comportamento: Enums<'comportamento'> | null;
  relato: string | null;
  relatadoEm: Date | null;
};

export type CobrancaDaReserva = {
  id: string;
  tipo: Enums<'tipo_cobranca'>;
  valor: number;
  valorPago: number;
  valorAberto: number;
  vencimento: Date;
  situacao: 'pendente' | 'atrasada' | 'paga' | 'cancelada';
  tutorAvisadoEm: Date | null;
};

export type FichaReserva = {
  id: string;
  etapa: Enums<'etapa_reserva'>;
  entrada: Date;
  saida: Date;
  tutor: { id: string; nome: string; telefone: string | null };
  servico: { nome: string; modalidade: Enums<'modalidade'> };
  valorCalculado: number | null;
  desconto: number;
  valorFinal: number | null;
  formaCobranca: Enums<'forma_cobranca'>;
  sinalPercentual: number;
  restanteEm: Enums<'momento_estadia'>;
  observacoes: string | null;
  caes: CaoDaReserva[];
  adicionais: { id: string; nome: string; valor: number }[];
  cobrancas: CobrancaDaReserva[];
};

/** Tudo da reserva para a ficha. null se não existir. */
export async function buscarReserva(id: string): Promise<FichaReserva | null> {
  const [reserva, cobrancas] = await Promise.all([
    supabase
      .from('reservas')
      .select(
        `id, etapa, entrada, saida, valor_calculado, desconto, valor_final, forma_cobranca, sinal_percentual,
         restante_em, observacoes, tutores(id, nome, telefone), servicos(nome, modalidade),
         reserva_caes(correu_bem, comportamento, relato, relatado_em, caes(${CAMPOS_PET}),
           pertences(id, descricao, quantidade, devolvido_em)),
         adicionais_reserva(id, valor, servicos(nome))`,
      )
      .eq('id', id)
      .maybeSingle(),
    supabase
      .from('cobrancas_situacao')
      .select('id, tipo, valor, valor_pago, valor_aberto, vencimento, situacao, tutor_avisado_em')
      .eq('reserva_id', id)
      .order('vencimento')
      .order('criado_em'),
  ]);
  if (reserva.error) throw reserva.error;
  if (cobrancas.error) throw cobrancas.error;
  const r = reserva.data;
  if (!r) return null;

  return {
    id: r.id,
    etapa: r.etapa,
    entrada: new Date(r.entrada),
    saida: new Date(r.saida),
    tutor: r.tutores,
    servico: r.servicos,
    valorCalculado: r.valor_calculado,
    desconto: r.desconto,
    valorFinal: r.valor_final,
    formaCobranca: r.forma_cobranca,
    sinalPercentual: Number(r.sinal_percentual),
    restanteEm: r.restante_em,
    observacoes: r.observacoes,
    caes: r.reserva_caes
      .map((item) => ({
        ...lerPet(item.caes),
        pertences: item.pertences.map((p) => ({
          id: p.id,
          descricao: p.descricao,
          quantidade: p.quantidade,
          devolvido: !!p.devolvido_em,
        })),
        correuBem: item.correu_bem,
        comportamento: item.comportamento,
        relato: item.relato,
        relatadoEm: item.relatado_em ? new Date(item.relatado_em) : null,
      }))
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
    adicionais: r.adicionais_reserva.map((a) => ({ id: a.id, nome: a.servicos.nome, valor: a.valor })),
    // As colunas da view vêm como opcionais nos tipos, mas existem sempre.
    cobrancas: cobrancas.data.map((c) => ({
      id: c.id!,
      tipo: c.tipo!,
      valor: c.valor ?? 0,
      valorPago: c.valor_pago ?? 0,
      valorAberto: c.valor_aberto ?? 0,
      vencimento: lerDia(c.vencimento!),
      situacao: c.situacao as CobrancaDaReserva['situacao'],
      tutorAvisadoEm: c.tutor_avisado_em ? new Date(c.tutor_avisado_em) : null,
    })),
  };
}

/** Transforma um orçamento em reserva. Sem vaga, o erro vem com hint "sem_vaga". */
export async function confirmarReserva(id: string, ignorarLotacao = false) {
  const { error } = await supabase.rpc('confirmar_reserva', { reserva_id: id, ignorar_lotacao: ignorarLotacao });
  if (error) throw error;
}

/** Cancela a reserva, as cobranças sem pagamento e os lembretes pendentes. */
export async function cancelarReserva(id: string) {
  const { error } = await supabase.rpc('cancelar_reserva', { reserva_id: id });
  if (error) throw error;
}

export type OrcamentoPendente = { id: string; entrada: Date; saida: Date; tutor: string; servico: string; caes: string[]; valor: number | null };

/** Orçamentos que ainda não terminaram, do que começa primeiro ao último. */
export async function buscarOrcamentosPendentes(negocioId: string): Promise<OrcamentoPendente[]> {
  const { data, error } = await supabase
    .from('reservas')
    .select('id, entrada, saida, valor_final, tutores(nome), servicos(nome), reserva_caes(caes(nome))')
    .eq('negocio_id', negocioId)
    .eq('etapa', 'orcamento')
    .gt('saida', new Date().toISOString())
    .order('entrada');
  if (error) throw error;
  return data.map((r) => ({
    id: r.id,
    entrada: new Date(r.entrada),
    saida: new Date(r.saida),
    tutor: r.tutores.nome,
    servico: r.servicos.nome,
    caes: r.reserva_caes.map((rc) => rc.caes.nome),
    valor: r.valor_final,
  }));
}
