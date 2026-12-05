import { CatCoats } from '@/components/illustrations/cat';
import { DogCoats } from '@/components/illustrations/dog';
import type { PetLook } from '@/components/pet-avatar';
import type { Enums, Json } from '@/lib/database.types';
import { rotuloPorte } from '@/lib/formato';

/** Colunas de `caes` usadas para mostrar um pet em listas. */
export const CAMPOS_PET = 'id, nome, especie, raca, porte, aparencia, especial, especial_detalhe' as const;

type PetDoBanco = {
  id: string;
  nome: string;
  especie: Enums<'especie'>;
  raca: string | null;
  porte: Enums<'porte'> | null;
  aparencia: Json;
  especial: boolean;
  especial_detalhe: string | null;
};

export type Pet = {
  id: string;
  nome: string;
  /** "Labrador · Grande", ou o que houver dos dois. */
  descricao: string;
  look: PetLook;
  /** Texto da etiqueta de cão especial; null quando não é especial. */
  especial: string | null;
};

const ehCorDeCao = (cor: unknown): cor is keyof typeof DogCoats => typeof cor === 'string' && cor in DogCoats;
const ehCorDeGato = (cor: unknown): cor is keyof typeof CatCoats => typeof cor === 'string' && cor in CatCoats;

/** Desenho do pet a partir de `aparencia` (ex.: {"coat": "caramelo", "spot": true}). */
function lerAparencia(especie: Enums<'especie'>, aparencia: Json): PetLook {
  const dados = aparencia && typeof aparencia === 'object' && !Array.isArray(aparencia) ? aparencia : {};
  if (especie === 'gato') {
    return { species: 'gato', coat: ehCorDeGato(dados.coat) ? dados.coat : 'cinza' };
  }
  return { species: 'cao', coat: ehCorDeCao(dados.coat) ? dados.coat : 'caramelo', spot: dados.spot === true };
}

export function lerPet(pet: PetDoBanco): Pet {
  return {
    id: pet.id,
    nome: pet.nome,
    descricao: [pet.raca, pet.porte && rotuloPorte[pet.porte]].filter(Boolean).join(' · ') || 'Sem raça definida',
    look: lerAparencia(pet.especie, pet.aparencia),
    especial: pet.especial ? pet.especial_detalhe?.trim() || 'Especial' : null,
  };
}
