import {
  BowlFoodIcon,
  CheckIcon,
  ListChecksIcon,
  PawPrintIcon,
  PillIcon,
  SignInIcon,
  SignOutIcon,
  type Icon,
} from '@/components/icons';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';

import { EstadoConsulta, ListaVazia } from '@/components/estado-consulta';
import { IconBubble } from '@/components/icon-bubble';
import { Cat } from '@/components/illustrations/cat';
import { Dog } from '@/components/illustrations/dog';
import { PetAvatar } from '@/components/pet-avatar';
import { Screen } from '@/components/screen';
import { Tag } from '@/components/tag';
import type { Tone } from '@/components/tone';
import { Card } from '@/components/ui/card';
import { Heading } from '@/components/ui/heading';
import { Progress, ProgressFilledTrack } from '@/components/ui/progress';
import { Text } from '@/components/ui/text';
import { buscarCobrancasAbertas, type CobrancaAberta } from '@/data/financeiro';
import type { Pet } from '@/data/pets';
import { buscarReservas, hospedesDoDia, type Reserva } from '@/data/reservas';
import { buscarTarefas, marcarTarefa, type Tarefa } from '@/data/tarefas';
import { useConsulta } from '@/hooks/use-consulta';
import { useNegocio } from '@/hooks/use-session';
import { useTheme } from '@/hooks/use-theme';
import { comMaiuscula, diasEntre, horaDe, inicioDoDia, somarDias } from '@/lib/datas';
import { mensagemDeErro } from '@/lib/erros';
import { brl, plural } from '@/lib/formato';

function saudacao() {
  const hora = new Date().getHours();
  if (hora < 12) return 'Bom dia!';
  if (hora < 18) return 'Boa tarde!';
  return 'Boa noite!';
}

function dataPorExtenso() {
  return comMaiuscula(new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }));
}

const iconeDaTarefa: Record<Tarefa['tipo'], { icon: Icon; tone: Tone }> = {
  refeicao: { icon: BowlFoodIcon, tone: 'sun' },
  remedio: { icon: PillIcon, tone: 'lilac' },
  passeio: { icon: PawPrintIcon, tone: 'primary' },
  outra: { icon: ListChecksIcon, tone: 'mint' },
};

type Movimento = { chave: string; reservaId: string; pet: Pet; horario: string; nota: string; alerta: boolean };

export default function HojeScreen() {
  const negocio = useNegocio();

  const buscar = useCallback(async () => {
    const hoje = inicioDoDia(new Date());
    const [reservas, tarefas, cobrancas] = await Promise.all([
      buscarReservas(negocio.id, hoje, somarDias(hoje, 1)),
      buscarTarefas(negocio.id, hoje),
      buscarCobrancasAbertas(negocio.id),
    ]);
    return { hoje, reservas, tarefas, cobrancas };
  }, [negocio.id]);

  const { dados, erro, recarregar } = useConsulta(buscar);

  return (
    <Screen title={saudacao()} subtitle={dataPorExtenso()} onAtualizar={recarregar}>
      <EstadoConsulta temDados={!!dados} erro={erro} tentarDeNovo={recarregar} />
      {dados && <ConteudoDeHoje {...dados} />}
    </Screen>
  );
}

type ConteudoDeHojeProps = {
  hoje: Date;
  reservas: Reserva[];
  tarefas: Tarefa[];
  cobrancas: CobrancaAberta[];
};

function ConteudoDeHoje({ hoje, reservas, tarefas, cobrancas }: ConteudoDeHojeProps) {
  const negocio = useNegocio();
  const ocupadas = hospedesDoDia(reservas, hoje, negocio.horario_corte).total;

  const emAberto = new Set(cobrancas.map((c) => c.reservaId));
  const ehHoje = (momento: Date) => diasEntre(hoje, momento) === 0;

  const entradas: Movimento[] = reservas
    .filter((r) => ehHoje(r.entrada))
    .flatMap((r) =>
      r.caes.map((pet) => ({
        chave: `${r.id}-${pet.id}`,
        reservaId: r.id,
        pet,
        horario: horaDe(r.entrada),
        nota: emAberto.has(r.id) ? 'Pagamento pendente' : r.servico,
        alerta: emAberto.has(r.id),
      })),
    );
  const saidas: Movimento[] = reservas
    .filter((r) => ehHoje(r.saida))
    .flatMap((r) =>
      r.caes.map((pet) => ({
        chave: `${r.id}-${pet.id}`,
        reservaId: r.id,
        pet,
        horario: horaDe(r.saida),
        nota: pet.pertences ? plural(pet.pertences, 'pertence') : r.servico,
        alerta: false,
      })),
    );
  const pagamentosHoje = cobrancas.filter((c) => diasEntre(hoje, c.vencimento) === 0);

  return (
    <>
      <Card className="flex-row items-end overflow-hidden rounded-3xl border-0 bg-accent">
        <View className="flex-1 gap-1 pb-1">
          <Text className="font-nunito-extrabold text-xs tracking-wider text-primary">HOSPEDAGEM HOJE</Text>
          <Heading size="3xl" className="font-heading font-normal">
            {ocupadas} de {negocio.capacidade}
          </Heading>
          <Text className="text-muted-foreground">vagas ocupadas</Text>
          <Progress value={Math.min(100, (ocupadas / negocio.capacidade) * 100)} className="mt-1 h-2.5 bg-card">
            <ProgressFilledTrack className="rounded-full" />
          </Progress>
        </View>
        <View className="-mb-4 -mr-2 flex-row items-end">
          <View className="z-10 -mr-6">
            <Cat size={64} coat="laranja" happy />
          </View>
          <Dog size={92} coat="caramelo" />
        </View>
      </Card>

      <View className="flex-row flex-wrap gap-4">
        <MovementCard title="Entradas" icon={SignInIcon} tone="mint" items={entradas} vazio="Nenhuma entrada hoje." />
        <MovementCard title="Saídas" icon={SignOutIcon} tone="lilac" items={saidas} vazio="Nenhuma saída hoje." />
      </View>

      <Rotina tarefas={tarefas} />

      <Card className="gap-3 rounded-3xl">
        <View className="flex-row items-center justify-between">
          <Heading size="md" className="font-nunito-bold font-normal">
            Pagamentos de hoje
          </Heading>
          {pagamentosHoje.length > 0 && (
            <Tag label={brl(pagamentosHoje.reduce((soma, c) => soma + c.valor, 0))} tone="sun" />
          )}
        </View>
        {pagamentosHoje.length === 0 && <ListaVazia texto="Nenhum pagamento vence hoje." />}
        {pagamentosHoje.map((cobranca) => (
          <View key={cobranca.id} className="flex-row items-center gap-3">
            <View className="flex-1">
              <Text className="font-nunito-bold">{cobranca.descricao}</Text>
              <Text size="sm" className="text-muted-foreground">
                {cobranca.tutor}
              </Text>
            </View>
            <Text className="font-nunito-bold">{brl(cobranca.valor)}</Text>
          </View>
        ))}
      </Card>
    </>
  );
}

function Rotina({ tarefas }: { tarefas: Tarefa[] }) {
  const { colors } = useTheme();
  // Marcações feitas nesta tela, mostradas antes de o banco confirmar.
  const [marcadas, setMarcadas] = useState<Record<string, boolean>>({});
  const [aviso, setAviso] = useState<string | null>(null);

  const estaFeita = (tarefa: Tarefa) => marcadas[tarefa.id] ?? tarefa.feita;
  const totalFeitas = tarefas.filter(estaFeita).length;

  const alternar = async (tarefa: Tarefa) => {
    const feita = !estaFeita(tarefa);
    setMarcadas((atual) => ({ ...atual, [tarefa.id]: feita }));
    setAviso(null);
    try {
      await marcarTarefa(tarefa.id, feita);
    } catch (erro) {
      setMarcadas((atual) => ({ ...atual, [tarefa.id]: !feita }));
      setAviso(`Não deu para salvar "${tarefa.titulo}": ${mensagemDeErro(erro)}`);
    }
  };

  return (
    <Card className="gap-3 rounded-3xl">
      <View className="flex-row items-center justify-between">
        <Heading size="md" className="font-nunito-bold font-normal">
          Rotina do dia
        </Heading>
        {tarefas.length > 0 && (
          <Text size="sm" className="text-muted-foreground">
            {totalFeitas} de {tarefas.length} feitas
          </Text>
        )}
      </View>
      {tarefas.length === 0 && <ListaVazia texto="Nenhuma tarefa para hoje." />}
      {tarefas.map((tarefa) => {
        const feita = estaFeita(tarefa);
        const { icon, tone } = iconeDaTarefa[tarefa.tipo];
        const detalhe = [tarefa.horario, tarefa.detalhe].filter(Boolean).join(' · ');
        return (
          <Pressable
            key={tarefa.id}
            onPress={() => alternar(tarefa)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: feita }}
            className="flex-row items-center gap-3">
            <View
              className={`h-7 w-7 items-center justify-center rounded-lg border-2 ${
                feita ? 'border-mint bg-mint' : 'border-border'
              }`}>
              {feita && <CheckIcon size={16} weight="bold" color={colors.surface} />}
            </View>
            <IconBubble icon={icon} tone={tone} size={36} />
            <View className="flex-1">
              <Text className={`font-nunito-bold ${feita ? 'text-muted-foreground line-through' : ''}`}>
                {tarefa.titulo}
              </Text>
              {detalhe ? (
                <Text size="sm" className="text-muted-foreground">
                  {detalhe}
                </Text>
              ) : null}
            </View>
          </Pressable>
        );
      })}
      {aviso && (
        <Text size="sm" className="font-nunito-semibold text-destructive">
          {aviso}
        </Text>
      )}
    </Card>
  );
}

type MovementCardProps = {
  title: string;
  icon: Icon;
  tone: 'mint' | 'lilac';
  items: Movimento[];
  vazio: string;
};

function MovementCard({ title, icon, tone, items, vazio }: MovementCardProps) {
  return (
    <Card className="min-w-[260px] flex-1 gap-3 rounded-3xl">
      <View className="flex-row items-center gap-2">
        <IconBubble icon={icon} tone={tone} size={36} />
        <Heading size="md" className="font-nunito-bold font-normal">
          {title}
        </Heading>
      </View>
      {items.length === 0 && <ListaVazia texto={vazio} />}
      {items.map((item) => (
        <Pressable
          key={item.chave}
          onPress={() => router.push({ pathname: '/reserva/[id]', params: { id: item.reservaId } })}
          accessibilityRole="button"
          accessibilityLabel={`Abrir a reserva de ${item.pet.nome}`}
          className="flex-row items-center gap-3">
          <PetAvatar look={item.pet.look} size={44} />
          <View className="flex-1">
            <Text className="font-nunito-bold">{item.pet.nome}</Text>
            <Text size="sm" className="text-muted-foreground">
              {item.horario}
            </Text>
          </View>
          <Tag label={item.nota} tone={item.alerta ? 'danger' : 'neutral'} />
        </Pressable>
      ))}
    </Card>
  );
}
