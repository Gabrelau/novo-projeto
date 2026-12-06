import type { Enums } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

export type Preco = {
  tipo: Enums<'tipo_preco'>;
  alta_temporada: boolean;
  /** Só nas faixas: para quantos cães da mesma família. */
  caes: number | null;
  valor: number;
};

export type TabelaDePrecos = {
  precos: Preco[];
  /** Ids dos adicionais que o serviço aceita (vazio para os próprios adicionais). */
  adicionaisAceitos: string[];
};

export async function buscarTabelaDePrecos(servicoId: string): Promise<TabelaDePrecos> {
  const [precos, aceitos] = await Promise.all([
    supabase.from('precos').select('tipo, alta_temporada, caes, valor').eq('servico_id', servicoId),
    supabase.from('servico_adicionais').select('adicional_id').eq('servico_id', servicoId),
  ]);
  if (precos.error) throw precos.error;
  if (aceitos.error) throw aceitos.error;
  return { precos: precos.data, adicionaisAceitos: aceitos.data.map((a) => a.adicional_id) };
}

/** Preço por vez de cada adicional do negócio, pelo id do serviço. */
export async function buscarPrecosDosAdicionais(negocioId: string): Promise<Record<string, number>> {
  const { data, error } = await supabase
    .from('precos')
    .select('servico_id, valor, servicos!inner(modalidade)')
    .eq('negocio_id', negocioId)
    .eq('tipo', 'fixo')
    .eq('servicos.modalidade', 'adicional');
  if (error) throw error;
  return Object.fromEntries(data.map((p) => [p.servico_id, p.valor]));
}

/** Troca a tabela de preços do serviço. `adicionais` null mantém os aceitos. */
export async function salvarPrecos(servicoId: string, precos: Preco[], adicionais: string[] | null) {
  const { error } = await supabase.rpc('salvar_precos', {
    servico_id: servicoId,
    precos,
    ...(adicionais ? { adicionais } : {}),
  });
  if (error) throw error;
}
