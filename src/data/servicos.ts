import type { Enums } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

export type Servico = { id: string; nome: string; modalidade: Enums<'modalidade'> };

/** Serviços ativos, na ordem escolhida pelo negócio. */
export async function buscarServicos(negocioId: string): Promise<Servico[]> {
  const { data, error } = await supabase
    .from('servicos')
    .select('id, nome, modalidade')
    .eq('negocio_id', negocioId)
    .eq('ativo', true)
    .order('ordem')
    .order('nome');
  if (error) throw error;
  return data;
}
