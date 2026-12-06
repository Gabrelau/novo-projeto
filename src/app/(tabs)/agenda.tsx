import { CaretLeftIcon, CaretRightIcon, PlusIcon, StarIcon } from '@/components/icons';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { EstadoConsulta, ListaVazia } from '@/components/estado-consulta';
import { PetAvatar } from '@/components/pet-avatar';
import { Screen } from '@/components/screen';
import { Segmented } from '@/components/segmented';
import { Tag } from '@/components/tag';
import { Button, ButtonText } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Heading } from '@/components/ui/heading';
import { Progress, ProgressFilledTrack } from '@/components/ui/progress';
import { Text } from '@/components/ui/text';
import {
  buscarListaDeEspera,
  buscarOrcamentosPendentes,
  buscarReservas,
  buscarTemporadas,
  ehAltaTemporada,
  esperaNoDia,
  hospedesDoDia,
  reservasNoDia,
  type OrcamentoPendente,
  type Reserva,
} from '@/data/reservas';
import { useConsulta } from '@/hooks/use-consulta';
import { useNegocio } from '@/hooks/use-session';
import { useTheme } from '@/hooks/use-theme';
import { comMaiuscula, diaISO, diasEntre, horaDe } from '@/lib/datas';
import { brl, plural } from '@/lib/formato';

type Visao = 'mes' | 'semana' | 'dia';

const DIAS_DA_SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

function nivel(ocupadas: number, capacidade: number) {
  if (ocupadas >= capacidade) return { bg: 'bg-destructive', soft: 'bg-destructive-soft', label: 'Lotado' };
  if (ocupadas / capacidade >= 0.8) return { bg: 'bg-sun', soft: 'bg-sun-soft', label: 'Quase cheio' };
  return { bg: 'bg-mint', soft: 'bg-mint-soft', label: 'Com vagas' };
}

export default function AgendaScreen() {
  const { colors } = useTheme();
  const negocio = useNegocio();
  const hoje = new Date();
  const [visao, setVisao] = useState<Visao>('mes');
  const [mesVisivel, setMesVisivel] = useState({ ano: hoje.getFullYear(), mes: hoje.getMonth() });
  const [diaSelecionado, setDiaSelecionado] = useState(hoje.getDate());

  const { ano, mes } = mesVisivel;
  const diasNoMes = new Date(ano, mes + 1, 0).getDate();
  const primeiroDiaDaSemana = new Date(ano, mes, 1).getDay();
  const nomeDoMes = comMaiuscula(new Date(ano, mes, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }));

  const buscar = useCallback(async () => {
    const inicio = new Date(ano, mes, 1);
    const fim = new Date(ano, mes + 1, 1);
    const [reservas, temporadas, espera, orcamentos] = await Promise.all([
      buscarReservas(negocio.id, inicio, fim),
      buscarTemporadas(negocio.id, inicio, new Date(ano, mes + 1, 0)),
      buscarListaDeEspera(negocio.id, inicio, fim),
      buscarOrcamentosPendentes(negocio.id),
    ]);
    return { ano, mes, reservas, temporadas, espera, orcamentos };
  }, [negocio.id, ano, mes]);

  const { dados, erro, carregando, recarregar } = useConsulta(buscar);
  // Ao trocar de mês, os dados do mês anterior não servem para este.
  const dadosDoMes = dados && dados.ano === ano && dados.mes === mes ? dados : null;

  const mudarMes = (passo: number) => {
    const novo = new Date(ano, mes + passo, 1);
    const ehMesAtual = novo.getFullYear() === hoje.getFullYear() && novo.getMonth() === hoje.getMonth();
    setMesVisivel({ ano: novo.getFullYear(), mes: novo.getMonth() });
    setDiaSelecionado(ehMesAtual ? hoje.getDate() : 1);
  };

  const ocupacao = (dia: number) =>
    dadosDoMes ? hospedesDoDia(dadosDoMes.reservas, new Date(ano, mes, dia), negocio.horario_corte).total : 0;
  const alta = (dia: number) => !!dadosDoMes && ehAltaTemporada(dadosDoMes.temporadas, new Date(ano, mes, dia));

  const celulas: (number | null)[] = [
    ...Array.from({ length: primeiroDiaDaSemana }, () => null),
    ...Array.from({ length: diasNoMes }, (_, i) => i + 1),
  ];
  while (celulas.length % 7 !== 0) celulas.push(null);

  const inicioDaSemana = Math.max(1, diaSelecionado - new Date(ano, mes, diaSelecionado).getDay());
  const diasDaSemana = Array.from({ length: 7 }, (_, i) => inicioDaSemana + i).filter((d) => d <= diasNoMes);

  return (
    <Screen
      title="Agenda"
      subtitle="Hospedagens e vagas"
      onAtualizar={recarregar}
      aside={
        <Button
          className="rounded-full"
          onPress={() =>
            router.push({ pathname: '/reserva/nova', params: { dia: diaISO(new Date(ano, mes, diaSelecionado)) } })
          }>
          <PlusIcon size={16} weight="bold" color={colors.onPrimary} />
          <ButtonText className="font-nunito-bold">Reserva</ButtonText>
        </Button>
      }>
      <Segmented<Visao>
        value={visao}
        onChange={setVisao}
        options={[
          { value: 'mes', label: 'Mês' },
          { value: 'semana', label: 'Semana' },
          { value: 'dia', label: 'Dia' },
        ]}
      />

      {visao === 'mes' && (
        <Card className="gap-3 rounded-3xl">
          <View className="flex-row items-center justify-between">
            <Pressable onPress={() => mudarMes(-1)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Mês anterior">
              <CaretLeftIcon size={20} color={colors.textSecondary} />
            </Pressable>
            <View className="flex-row items-center gap-2">
              <Heading size="md" className="font-nunito-bold font-normal">
                {nomeDoMes}
              </Heading>
              {carregando && <ActivityIndicator size="small" color={colors.primary} />}
            </View>
            <Pressable onPress={() => mudarMes(1)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Próximo mês">
              <CaretRightIcon size={20} color={colors.textSecondary} />
            </Pressable>
          </View>
          <View className="flex-row">
            {DIAS_DA_SEMANA.map((d, i) => (
              <Text key={i} size="xs" className="flex-1 text-center font-nunito-bold text-muted-foreground">
                {d}
              </Text>
            ))}
          </View>
          <View className="flex-row flex-wrap">
            {celulas.map((dia, i) => {
              if (dia === null) return <View key={`vazio-${i}`} className="aspect-square w-[14.28%]" />;
              const ocupadas = ocupacao(dia);
              const selecionado = dia === diaSelecionado;
              return (
                <Pressable
                  key={dia}
                  onPress={() => setDiaSelecionado(dia)}
                  accessibilityLabel={`Dia ${dia}, ${ocupadas} de ${negocio.capacidade} vagas ocupadas`}
                  className="aspect-square w-[14.28%] p-0.5">
                  <View
                    className={`flex-1 items-center justify-center gap-1 rounded-2xl ${
                      selecionado ? 'bg-primary' : alta(dia) ? 'bg-sun-soft' : ''
                    }`}>
                    <Text
                      size="sm"
                      className={`font-nunito-bold ${selecionado ? 'text-primary-foreground' : 'text-foreground'}`}>
                      {dia}
                    </Text>
                    <View
                      className={`h-1.5 w-1.5 rounded-full ${
                        dadosDoMes ? nivel(ocupadas, negocio.capacidade).bg : 'bg-transparent'
                      }`}
                    />
                  </View>
                </Pressable>
              );
            })}
          </View>
          <View className="flex-row flex-wrap gap-x-4 gap-y-1">
            <Legenda className="bg-mint" texto="Com vagas" />
            <Legenda className="bg-sun" texto="Quase cheio" />
            <Legenda className="bg-destructive" texto="Lotado" />
            <View className="flex-row items-center gap-1.5">
              <View className="h-3 w-3 rounded bg-sun-soft" />
              <Text size="xs" className="text-muted-foreground">
                Alta temporada
              </Text>
            </View>
          </View>
        </Card>
      )}

      <EstadoConsulta temDados={!!dadosDoMes} erro={erro} tentarDeNovo={recarregar} />

      {visao === 'semana' && dadosDoMes && (
        <Card className="gap-3 rounded-3xl">
          {diasDaSemana.map((dia) => {
            const ocupadas = ocupacao(dia);
            const data = new Date(ano, mes, dia);
            const { bg, soft } = nivel(ocupadas, negocio.capacidade);
            return (
              <Pressable key={dia} onPress={() => setDiaSelecionado(dia)} className="flex-row items-center gap-3">
                <View
                  className={`h-12 w-12 items-center justify-center rounded-2xl ${
                    dia === diaSelecionado ? 'bg-primary' : 'bg-muted'
                  }`}>
                  <Text
                    size="xs"
                    className={dia === diaSelecionado ? 'text-primary-foreground' : 'text-muted-foreground'}>
                    {data.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')}
                  </Text>
                  <Text
                    className={`font-nunito-extrabold ${
                      dia === diaSelecionado ? 'text-primary-foreground' : 'text-foreground'
                    }`}>
                    {dia}
                  </Text>
                </View>
                <View className="flex-1 gap-1.5">
                  <View className="flex-row items-center justify-between">
                    <Text className="font-nunito-bold">
                      {ocupadas} de {negocio.capacidade} vagas
                    </Text>
                    {alta(dia) && <Tag label="Alta temporada" tone="sun" icon={StarIcon} />}
                  </View>
                  <Progress value={Math.min(100, (ocupadas / negocio.capacidade) * 100)} className={`h-2 ${soft}`}>
                    <ProgressFilledTrack className={`rounded-full ${bg}`} />
                  </Progress>
                </View>
              </Pressable>
            );
          })}
        </Card>
      )}

      {dadosDoMes && (
        <DiaSelecionado
          data={new Date(ano, mes, diaSelecionado)}
          reservas={reservasNoDia(dadosDoMes.reservas, new Date(ano, mes, diaSelecionado))}
          total={ocupacao(diaSelecionado)}
          alta={alta(diaSelecionado)}
          naEspera={esperaNoDia(dadosDoMes.espera, new Date(ano, mes, diaSelecionado), negocio.horario_corte)}
        />
      )}

      {dadosDoMes && dadosDoMes.orcamentos.length > 0 && <OrcamentosPendentes orcamentos={dadosDoMes.orcamentos} />}
    </Screen>
  );
}

function Legenda({ className, texto }: { className: string; texto: string }) {
  return (
    <View className="flex-row items-center gap-1.5">
      <View className={`h-2 w-2 rounded-full ${className}`} />
      <Text size="xs" className="text-muted-foreground">
        {texto}
      </Text>
    </View>
  );
}

/** "Entra às 14:00 · sai dia 12 às 12:00", relativo ao dia mostrado. */
function horariosNoDia(reserva: Reserva, dia: Date) {
  const mesmoDia = (data: Date) => diasEntre(dia, data) === 0;
  const quando = (data: Date) => (mesmoDia(data) ? `às ${horaDe(data)}` : `dia ${data.getDate()} às ${horaDe(data)}`);
  return `Entra ${quando(reserva.entrada)} · sai ${quando(reserva.saida)}`;
}

function OrcamentosPendentes({ orcamentos }: { orcamentos: OrcamentoPendente[] }) {
  const { colors } = useTheme();
  return (
    <Card className="gap-3 rounded-3xl">
      <View className="flex-row items-center gap-2">
        <Heading size="md" className="flex-1 font-nunito-bold font-normal">
          Orçamentos aguardando
        </Heading>
        <Tag label={String(orcamentos.length)} tone="sun" />
      </View>
      {orcamentos.map((orcamento) => (
        <Pressable
          key={orcamento.id}
          onPress={() => router.push({ pathname: '/reserva/[id]', params: { id: orcamento.id } })}
          accessibilityRole="button"
          className="flex-row items-center gap-3">
          <View className="flex-1">
            <Text className="font-nunito-bold">
              {orcamento.tutor} · {orcamento.caes.join(' e ')}
            </Text>
            <Text size="sm" className="text-muted-foreground">
              {orcamento.servico} · {orcamento.entrada.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} a{' '}
              {orcamento.saida.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}
              {orcamento.valor !== null ? ` · ${brl(orcamento.valor)}` : ''}
            </Text>
          </View>
          <CaretRightIcon size={16} color={colors.textSecondary} />
        </Pressable>
      ))}
    </Card>
  );
}

type DiaSelecionadoProps = {
  data: Date;
  /** Reservas que passam pelo dia. */
  reservas: Reserva[];
  /** Cães ocupando vaga no dia. */
  total: number;
  alta: boolean;
  naEspera: number;
};

function DiaSelecionado({ data, reservas, total, alta, naEspera }: DiaSelecionadoProps) {
  const { colors } = useTheme();
  const { capacidade } = useNegocio();
  const titulo = comMaiuscula(data.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }));

  return (
    <Card className="gap-3 rounded-3xl">
      <View className="gap-1">
        <Heading size="md" className="font-nunito-bold font-normal">
          {titulo}
        </Heading>
        <View className="flex-row flex-wrap gap-2">
          <Tag label={`${total} de ${capacidade} vagas`} tone={total >= capacidade ? 'danger' : 'mint'} />
          {alta && <Tag label="Alta temporada" tone="sun" icon={StarIcon} />}
          {naEspera > 0 && <Tag label={`Lista de espera: ${naEspera}`} tone="lilac" />}
        </View>
      </View>
      {reservas.length === 0 && <ListaVazia texto="Nenhum hóspede neste dia." />}
      {reservas.map((reserva) => (
        <Pressable
          key={reserva.id}
          onPress={() => router.push({ pathname: '/reserva/[id]', params: { id: reserva.id } })}
          accessibilityRole="button"
          accessibilityLabel={`Abrir a reserva de ${reserva.tutor.nome}`}
          className="gap-2 rounded-2xl bg-muted p-3">
          <View className="flex-row items-center gap-2">
            <View className="flex-1">
              <Text size="sm" className="font-nunito-bold text-muted-foreground">
                {reserva.tutor.nome} · {reserva.servico} · {plural(reserva.caes.length, 'pet')}
              </Text>
              <Text size="xs" className="text-muted-foreground">
                {horariosNoDia(reserva, data)}
              </Text>
            </View>
            <CaretRightIcon size={16} color={colors.textSecondary} />
          </View>
          {reserva.caes.map((pet) => (
            <View key={pet.id} className="flex-row items-center gap-3">
              <PetAvatar look={pet.look} size={40} />
              <View className="flex-1">
                <Text className="font-nunito-bold">{pet.nome}</Text>
                <Text size="sm" className="text-muted-foreground">
                  {pet.descricao}
                </Text>
              </View>
              {pet.especial && <Tag label="Especial" tone="lilac" icon={StarIcon} />}
            </View>
          ))}
        </Pressable>
      ))}
    </Card>
  );
}
