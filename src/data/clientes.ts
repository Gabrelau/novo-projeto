import { CAMPOS_PET, lerPet, type Pet } from '@/data/pets';
import { horaCurta } from '@/lib/datas';
import type { Enums, Json } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

export type NovoRemedio = {
  /** Só ao editar um remédio que já existe. */
  id?: string;
  remedio: string;
  dose?: string;
  /** "08:00", "20:00". */
  horarios: string[];
  instrucoes?: string;
};

export type NovoCao = {
  /** Só ao editar um cão que já existe. */
  id?: string;
  nome: string;
  raca?: string;
  porte?: Enums<'porte'> | null;
  sexo?: Enums<'sexo'> | null;
  castrado?: boolean | null;
  /** Cores do desenho usado quando não há foto. */
  aparencia: { coat: string; spot?: boolean };
  especial: boolean;
  especial_detalhe?: string;
  saude?: string;
  comportamento?: string;
  alimentacao?: string;
  observacoes?: string;
  medicacoes: NovoRemedio[];
};

export type DadosTutor = {
  nome: string;
  telefone?: string;
  email?: string;
  endereco?: string;
  observacoes?: string;
};

export type NovoCliente = DadosTutor & { caes: NovoCao[] };

/** Cadastra o tutor, os cães e os remédios de uma vez. Devolve o id do tutor. */
export async function criarCliente(negocioId: string, cliente: NovoCliente): Promise<string> {
  const { caes, ...tutor } = cliente;
  const { data, error } = await supabase.rpc('criar_cliente', { negocio_id: negocioId, ...tutor, caes });
  if (error) throw error;
  return data;
}

/** Cria ou edita (com `id`) um cão do tutor, com os remédios. Devolve o id do cão. */
export async function salvarCao(negocioId: string, tutorId: string, cao: NovoCao): Promise<string> {
  const { data, error } = await supabase.rpc('salvar_cao', { negocio_id: negocioId, tutor_id: tutorId, cao });
  if (error) throw error;
  return data;
}

const limpar = (texto?: string) => texto?.trim() || null;

export async function atualizarTutor(id: string, tutor: DadosTutor) {
  const { error } = await supabase
    .from('tutores')
    .update({
      nome: tutor.nome.trim(),
      telefone: limpar(tutor.telefone),
      email: limpar(tutor.email)?.toLowerCase() ?? null,
      endereco: limpar(tutor.endereco),
      observacoes: limpar(tutor.observacoes),
    })
    .eq('id', id);
  if (error) throw error;
}

/** Cliente inativo continua no histórico, mas sai do filtro "Ativos". */
export async function mudarAtivoTutor(id: string, ativo: boolean) {
  const { error } = await supabase.from('tutores').update({ ativo }).eq('id', id);
  if (error) throw error;
}

export type SituacaoDoCao = 'ativo' | 'faleceu' | 'nao_frequenta';

/**
 * Tira o cão da lista do tutor (faleceu ou não frequenta mais) ou o traz de
 * volta. Com reserva futura, o erro vem com hint "reserva_futura".
 */
export async function mudarSituacaoCao(id: string, situacao: SituacaoDoCao) {
  const { error } = await supabase.rpc('mudar_situacao_cao', { cao_id: id, situacao });
  if (error) throw error;
}

/** Apaga de vez um cão cadastrado por engano. Com reservas, o erro vem com hint "tem_historico". */
export async function apagarCao(id: string) {
  const { error } = await supabase.rpc('apagar_cao', { cao_id: id });
  if (error) throw error;
}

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

export type RemedioDaFicha = {
  id: string;
  remedio: string;
  dose: string | null;
  /** "08:00", "20:00". */
  horarios: string[];
  instrucoes: string | null;
};

export type CaoDaFicha = {
  id: string;
  /** Nome, descrição, desenho e etiqueta de especial, prontos para mostrar. */
  pet: Pet;
  raca: string | null;
  porte: Enums<'porte'> | null;
  sexo: Enums<'sexo'> | null;
  castrado: boolean | null;
  aparencia: Json;
  especial: boolean;
  especial_detalhe: string | null;
  saude: string | null;
  comportamento: string | null;
  alimentacao: string | null;
  observacoes: string | null;
  ativo: boolean;
  /** Por que o cão está inativo. */
  motivoInativo: 'faleceu' | 'nao_frequenta' | null;
  /** Só os remédios ativos. */
  remedios: RemedioDaFicha[];
};

export type FichaCliente = {
  id: string;
  nome: string;
  telefone: string | null;
  email: string | null;
  endereco: string | null;
  observacoes: string | null;
  ativo: boolean;
  /** Ativos primeiro, depois em ordem alfabética. */
  caes: CaoDaFicha[];
};

const lerMotivoInativo = (motivo: string | null): CaoDaFicha['motivoInativo'] =>
  motivo === 'faleceu' || motivo === 'nao_frequenta' ? motivo : null;

/** Tudo do tutor e dos cães dele, para a ficha. null se não existir. */
export async function buscarCliente(id: string): Promise<FichaCliente | null> {
  const { data, error } = await supabase
    .from('tutores')
    .select(
      `id, nome, telefone, email, endereco, observacoes, ativo,
       cao_tutores(caes(${CAMPOS_PET}, sexo, castrado, saude, comportamento, alimentacao, observacoes, ativo, motivo_inativo,
         medicacoes(id, remedio, dose, horarios, instrucoes, ativo, criado_em)))`,
    )
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;

  const { cao_tutores, ...tutor } = data;
  return {
    ...tutor,
    caes: cao_tutores
      .map(({ caes: cao }) => ({
        id: cao.id,
        pet: lerPet(cao),
        raca: cao.raca,
        porte: cao.porte,
        sexo: cao.sexo,
        castrado: cao.castrado,
        aparencia: cao.aparencia,
        especial: cao.especial,
        especial_detalhe: cao.especial_detalhe,
        saude: cao.saude,
        comportamento: cao.comportamento,
        alimentacao: cao.alimentacao,
        observacoes: cao.observacoes,
        ativo: cao.ativo,
        motivoInativo: lerMotivoInativo(cao.motivo_inativo),
        remedios: cao.medicacoes
          .filter((m) => m.ativo)
          .sort((a, b) => a.criado_em.localeCompare(b.criado_em))
          .map((m) => ({
            id: m.id,
            remedio: m.remedio,
            dose: m.dose,
            horarios: m.horarios.map(horaCurta),
            instrucoes: m.instrucoes,
          })),
      }))
      .sort((a, b) => Number(b.ativo) - Number(a.ativo) || a.pet.nome.localeCompare(b.pet.nome, 'pt-BR')),
  };
}
