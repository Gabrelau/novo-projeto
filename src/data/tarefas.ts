import { diaISO } from '@/lib/datas';
import type { Enums } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

export type Tarefa = {
  id: string;
  tipo: Enums<'tipo_tarefa'>;
  titulo: string;
  detalhe: string | null;
  /** "08:00", ou null quando não tem hora marcada. */
  horario: string | null;
  feita: boolean;
};

/**
 * Rotina do dia, em ordem de horário (sem horário fica no fim). Antes de
 * buscar, cria as tarefas que faltam: a rotina padrão nos horários com
 * hóspede e os remédios de cada cão.
 */
export async function buscarTarefas(negocioId: string, dia: Date): Promise<Tarefa[]> {
  const geracao = await supabase.rpc('gerar_tarefas', { negocio_id: negocioId, dia: diaISO(dia) });
  if (geracao.error) throw geracao.error;

  const { data, error } = await supabase
    .from('tarefas')
    .select('id, tipo, titulo, detalhe, horario, feita_em')
    .eq('negocio_id', negocioId)
    .eq('dia', diaISO(dia))
    .order('horario', { nullsFirst: false })
    .order('criado_em');
  if (error) throw error;
  return data.map((tarefa) => ({
    id: tarefa.id,
    tipo: tarefa.tipo,
    titulo: tarefa.titulo,
    detalhe: tarefa.detalhe,
    horario: tarefa.horario?.slice(0, 5) ?? null,
    feita: !!tarefa.feita_em,
  }));
}

export async function marcarTarefa(id: string, feita: boolean) {
  const { error } = await supabase
    .from('tarefas')
    .update({ feita_em: feita ? new Date().toISOString() : null })
    .eq('id', id);
  if (error) throw error;
}
