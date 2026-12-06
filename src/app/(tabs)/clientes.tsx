import { CaretRightIcon, MagnifyingGlassIcon, PlusIcon, StarIcon, WhatsappLogoIcon } from '@/components/icons';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';

import { EstadoConsulta } from '@/components/estado-consulta';
import { Cat } from '@/components/illustrations/cat';
import { PetAvatar } from '@/components/pet-avatar';
import { Screen } from '@/components/screen';
import { Segmented } from '@/components/segmented';
import { Tag } from '@/components/tag';
import { Button, ButtonText } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Heading } from '@/components/ui/heading';
import { Input, InputField, InputSlot } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { buscarClientes, type Cliente } from '@/data/clientes';
import { useConsulta } from '@/hooks/use-consulta';
import { useNegocio } from '@/hooks/use-session';
import { useTheme } from '@/hooks/use-theme';
import { plural } from '@/lib/formato';

type Filtro = 'todos' | 'ativos' | 'especiais';

export default function ClientesScreen() {
  const { colors } = useTheme();
  const negocio = useNegocio();
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<Filtro>('todos');

  const buscar = useCallback(() => buscarClientes(negocio.id), [negocio.id]);
  const { dados: clientes, erro, recarregar } = useConsulta(buscar);

  const totalPets = clientes?.reduce((soma, c) => soma + c.pets.length, 0) ?? 0;
  const subtitulo = clientes
    ? `${plural(clientes.length, 'família', 'famílias')} · ${plural(totalPets, 'pet')}`
    : 'Tutores e pets';

  return (
    <Screen
      title="Clientes"
      subtitle={subtitulo}
      onAtualizar={recarregar}
      aside={
        <Button className="rounded-full" onPress={() => router.push('/cliente/novo')}>
          <PlusIcon size={16} weight="bold" color={colors.onPrimary} />
          <ButtonText className="font-nunito-bold">Novo</ButtonText>
        </Button>
      }>
      <Input className="h-12 rounded-full bg-card px-4">
        <InputSlot>
          <MagnifyingGlassIcon size={18} color={colors.textSecondary} />
        </InputSlot>
        <InputField
          value={busca}
          onChangeText={setBusca}
          placeholder="Buscar tutor ou pet"
          className="font-nunito text-base"
        />
      </Input>

      <Segmented<Filtro>
        value={filtro}
        onChange={setFiltro}
        options={[
          { value: 'todos', label: 'Todos' },
          { value: 'ativos', label: 'Ativos' },
          { value: 'especiais', label: 'Especiais' },
        ]}
      />

      <EstadoConsulta temDados={!!clientes} erro={erro} tentarDeNovo={recarregar} />
      {clientes && <ListaDeClientes clientes={clientes} busca={busca} filtro={filtro} />}
    </Screen>
  );
}

function ListaDeClientes({ clientes, busca, filtro }: { clientes: Cliente[]; busca: string; filtro: Filtro }) {
  const { colors } = useTheme();

  const termo = busca.trim().toLocaleLowerCase('pt-BR');
  const lista = clientes.filter((cliente) => {
    if (filtro === 'ativos' && !cliente.ativo) return false;
    if (filtro === 'especiais' && !cliente.pets.some((p) => p.especial)) return false;
    if (!termo) return true;
    const nomes = [cliente.nome, ...cliente.pets.map((p) => p.nome)];
    return nomes.some((nome) => nome.toLocaleLowerCase('pt-BR').includes(termo));
  });

  if (lista.length === 0) {
    const semNinguem = clientes.length === 0;
    return (
      <Card className="items-center gap-2 rounded-3xl py-8">
        <Cat size={110} coat="preto" />
        <Heading size="md" className="font-nunito-bold font-normal">
          {semNinguem ? 'Nenhum cliente ainda' : 'Ninguém por aqui'}
        </Heading>
        <Text className="text-center text-muted-foreground">
          {semNinguem ? 'Toque em Novo para cadastrar o primeiro tutor.' : 'Nenhum tutor ou pet com esse filtro.'}
        </Text>
      </Card>
    );
  }

  return lista.map((cliente) => (
    <Pressable
      key={cliente.id}
      onPress={() => router.push({ pathname: '/cliente/[id]', params: { id: cliente.id } })}
      accessibilityRole="button"
      accessibilityLabel={`Abrir a ficha de ${cliente.nome}`}>
      <Card className="gap-3 rounded-3xl">
        <View className="flex-row items-center gap-3">
          {cliente.pets.length > 0 && (
            <View className="flex-row">
              {cliente.pets.map((pet, i) => (
                <View key={pet.id} className={i > 0 ? '-ml-4 rounded-full border-2 border-card' : ''}>
                  <PetAvatar look={pet.look} size={52} />
                </View>
              ))}
            </View>
          )}
          <View className="flex-1">
            <Text className="font-nunito-extrabold text-lg">
              {cliente.pets.length > 0 ? cliente.pets.map((p) => p.nome).join(' e ') : cliente.nome}
            </Text>
            <Text size="sm" className="text-muted-foreground">
              {cliente.pets.length > 0 ? cliente.nome : 'Nenhum pet cadastrado'}
            </Text>
          </View>
          <CaretRightIcon size={18} color={colors.textSecondary} />
        </View>
        <View className="flex-row flex-wrap items-center gap-2">
          {cliente.pets.map((pet) => (
            <Tag key={pet.id} label={pet.descricao} />
          ))}
          {cliente.pets.map(
            (pet) => pet.especial && <Tag key={`${pet.id}-esp`} label={pet.especial} tone="lilac" icon={StarIcon} />,
          )}
          {!cliente.ativo && <Tag label="Inativo" tone="danger" />}
        </View>
        {cliente.telefone && (
          <View className="flex-row items-center gap-2 border-t border-border pt-3">
            <WhatsappLogoIcon size={18} weight="duotone" color={colors.mint} />
            <Text size="sm" className="font-nunito-semibold text-muted-foreground">
              {cliente.telefone}
            </Text>
          </View>
        )}
      </Card>
    </Pressable>
  ));
}
