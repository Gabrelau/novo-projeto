/**
 * Peças do formulário de cliente, usadas no cadastro e na edição: campos do
 * tutor, cartão do cão (com remédios) e o cabeçalho dos modais.
 */
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import {
  CaretDownIcon,
  CaretUpIcon,
  CheckIcon,
  PillIcon,
  PlusIcon,
  StarIcon,
  TrashIcon,
  XIcon,
} from '@/components/icons';
import { DogCoats, type DogCoat } from '@/components/illustrations/dog';
import { PetAvatar } from '@/components/pet-avatar';
import { Segmented } from '@/components/segmented';
import { TextField } from '@/components/text-field';
import { Button, ButtonText } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Heading } from '@/components/ui/heading';
import { Text } from '@/components/ui/text';
import type { CaoDaFicha, DadosTutor, FichaCliente, NovoCao } from '@/data/clientes';
import { useTheme } from '@/hooks/use-theme';
import type { Enums } from '@/lib/database.types';
import { formatarTelefone, lerHorarios } from '@/lib/formato';

export type RemedioForm = {
  chave: string;
  /** Só nos remédios que já existem no banco. */
  id?: string;
  remedio: string;
  dose: string;
  horarios: string;
  instrucoes: string;
};

export type CaoForm = {
  chave: string;
  /** Só nos cães que já existem no banco. */
  id?: string;
  nome: string;
  raca: string;
  porte: Enums<'porte'> | null;
  sexo: Enums<'sexo'> | null;
  castrado: 'sim' | 'nao' | null;
  coat: DogCoat;
  spot: boolean;
  especial: boolean;
  especialDetalhe: string;
  saude: string;
  comportamento: string;
  alimentacao: string;
  observacoes: string;
  remedios: RemedioForm[];
  detalhesAbertos: boolean;
};

export type TutorForm = { nome: string; telefone: string; email: string; endereco: string; observacoes: string };

/** Mensagens de erro por campo, como "nome" ou "cao:3:nome". */
export type Erros = Record<string, string>;

let ultimaChave = 0;
const novaChave = () => String(++ultimaChave);

export const tutorVazio: TutorForm = { nome: '', telefone: '', email: '', endereco: '', observacoes: '' };

export const novoRemedio = (): RemedioForm => ({
  chave: novaChave(),
  remedio: '',
  dose: '',
  horarios: '',
  instrucoes: '',
});

export const novoCao = (): CaoForm => ({
  chave: novaChave(),
  nome: '',
  raca: '',
  porte: null,
  sexo: null,
  castrado: null,
  coat: 'caramelo',
  spot: false,
  especial: false,
  especialDetalhe: '',
  saude: '',
  comportamento: '',
  alimentacao: '',
  observacoes: '',
  remedios: [],
  detalhesAbertos: false,
});

export const tutorDaFicha = (ficha: FichaCliente): TutorForm => ({
  nome: ficha.nome,
  telefone: ficha.telefone ?? '',
  email: ficha.email ?? '',
  endereco: ficha.endereco ?? '',
  observacoes: ficha.observacoes ?? '',
});

export function caoDaFicha(cao: CaoDaFicha): CaoForm {
  const look = cao.pet.look;
  return {
    chave: novaChave(),
    id: cao.id,
    nome: cao.pet.nome,
    raca: cao.raca ?? '',
    porte: cao.porte,
    sexo: cao.sexo,
    castrado: cao.castrado === null ? null : cao.castrado ? 'sim' : 'nao',
    coat: look.species === 'cao' ? look.coat : 'caramelo',
    spot: look.species === 'cao' && !!look.spot,
    especial: cao.especial,
    especialDetalhe: cao.especial_detalhe ?? '',
    saude: cao.saude ?? '',
    comportamento: cao.comportamento ?? '',
    alimentacao: cao.alimentacao ?? '',
    observacoes: cao.observacoes ?? '',
    remedios: cao.remedios.map((remedio) => ({
      chave: novaChave(),
      id: remedio.id,
      remedio: remedio.remedio,
      dose: remedio.dose ?? '',
      horarios: remedio.horarios.join(', '),
      instrucoes: remedio.instrucoes ?? '',
    })),
    detalhesAbertos: !!(cao.saude || cao.comportamento || cao.alimentacao || cao.observacoes),
  };
}

/** Confere os campos do tutor, anota os erros e devolve os dados para o banco. */
export function validarTutor(tutor: TutorForm, erros: Erros): DadosTutor {
  if (!tutor.nome.trim()) erros.nome = 'Informe o nome do tutor.';
  const digitos = tutor.telefone.replace(/\D/g, '');
  if (digitos && digitos.length < 10) erros.telefone = 'Informe o DDD e o número.';
  if (tutor.email.trim() && !/^\S+@\S+\.\S+$/.test(tutor.email.trim())) erros.email = 'Esse e-mail não parece válido.';
  return {
    nome: tutor.nome.trim(),
    telefone: tutor.telefone,
    email: tutor.email,
    endereco: tutor.endereco,
    observacoes: tutor.observacoes,
  };
}

/** Confere o cão e os remédios, anota os erros e devolve os dados para o banco. */
export function validarCao(cao: CaoForm, erros: Erros): NovoCao {
  if (!cao.nome.trim()) erros[`cao:${cao.chave}:nome`] = 'Dê um nome ao cão.';
  return {
    id: cao.id,
    nome: cao.nome.trim(),
    raca: cao.raca,
    porte: cao.porte,
    sexo: cao.sexo,
    castrado: cao.castrado === null ? null : cao.castrado === 'sim',
    aparencia: { coat: cao.coat, spot: cao.spot },
    especial: cao.especial,
    especial_detalhe: cao.especial ? cao.especialDetalhe : undefined,
    saude: cao.saude,
    comportamento: cao.comportamento,
    alimentacao: cao.alimentacao,
    observacoes: cao.observacoes,
    medicacoes: cao.remedios.map((remedio) => {
      if (!remedio.remedio.trim()) erros[`remedio:${remedio.chave}:remedio`] = 'Informe o nome do remédio.';
      const horarios = lerHorarios(remedio.horarios);
      if (!horarios) {
        erros[`remedio:${remedio.chave}:horarios`] = 'Use horários como 8, 14:30 ou 20h, separados por vírgula.';
      } else if (horarios.length === 0) {
        erros[`remedio:${remedio.chave}:horarios`] = 'Informe pelo menos um horário, para o app lembrar.';
      }
      return {
        id: remedio.id,
        remedio: remedio.remedio.trim(),
        dose: remedio.dose,
        horarios: horarios ?? [],
        instrucoes: remedio.instrucoes,
      };
    }),
  };
}

type CabecalhoModalProps = { titulo: string; onFechar: () => void; desabilitado?: boolean };

/** Barra do topo dos modais: botão de fechar e título. */
export function CabecalhoModal({ titulo, onFechar, desabilitado }: CabecalhoModalProps) {
  const { colors } = useTheme();
  return (
    <View className="flex-row items-center gap-3 border-b border-border px-4 py-3">
      <Pressable
        onPress={onFechar}
        disabled={desabilitado}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="Fechar sem salvar"
        className="h-10 w-10 items-center justify-center rounded-full bg-muted">
        <XIcon size={20} color={colors.text} />
      </Pressable>
      <Heading size="xl" className="flex-1 font-heading font-normal">
        {titulo}
      </Heading>
    </View>
  );
}

type CamposTutorProps = {
  tutor: TutorForm;
  onMudar: (tutor: (atual: TutorForm) => TutorForm) => void;
  erros: Erros;
  desabilitado: boolean;
};

/** Cartão com os dados do tutor. */
export function CamposTutor({ tutor, onMudar, erros, desabilitado }: CamposTutorProps) {
  const mudar = (campo: keyof TutorForm) => (valor: string) => onMudar((atual) => ({ ...atual, [campo]: valor }));

  const mudarTelefone = (texto: string) =>
    onMudar((atual) => {
      let digitos = texto.replace(/\D/g, '');
      // Apagar um parêntese ou o hífen da máscara apaga o último número.
      if (texto.length < atual.telefone.length && digitos === atual.telefone.replace(/\D/g, '')) {
        digitos = digitos.slice(0, -1);
      }
      return { ...atual, telefone: formatarTelefone(digitos) };
    });

  return (
    <Card className="gap-4 rounded-3xl">
      <Heading size="md" className="font-nunito-bold font-normal">
        Tutor
      </Heading>
      <TextField
        label="Nome"
        value={tutor.nome}
        onChangeText={mudar('nome')}
        placeholder="Ex.: Ana Souza"
        autoCapitalize="words"
        editable={!desabilitado}
        error={erros.nome}
      />
      <TextField
        label="Telefone / WhatsApp"
        hint="opcional"
        value={tutor.telefone}
        onChangeText={mudarTelefone}
        placeholder="(61) 99999-9999"
        keyboardType="phone-pad"
        editable={!desabilitado}
        error={erros.telefone}
      />
      <TextField
        label="E-mail"
        hint="opcional"
        value={tutor.email}
        onChangeText={mudar('email')}
        placeholder="ana@email.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        editable={!desabilitado}
        error={erros.email}
      />
      <TextField
        label="Endereço"
        hint="opcional"
        value={tutor.endereco}
        onChangeText={mudar('endereco')}
        placeholder="Para o translado"
        editable={!desabilitado}
      />
      <TextField
        label="Observações"
        hint="opcional"
        value={tutor.observacoes}
        onChangeText={mudar('observacoes')}
        placeholder="Ex.: prefere contato à noite"
        multiline
        editable={!desabilitado}
      />
    </Card>
  );
}

const CORES = Object.keys(DogCoats) as DogCoat[];

type CaoCardProps = {
  cao: CaoForm;
  titulo: string;
  erros: Erros;
  desabilitado: boolean;
  onMudar: (mudanca: Partial<CaoForm>) => void;
  /** Sem esta função, o cartão não mostra a lixeira. */
  onRemover?: () => void;
};

/** Cartão com os dados de um cão e os remédios dele. */
export function CaoCard({ cao, titulo, erros, desabilitado, onMudar, onRemover }: CaoCardProps) {
  const { colors } = useTheme();
  const nome = cao.nome.trim() || 'o cão';

  const mudarRemedio = (chave: string, mudanca: Partial<RemedioForm>) =>
    onMudar({ remedios: cao.remedios.map((r) => (r.chave === chave ? { ...r, ...mudanca } : r)) });

  return (
    <Card className="gap-4 rounded-3xl">
      <View className="flex-row items-center gap-3">
        <PetAvatar look={{ species: 'cao', coat: cao.coat, spot: cao.spot }} size={48} />
        <Heading size="md" className="flex-1 font-nunito-bold font-normal">
          {cao.nome.trim() || titulo}
        </Heading>
        {onRemover && (
          <Pressable
            onPress={onRemover}
            disabled={desabilitado}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`Tirar ${nome} do cadastro`}
            className="h-9 w-9 items-center justify-center rounded-full bg-muted">
            <TrashIcon size={18} color={colors.danger} />
          </Pressable>
        )}
      </View>

      <TextField
        label="Nome"
        value={cao.nome}
        onChangeText={(valor) => onMudar({ nome: valor })}
        placeholder="Ex.: Paçoca"
        autoCapitalize="words"
        editable={!desabilitado}
        error={erros[`cao:${cao.chave}:nome`]}
      />
      <TextField
        label="Raça"
        hint="opcional"
        value={cao.raca}
        onChangeText={(raca) => onMudar({ raca })}
        placeholder="Ex.: SRD, Labrador"
        autoCapitalize="words"
        editable={!desabilitado}
      />

      <Campo rotulo="Porte">
        <Segmented<Enums<'porte'>>
          label="Porte"
          value={cao.porte}
          onChange={(porte) => onMudar({ porte })}
          onClear={() => onMudar({ porte: null })}
          options={[
            { value: 'pequeno', label: 'Pequeno' },
            { value: 'medio', label: 'Médio' },
            { value: 'grande', label: 'Grande' },
          ]}
        />
      </Campo>

      <View className="flex-row flex-wrap gap-4">
        <View className="min-w-[200px] flex-1">
          <Campo rotulo="Sexo">
            <Segmented<Enums<'sexo'>>
              label="Sexo"
              value={cao.sexo}
              onChange={(sexo) => onMudar({ sexo })}
              onClear={() => onMudar({ sexo: null })}
              options={[
                { value: 'macho', label: 'Macho' },
                { value: 'femea', label: 'Fêmea' },
              ]}
            />
          </Campo>
        </View>
        <View className="min-w-[200px] flex-1">
          <Campo rotulo="Castrado">
            <Segmented<'sim' | 'nao'>
              label="Castrado"
              value={cao.castrado}
              onChange={(castrado) => onMudar({ castrado })}
              onClear={() => onMudar({ castrado: null })}
              options={[
                { value: 'sim', label: 'Sim' },
                { value: 'nao', label: 'Não' },
              ]}
            />
          </Campo>
        </View>
      </View>

      <Campo rotulo="Cor do desenho" dica="aparece enquanto não houver foto">
        <View className="flex-row flex-wrap items-center gap-3">
          {CORES.map((coat) => {
            const marcada = cao.coat === coat;
            return (
              <Pressable
                key={coat}
                onPress={() => onMudar({ coat })}
                accessibilityRole="radio"
                accessibilityState={{ selected: marcada }}
                accessibilityLabel={coat}
                className={`rounded-full border-2 p-0.5 ${marcada ? 'border-primary' : 'border-transparent'}`}>
                <PetAvatar look={{ species: 'cao', coat, spot: cao.spot }} size={44} />
              </Pressable>
            );
          })}
          <Marcador marcado={cao.spot} onPress={() => onMudar({ spot: !cao.spot })} texto="Com mancha" />
        </View>
      </Campo>

      <View className="gap-3 rounded-2xl bg-muted p-3">
        <Marcador
          marcado={cao.especial}
          onPress={() => onMudar({ especial: !cao.especial })}
          texto="Precisa de cuidado especial"
          icone={<StarIcon size={16} weight="fill" color={colors.lilac} />}
        />
        {cao.especial && (
          <TextField
            label="Qual cuidado?"
            value={cao.especialDetalhe}
            onChangeText={(especialDetalhe) => onMudar({ especialDetalhe })}
            placeholder="Ex.: idoso, ansiedade de separação"
            editable={!desabilitado}
          />
        )}
      </View>

      <View className="gap-3">
        <View className="flex-row items-center gap-2">
          <PillIcon size={18} weight="duotone" color={colors.lilac} />
          <Text className="flex-1 font-nunito-bold">Remédios</Text>
        </View>
        {cao.remedios.length === 0 && (
          <Text size="sm" className="text-muted-foreground">
            Com remédio cadastrado, o app lembra de dar no horário durante a hospedagem.
          </Text>
        )}
        {cao.remedios.map((remedio) => (
          <View key={remedio.chave} className="gap-3 rounded-2xl border border-border p-3">
            <View className="flex-row items-start gap-3">
              <View className="flex-1">
                <TextField
                  label="Remédio"
                  value={remedio.remedio}
                  onChangeText={(texto) => mudarRemedio(remedio.chave, { remedio: texto })}
                  placeholder="Ex.: Apoquel"
                  editable={!desabilitado}
                  error={erros[`remedio:${remedio.chave}:remedio`]}
                />
              </View>
              <Pressable
                onPress={() => onMudar({ remedios: cao.remedios.filter((r) => r.chave !== remedio.chave) })}
                disabled={desabilitado}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={`Tirar o remédio ${remedio.remedio}`.trim()}
                className="mt-7 h-9 w-9 items-center justify-center rounded-full bg-muted">
                <TrashIcon size={18} color={colors.danger} />
              </Pressable>
            </View>
            <View className="flex-row flex-wrap gap-3">
              <View className="min-w-[140px] flex-1">
                <TextField
                  label="Dose"
                  hint="opcional"
                  value={remedio.dose}
                  onChangeText={(dose) => mudarRemedio(remedio.chave, { dose })}
                  placeholder="Ex.: 16 mg"
                  editable={!desabilitado}
                />
              </View>
              <View className="min-w-[180px] flex-1">
                <TextField
                  label="Horários"
                  value={remedio.horarios}
                  onChangeText={(horarios) => mudarRemedio(remedio.chave, { horarios })}
                  placeholder="Ex.: 8, 20h"
                  keyboardType="numbers-and-punctuation"
                  editable={!desabilitado}
                  error={erros[`remedio:${remedio.chave}:horarios`]}
                />
              </View>
            </View>
            <TextField
              label="Como dar"
              hint="opcional"
              value={remedio.instrucoes}
              onChangeText={(instrucoes) => mudarRemedio(remedio.chave, { instrucoes })}
              placeholder="Ex.: junto com a comida"
              editable={!desabilitado}
            />
          </View>
        ))}
        <Button
          variant="ghost"
          className="self-start rounded-full"
          onPress={() => onMudar({ remedios: [...cao.remedios, novoRemedio()] })}
          isDisabled={desabilitado}>
          <PlusIcon size={16} weight="bold" color={colors.primary} />
          <ButtonText className="font-nunito-bold text-primary">Adicionar remédio</ButtonText>
        </Button>
      </View>

      <Pressable
        onPress={() => onMudar({ detalhesAbertos: !cao.detalhesAbertos })}
        accessibilityRole="button"
        accessibilityState={{ expanded: cao.detalhesAbertos }}
        className="flex-row items-center gap-2 py-1">
        <Text className="flex-1 font-nunito-bold">Saúde, comportamento e alimentação</Text>
        {cao.detalhesAbertos ? (
          <CaretUpIcon size={18} color={colors.textSecondary} />
        ) : (
          <CaretDownIcon size={18} color={colors.textSecondary} />
        )}
      </Pressable>
      {cao.detalhesAbertos && (
        <View className="gap-4">
          <TextField
            label="Saúde"
            hint="opcional"
            value={cao.saude}
            onChangeText={(saude) => onMudar({ saude })}
            placeholder="Alergias, doenças, cirurgias"
            multiline
            editable={!desabilitado}
          />
          <TextField
            label="Comportamento"
            hint="opcional"
            value={cao.comportamento}
            onChangeText={(comportamento) => onMudar({ comportamento })}
            placeholder="Com outros cães, com pessoas, medos"
            multiline
            editable={!desabilitado}
          />
          <TextField
            label="Alimentação"
            hint="opcional"
            value={cao.alimentacao}
            onChangeText={(alimentacao) => onMudar({ alimentacao })}
            placeholder="Ração, quantidade, horários"
            multiline
            editable={!desabilitado}
          />
          <TextField
            label="Outras observações"
            hint="opcional"
            value={cao.observacoes}
            onChangeText={(observacoes) => onMudar({ observacoes })}
            multiline
            editable={!desabilitado}
          />
        </View>
      )}
    </Card>
  );
}

function Campo({ rotulo, dica, children }: { rotulo: string; dica?: string; children: ReactNode }) {
  return (
    <View className="gap-1.5">
      <Text size="sm" className="font-nunito-bold text-foreground">
        {rotulo}
        {dica && <Text size="sm" className="font-nunito text-muted-foreground"> · {dica}</Text>}
      </Text>
      {children}
    </View>
  );
}

type MarcadorProps = { marcado: boolean; onPress: () => void; texto: string; icone?: ReactNode };

/** Caixa de marcar com texto ao lado. */
export function Marcador({ marcado, onPress, texto, icone }: MarcadorProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: marcado }}
      className="flex-row items-center gap-2">
      <View
        className={`h-6 w-6 items-center justify-center rounded-md border-2 ${
          marcado ? 'border-primary bg-primary' : 'border-border'
        }`}>
        {marcado && <CheckIcon size={14} weight="bold" color={colors.onPrimary} />}
      </View>
      {icone}
      <Text className="font-nunito-semibold">{texto}</Text>
    </Pressable>
  );
}
