import type { NegocioAtual } from '@/components/session-provider';
import { supabase } from '@/lib/supabase';

export type ConfiguracaoDoNegocio = Pick<
  NegocioAtual,
  'capacidade' | 'horario_corte' | 'forma_cobranca' | 'sinal_percentual' | 'restante_em' | 'cobranca_especial'
>;

/** Só o dono pode mudar o negócio (regra do banco). */
export async function salvarConfiguracao(negocioId: string, configuracao: ConfiguracaoDoNegocio) {
  const { error } = await supabase.from('negocios').update(configuracao).eq('id', negocioId);
  if (error) throw error;
}
