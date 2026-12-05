import { CAMPOS_PET, lerPet, type Pet } from '@/data/pets';
import { supabase } from '@/lib/supabase';

export type Cliente = {
  id: string;
  nome: string;
  telefone: string | null;
  ativo: boolean;
  pets: Pet[];
};

/** Tutores do negócio com os pets ativos, em ordem alfabética. */
export async function buscarClientes(negocioId: string): Promise<Cliente[]> {
  const { data, error } = await supabase
    .from('tutores')
    .select(`id, nome, telefone, ativo, cao_tutores(caes(${CAMPOS_PET}, ativo))`)
    .eq('negocio_id', negocioId)
    .order('nome');
  if (error) throw error;

  return data.map((tutor) => ({
    id: tutor.id,
    nome: tutor.nome,
    telefone: tutor.telefone,
    ativo: tutor.ativo,
    pets: tutor.cao_tutores
      .map((vinculo) => vinculo.caes)
      .filter((cao) => cao.ativo)
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
      .map(lerPet),
  }));
}
