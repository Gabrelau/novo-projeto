import {
  BathtubIcon,
  BedIcon,
  CarIcon,
  CaretRightIcon,
  ClockIcon,
  DeviceMobileIcon,
  HouseLineIcon,
  MoonIcon,
  SignOutIcon,
  StarIcon,
  SunIcon,
  TennisBallIcon,
  UsersThreeIcon,
  WalletIcon,
  type Icon,
} from '@/components/icons';
import { router } from 'expo-router';
import { useCallback } from 'react';
import { Pressable, View } from 'react-native';

import { EstadoConsulta, ListaVazia } from '@/components/estado-consulta';
import { IconBubble } from '@/components/icon-bubble';
import { Cat } from '@/components/illustrations/cat';
import { Dog } from '@/components/illustrations/dog';
import { Screen } from '@/components/screen';
import { Tag } from '@/components/tag';
import type { ThemePreference } from '@/components/theme-provider';
import type { Tone } from '@/components/tone';
import { Card } from '@/components/ui/card';
import { Heading } from '@/components/ui/heading';
import { Text } from '@/components/ui/text';
import { buscarTemporadas } from '@/data/reservas';
import { buscarServicos, type Servico } from '@/data/servicos';
import { useConsulta } from '@/hooks/use-consulta';
import { useNegocio, useSession } from '@/hooks/use-session';
import { useTheme } from '@/hooks/use-theme';
import { horarioPorExtenso } from '@/lib/datas';
import type { Enums } from '@/lib/database.types';
import { plural, rotuloModalidade } from '@/lib/formato';

const aparencias: { value: ThemePreference; label: string; icon: Icon }[] = [
  { value: 'system', label: 'Sistema', icon: DeviceMobileIcon },
  { value: 'light', label: 'Claro', icon: SunIcon },
  { value: 'dark', label: 'Escuro', icon: MoonIcon },
];

const iconeDaModalidade: Record<Enums<'modalidade'>, { icon: Icon; tone: Tone }> = {
  estadia: { icon: BedIcon, tone: 'primary' },
  diaria: { icon: HouseLineIcon, tone: 'mint' },
  sessao: { icon: TennisBallIcon, tone: 'lilac' },
  adicional: { icon: CarIcon, tone: 'neutral' },
};

/** Banho e tosa ganha a banheira; as outras sessões ficam com a bolinha. */
function iconeDoServico(servico: Servico) {
  if (servico.modalidade === 'sessao' && /banho|tosa/i.test(servico.nome)) {
    return { icon: BathtubIcon, tone: 'lilac' as const };
  }
  return iconeDaModalidade[servico.modalidade];
}

export default function AjustesScreen() {
  const { colors, preference, setPreference, scheme } = useTheme();
  const { session, sair } = useSession();
  const negocio = useNegocio();

  const buscar = useCallback(async () => {
    const hoje = new Date();
    const [servicos, temporadas] = await Promise.all([
      buscarServicos(negocio.id),
      // Só as que ainda não acabaram.
      buscarTemporadas(negocio.id, hoje, new Date(hoje.getFullYear() + 100, 0, 1)),
    ]);
    return { servicos, temporadas };
  }, [negocio.id]);
  const { dados, erro, recarregar } = useConsulta(buscar);

  const horario = horarioPorExtenso(negocio.horario_corte);
  const abrirHospedagem = () => router.push('/negocio/hospedagem');
  const rotuloCobranca =
    negocio.forma_cobranca === 'sinal_e_restante'
      ? `Sinal de ${Number(negocio.sinal_percentual)}%`
      : negocio.forma_cobranca === 'na_entrada'
        ? 'Na entrada'
        : 'Na saída';
  const temporadas = dados ? (dados.temporadas.length ? plural(dados.temporadas.length, 'período') : 'Nenhuma') : '…';

  return (
    <Screen title="Ajustes" subtitle={negocio.nome} onAtualizar={recarregar}>
      <Card className="gap-4 rounded-3xl">
        <View className="flex-row items-center justify-between">
          <View className="gap-0.5">
            <Heading size="md" className="font-nunito-bold font-normal">
              Aparência
            </Heading>
            <Text size="sm" className="text-muted-foreground">
              {scheme === 'dark' ? 'Modo escuro ativo' : 'Modo claro ativo'}
            </Text>
          </View>
          <View className="flex-row items-end">
            {scheme === 'dark' ? <Cat size={56} coat="preto" happy /> : <Dog size={56} coat="caramelo" />}
          </View>
        </View>
        <View className="flex-row gap-3">
          {aparencias.map(({ value, label, icon: OptionIcon }) => {
            const selecionado = preference === value;
            return (
              <Pressable
                key={value}
                onPress={() => setPreference(value)}
                accessibilityRole="radio"
                accessibilityState={{ selected: selecionado }}
                className={`flex-1 items-center gap-2 rounded-2xl border-2 py-4 ${
                  selecionado ? 'border-primary bg-accent' : 'border-border bg-muted'
                }`}>
                <OptionIcon
                  size={26}
                  weight={selecionado ? 'fill' : 'regular'}
                  color={selecionado ? colors.primary : colors.textSecondary}
                />
                <Text
                  size="sm"
                  className={selecionado ? 'font-nunito-bold text-foreground' : 'font-nunito-semibold text-muted-foreground'}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Card>

      <Card className="gap-1 rounded-3xl">
        <Heading size="md" className="mb-2 font-nunito-bold font-normal">
          Hospedagem
        </Heading>
        <Linha
          icon={UsersThreeIcon}
          tone="primary"
          titulo="Capacidade"
          valor={plural(negocio.capacidade, 'cão', 'cães')}
          onPress={abrirHospedagem}
        />
        <Linha
          icon={ClockIcon}
          tone="lilac"
          titulo="Horário da diária"
          valor={`${horario} às ${horario}`}
          onPress={abrirHospedagem}
        />
        <Linha icon={WalletIcon} tone="mint" titulo="Cobrança" valor={rotuloCobranca} onPress={abrirHospedagem} />
        <Linha
          icon={StarIcon}
          tone="sun"
          titulo="Alta temporada"
          valor={temporadas}
          onPress={() => router.push('/negocio/temporadas')}
        />
      </Card>

      <Card className="gap-1 rounded-3xl">
        <Heading size="md" className="mb-2 font-nunito-bold font-normal">
          Serviços
        </Heading>
        <EstadoConsulta temDados={!!dados} erro={erro} tentarDeNovo={recarregar} />
        {dados?.servicos.length === 0 && <ListaVazia texto="Nenhum serviço cadastrado ainda." />}
        {dados?.servicos.map((servico) => {
          const { icon, tone } = iconeDoServico(servico);
          return (
            <Pressable
              key={servico.id}
              onPress={() => router.push({ pathname: '/servico/[id]', params: { id: servico.id } })}
              accessibilityRole="button"
              accessibilityLabel={`Preços de ${servico.nome}`}
              className="flex-row items-center gap-3 py-2">
              <IconBubble icon={icon} tone={tone} size={36} />
              <Text className="flex-1 font-nunito-bold">{servico.nome}</Text>
              <Tag label={rotuloModalidade[servico.modalidade]} />
              <CaretRightIcon size={16} color={colors.textSecondary} />
            </Pressable>
          );
        })}
      </Card>

      <Card className="gap-1 rounded-3xl">
        <Heading size="md" className="mb-2 font-nunito-bold font-normal">
          Conta
        </Heading>
        <Text className="text-muted-foreground">{session?.user.email}</Text>
        <Pressable onPress={sair} accessibilityRole="button" className="mt-2 flex-row items-center gap-3 py-2">
          <IconBubble icon={SignOutIcon} tone="danger" size={36} />
          <Text className="flex-1 font-nunito-bold text-destructive">Sair</Text>
        </Pressable>
      </Card>

      <Text size="xs" className="text-center text-muted-foreground">
        Versão 1.0.0
      </Text>
    </Screen>
  );
}

type LinhaProps = { icon: Icon; tone: Tone; titulo: string; valor: string; onPress: () => void };

function Linha({ icon, tone, titulo, valor, onPress }: LinhaProps) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" className="flex-row items-center gap-3 py-2">
      <IconBubble icon={icon} tone={tone} size={36} />
      <Text className="flex-1 font-nunito-bold">{titulo}</Text>
      <Text className="text-muted-foreground">{valor}</Text>
      <CaretRightIcon size={16} color={colors.textSecondary} />
    </Pressable>
  );
}
