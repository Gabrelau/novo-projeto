import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';

import { RemoverCao, type AcaoDeRemover } from '@/components/cliente/remover-cao';
import { EstadoConsulta } from '@/components/estado-consulta';
import {
  CalendarDotsIcon,
  CaretLeftIcon,
  EnvelopeSimpleIcon,
  MapPinIcon,
  NoteIcon,
  PencilSimpleIcon,
  PillIcon,
  PlusIcon,
  StarIcon,
  TrashIcon,
  WhatsappLogoIcon,
  type Icon,
} from '@/components/icons';
import { Cat } from '@/components/illustrations/cat';
import { PetAvatar } from '@/components/pet-avatar';
import { Tag } from '@/components/tag';
import { Button, ButtonSpinner, ButtonText } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Heading } from '@/components/ui/heading';
import { Text } from '@/components/ui/text';
import {
  apagarCao,
  buscarCliente,
  mudarAtivoTutor,
  mudarSituacaoCao,
  type CaoDaFicha,
  type FichaCliente,
} from '@/data/clientes';
import { useConsulta } from '@/hooks/use-consulta';
import { useTheme } from '@/hooks/use-theme';
import { mensagemDeErro } from '@/lib/erros';
import { linkDoWhatsapp } from '@/lib/whatsapp';

export default function FichaClienteScreen() {
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();

  // Embrulhado em objeto para separar "carregando" de "não existe".
  const buscar = useCallback(async () => ({ ficha: await buscarCliente(id) }), [id]);
  const { dados, erro, recarregar } = useConsulta(buscar);
  const ficha = dados?.ficha;

  const voltar = () => (router.canGoBack() ? router.back() : router.replace('/clientes'));

  return (
    <View className="flex-1 bg-background pt-safe">
      <View className="flex-row items-center gap-3 border-b border-border px-4 py-3">
        <Pressable
          onPress={voltar}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Voltar para os clientes"
          className="h-10 w-10 items-center justify-center rounded-full bg-muted">
          <CaretLeftIcon size={20} color={colors.text} />
        </Pressable>
        <Heading size="xl" className="flex-1 font-heading font-normal" numberOfLines={1}>
          {ficha?.nome ?? 'Cliente'}
        </Heading>
        {ficha && (
          <Button
            variant="outline"
            className="rounded-full"
            onPress={() => router.push({ pathname: '/cliente/[id]/editar', params: { id } })}>
            <PencilSimpleIcon size={16} color={colors.text} />
            <ButtonText className="font-nunito-bold">Editar</ButtonText>
          </Button>
        )}
      </View>

      <ScrollView contentContainerClassName="px-4 pb-12 pt-4">
        <View className="w-full max-w-[720px] gap-4 self-center">
          <EstadoConsulta temDados={!!dados} erro={erro} tentarDeNovo={recarregar} />
          {dados && !ficha && (
            <Card className="items-center gap-2 rounded-3xl py-8">
              <Cat size={110} coat="cinza" />
              <Heading size="md" className="font-nunito-bold font-normal">
                Cliente não encontrado
              </Heading>
              <Text className="text-center text-muted-foreground">Ele pode ter sido apagado.</Text>
            </Card>
          )}
          {ficha && <ConteudoDaFicha ficha={ficha} recarregar={recarregar} />}
        </View>
      </ScrollView>
    </View>
  );
}

function ConteudoDaFicha({ ficha, recarregar }: { ficha: FichaCliente; recarregar: () => Promise<void> }) {
  const { colors } = useTheme();
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  const caesAtivos = ficha.caes.filter((c) => c.ativo);
  const caesInativos = ficha.caes.filter((c) => !c.ativo);

  /** Roda uma mudança, recarrega a ficha e mostra o erro, se houver. */
  const executar = async (acao: () => Promise<void>) => {
    setOcupado(true);
    setAviso(null);
    try {
      await acao();
      await recarregar();
    } catch (erro) {
      setAviso(mensagemDeErro(erro));
    } finally {
      setOcupado(false);
    }
  };

  const editarCao = (cao?: string) =>
    router.push({ pathname: '/cliente/[id]/cao', params: cao ? { id: ficha.id, cao } : { id: ficha.id } });

  return (
    <>
      {ficha.ativo && caesAtivos.length > 0 && (
        <Button
          size="lg"
          className="h-12 rounded-2xl"
          onPress={() => router.push({ pathname: '/reserva/nova', params: { tutor: ficha.id } })}>
          <CalendarDotsIcon size={18} color={colors.onPrimary} />
          <ButtonText className="font-nunito-bold text-base">Nova reserva</ButtonText>
        </Button>
      )}

      <Card className="gap-3 rounded-3xl">
        <View className="flex-row flex-wrap items-center gap-2">
          <Heading size="md" className="font-nunito-bold font-normal">
            Tutor
          </Heading>
          {!ficha.ativo && <Tag label="Inativo" tone="danger" />}
        </View>
        {ficha.telefone && (
          <View className="flex-row items-center gap-3">
            <WhatsappLogoIcon size={20} weight="duotone" color={colors.mint} />
            <Text className="flex-1 font-nunito-semibold">{ficha.telefone}</Text>
            <Button
              size="sm"
              className="rounded-full bg-mint"
              onPress={() => Linking.openURL(linkDoWhatsapp(ficha.telefone!))}>
              <ButtonText className="font-nunito-bold text-primary-foreground">Conversar</ButtonText>
            </Button>
          </View>
        )}
        {ficha.email && <Linha icon={EnvelopeSimpleIcon} texto={ficha.email} />}
        {ficha.endereco && <Linha icon={MapPinIcon} texto={ficha.endereco} />}
        {ficha.observacoes && <Linha icon={NoteIcon} texto={ficha.observacoes} />}
        {!ficha.telefone && !ficha.email && !ficha.endereco && !ficha.observacoes && (
          <Text className="text-muted-foreground">Sem telefone nem outros dados. Toque em Editar para completar.</Text>
        )}
      </Card>

      <View className="flex-row items-center justify-between">
        <Heading size="lg" className="font-nunito-bold font-normal">
          {caesAtivos.length === 1 ? 'Cão' : 'Cães'}
        </Heading>
        <Button className="rounded-full" onPress={() => editarCao()} isDisabled={ocupado}>
          <PlusIcon size={16} weight="bold" color={colors.onPrimary} />
          <ButtonText className="font-nunito-bold">Adicionar cão</ButtonText>
        </Button>
      </View>

      {caesAtivos.length === 0 && (
        <Card className="rounded-3xl">
          <Text className="text-muted-foreground">Nenhum cão cadastrado para este tutor.</Text>
        </Card>
      )}
      {caesAtivos.map((cao) => (
        <CartaoDoCao key={cao.id} cao={cao} onEditar={() => editarCao(cao.id)} recarregar={recarregar} />
      ))}

      {caesInativos.length > 0 && (
        <View className="gap-3">
          <Text size="sm" className="font-nunito-bold text-muted-foreground">
            Faleceram ou não frequentam mais
          </Text>
          {caesInativos.map((cao) => (
            <CartaoDoCao key={cao.id} cao={cao} onEditar={() => editarCao(cao.id)} recarregar={recarregar} />
          ))}
        </View>
      )}

      {aviso && (
        <Text size="sm" className="font-nunito-semibold text-destructive">
          {aviso}
        </Text>
      )}

      <Button
        variant="ghost"
        className="self-center rounded-full"
        onPress={() => executar(() => mudarAtivoTutor(ficha.id, !ficha.ativo))}
        isDisabled={ocupado}>
        <ButtonText className={`font-nunito-bold ${ficha.ativo ? 'text-destructive' : 'text-primary'}`}>
          {ficha.ativo ? 'Marcar cliente como inativo' : 'Reativar cliente'}
        </ButtonText>
      </Button>
    </>
  );
}

type CartaoDoCaoProps = {
  cao: CaoDaFicha;
  onEditar: () => void;
  recarregar: () => Promise<void>;
};

function CartaoDoCao({ cao, onEditar, recarregar }: CartaoDoCaoProps) {
  const { colors } = useTheme();
  const [removendo, setRemovendo] = useState(false);
  const [ocupado, setOcupado] = useState<AcaoDeRemover | 'reativar' | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const executar = async (acao: AcaoDeRemover | 'reativar') => {
    setOcupado(acao);
    setAviso(null);
    try {
      if (acao === 'apagar') await apagarCao(cao.id);
      else await mudarSituacaoCao(cao.id, acao === 'reativar' ? 'ativo' : acao);
      setRemovendo(false);
      await recarregar();
    } catch (erro) {
      setAviso(mensagemDeErro(erro));
    } finally {
      setOcupado(null);
    }
  };

  const detalhes: [string, string | null][] = [
    ['Saúde', cao.saude],
    ['Comportamento', cao.comportamento],
    ['Alimentação', cao.alimentacao],
    ['Observações', cao.observacoes],
  ];

  return (
    <Card className={`gap-3 rounded-3xl ${cao.ativo ? '' : 'opacity-70'}`}>
      <View className="flex-row items-center gap-3">
        <PetAvatar look={cao.pet.look} size={56} />
        <View className="flex-1">
          <Text className="font-nunito-extrabold text-lg">{cao.pet.nome}</Text>
          <Text size="sm" className="text-muted-foreground">
            {cao.pet.descricao}
          </Text>
        </View>
        <Pressable
          onPress={onEditar}
          disabled={ocupado !== null}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={`Editar ${cao.pet.nome}`}
          className="h-10 w-10 items-center justify-center rounded-full bg-muted">
          <PencilSimpleIcon size={18} color={colors.text} />
        </Pressable>
        {cao.ativo && (
          <Pressable
            onPress={() => setRemovendo((v) => !v)}
            disabled={ocupado !== null}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`Tirar ${cao.pet.nome} da lista`}
            className="h-10 w-10 items-center justify-center rounded-full bg-muted">
            <TrashIcon size={18} color={colors.danger} />
          </Pressable>
        )}
      </View>

      <View className="flex-row flex-wrap gap-2">
        {cao.sexo && <Tag label={cao.sexo === 'macho' ? 'Macho' : 'Fêmea'} />}
        {cao.castrado !== null && <Tag label={cao.castrado ? 'Castrado' : 'Não castrado'} />}
        {cao.pet.especial && <Tag label={cao.pet.especial} tone="lilac" icon={StarIcon} />}
        {!cao.ativo && <Tag label={cao.motivoInativo === 'faleceu' ? 'Faleceu' : 'Não frequenta mais'} />}
      </View>

      {removendo && (
        <RemoverCao
          nome={cao.pet.nome}
          ocupado={ocupado === 'reativar' ? null : ocupado}
          onEscolher={executar}
          onVoltar={() => setRemovendo(false)}
        />
      )}
      {aviso && (
        <Text size="sm" className="font-nunito-semibold text-destructive">
          {aviso}
        </Text>
      )}

      {cao.remedios.length > 0 && (
        <View className="gap-2 rounded-2xl bg-lilac-soft p-3">
          {cao.remedios.map((remedio) => (
            <View key={remedio.id} className="flex-row gap-2">
              <PillIcon size={18} weight="duotone" color={colors.lilac} />
              <View className="flex-1">
                <Text className="font-nunito-bold">
                  {remedio.remedio}
                  {remedio.dose ? ` · ${remedio.dose}` : ''}
                </Text>
                <Text size="sm" className="text-muted-foreground">
                  {[remedio.horarios.join(', '), remedio.instrucoes].filter(Boolean).join(' · ')}
                </Text>
              </View>
            </View>
          ))}
        </View>
      )}

      {detalhes
        .filter(([, texto]) => texto)
        .map(([titulo, texto]) => (
          <Detalhe key={titulo} titulo={titulo}>
            {texto}
          </Detalhe>
        ))}

      {!cao.ativo && (
        <Button
          variant="outline"
          size="sm"
          className="self-start rounded-full"
          onPress={() => executar('reativar')}
          isDisabled={ocupado !== null}>
          {ocupado === 'reativar' && <ButtonSpinner color={colors.text} />}
          <ButtonText className="font-nunito-bold">Reativar</ButtonText>
        </Button>
      )}
    </Card>
  );
}

function Detalhe({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <View className="gap-0.5">
      <Text size="sm" className="font-nunito-bold text-muted-foreground">
        {titulo}
      </Text>
      <Text>{children}</Text>
    </View>
  );
}

function Linha({ icon: LinhaIcon, texto }: { icon: Icon; texto: string }) {
  const { colors } = useTheme();
  return (
    <View className="flex-row items-start gap-3">
      <LinhaIcon size={20} weight="duotone" color={colors.textSecondary} />
      <Text className="flex-1">{texto}</Text>
    </View>
  );
}
