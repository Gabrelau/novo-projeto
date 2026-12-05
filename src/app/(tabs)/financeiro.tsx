import { CalculatorIcon, CheckCircleIcon, WarningIcon } from '@/components/icons';
import { useCallback } from 'react';
import { View } from 'react-native';

import { EstadoConsulta, ListaVazia } from '@/components/estado-consulta';
import { IconBubble } from '@/components/icon-bubble';
import { Dog } from '@/components/illustrations/dog';
import { Screen } from '@/components/screen';
import { Tag } from '@/components/tag';
import { Button, ButtonText } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Heading } from '@/components/ui/heading';
import { Progress, ProgressFilledTrack } from '@/components/ui/progress';
import { Text } from '@/components/ui/text';
import {
  buscarCobrancasAbertas,
  buscarPagamentos,
  buscarUltimosPagamentos,
  type CobrancaAberta,
  type Pagamento,
} from '@/data/financeiro';
import { buscarReservas, hospedesDoDia, type Reserva } from '@/data/reservas';
import { useConsulta } from '@/hooks/use-consulta';
import { useNegocio } from '@/hooks/use-session';
import { useTheme } from '@/hooks/use-theme';
import { diaRelativo, inicioDoDia } from '@/lib/datas';
import { brl, plural } from '@/lib/formato';

export default function FinanceiroScreen() {
  const negocio = useNegocio();
  const nomeDoMes = new Date().toLocaleDateString('pt-BR', { month: 'long' });

  const buscar = useCallback(async () => {
    const hoje = inicioDoDia(new Date());
    const inicioDoMes = new Date(hoje.getFullYear(), hoje.getMonth(), 1);
    const fimDoMes = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 1);
    const [pagamentosDoMes, ultimos, abertas, reservas] = await Promise.all([
      buscarPagamentos(negocio.id, inicioDoMes, fimDoMes),
      buscarUltimosPagamentos(negocio.id, 5),
      buscarCobrancasAbertas(negocio.id),
      buscarReservas(negocio.id, inicioDoMes, fimDoMes),
    ]);
    return { hoje, pagamentosDoMes, ultimos, abertas, reservas };
  }, [negocio.id]);

  const { dados, erro, recarregar } = useConsulta(buscar);

  return (
    <Screen title="Financeiro" subtitle={`Resumo de ${nomeDoMes}`} onAtualizar={recarregar}>
      <EstadoConsulta temDados={!!dados} erro={erro} tentarDeNovo={recarregar} />
      {dados && <ResumoFinanceiro {...dados} />}
    </Screen>
  );
}

/** Média de vagas ocupadas do dia 1 até hoje. */
function ocupacaoMedia(reservas: Reserva[], hoje: Date, capacidade: number, horarioCorte: string) {
  const dias = hoje.getDate();
  let soma = 0;
  for (let dia = 1; dia <= dias; dia++) {
    const data = new Date(hoje.getFullYear(), hoje.getMonth(), dia);
    soma += Math.min(capacidade, hospedesDoDia(reservas, data, horarioCorte).total);
  }
  return soma / (dias * capacidade);
}

type ResumoFinanceiroProps = {
  hoje: Date;
  pagamentosDoMes: Pagamento[];
  ultimos: Pagamento[];
  abertas: CobrancaAberta[];
  reservas: Reserva[];
};

function ResumoFinanceiro({ hoje, pagamentosDoMes, ultimos, abertas, reservas }: ResumoFinanceiroProps) {
  const { colors } = useTheme();
  const negocio = useNegocio();

  const recebido = pagamentosDoMes.reduce((soma, p) => soma + p.valor, 0);
  const aReceber = abertas.reduce((soma, c) => soma + c.valor, 0);
  const atrasadas = abertas.filter((c) => c.atrasada).length;
  const ocupacao = ocupacaoMedia(reservas, hoje, negocio.capacidade, negocio.horario_corte);

  const totalPorServico = new Map<string, number>();
  for (const pagamento of pagamentosDoMes) {
    const servico = pagamento.servico ?? 'Outros';
    totalPorServico.set(servico, (totalPorServico.get(servico) ?? 0) + pagamento.valor);
  }
  const porServico = [...totalPorServico].map(([servico, valor]) => ({ servico, valor })).sort((a, b) => b.valor - a.valor);
  const maiorServico = Math.max(1, ...porServico.map((s) => s.valor));

  return (
    <>
      <Card className="flex-row items-end overflow-hidden rounded-3xl border-0 bg-mint-soft">
        <View className="flex-1 gap-1 pb-1">
          <Text className="font-nunito-extrabold text-xs tracking-wider text-mint">RECEBIDO NO MÊS</Text>
          <Heading size="3xl" className="font-heading font-normal">
            {brl(recebido)}
          </Heading>
          <Text className="text-muted-foreground">
            Falta receber <Text className="font-nunito-bold text-foreground">{brl(aReceber)}</Text>
          </Text>
        </View>
        <View className="-mb-4 -mr-2">
          <Dog size={96} coat="creme" />
        </View>
      </Card>

      <View className="flex-row gap-4">
        <Card className="flex-1 gap-2 rounded-3xl">
          <Text size="sm" className="font-nunito-bold text-muted-foreground">
            Ocupação média
          </Text>
          <Heading size="2xl" className="font-heading font-normal">
            {Math.round(ocupacao * 100)}%
          </Heading>
          <Progress value={ocupacao * 100} className="h-2 bg-muted">
            <ProgressFilledTrack className="rounded-full" />
          </Progress>
        </Card>
        <Card className="flex-1 gap-2 rounded-3xl">
          <Text size="sm" className="font-nunito-bold text-muted-foreground">
            Pendências
          </Text>
          <Heading size="2xl" className="font-heading font-normal">
            {abertas.length}
          </Heading>
          <Text size="sm" className={atrasadas ? 'text-destructive' : 'text-muted-foreground'}>
            {atrasadas ? plural(atrasadas, 'atrasada') : 'Nenhuma atrasada'}
          </Text>
        </Card>
      </View>

      <Button size="lg" variant="secondary" className="h-14 rounded-full bg-accent" onPress={() => {}}>
        <CalculatorIcon size={20} weight="duotone" color={colors.primary} />
        <ButtonText className="font-nunito-bold text-base text-primary">Calcular orçamento</ButtonText>
      </Button>

      <Card className="gap-3 rounded-3xl">
        <Heading size="md" className="font-nunito-bold font-normal">
          A receber
        </Heading>
        {abertas.length === 0 && <ListaVazia texto="Nada em aberto." />}
        {abertas.map((cobranca) => (
          <View key={cobranca.id} className="flex-row items-center gap-3">
            <IconBubble icon={WarningIcon} tone={cobranca.atrasada ? 'danger' : 'sun'} size={36} />
            <View className="flex-1 gap-0.5">
              <Text className="font-nunito-bold">{cobranca.descricao}</Text>
              <Text size="sm" className="text-muted-foreground">
                {cobranca.tutor}
              </Text>
            </View>
            <View className="items-end gap-1">
              <Text className="font-nunito-bold">{brl(cobranca.valor)}</Text>
              <Tag label={diaRelativo(cobranca.vencimento, hoje)} tone={cobranca.atrasada ? 'danger' : 'neutral'} />
            </View>
          </View>
        ))}
      </Card>

      <Card className="gap-3 rounded-3xl">
        <Heading size="md" className="font-nunito-bold font-normal">
          Faturamento por serviço
        </Heading>
        {porServico.length === 0 && <ListaVazia texto="Nenhum pagamento recebido neste mês." />}
        {porServico.map((item) => (
          <View key={item.servico} className="gap-1.5">
            <View className="flex-row justify-between">
              <Text className="font-nunito-semibold">{item.servico}</Text>
              <Text className="font-nunito-bold">{brl(item.valor)}</Text>
            </View>
            <Progress value={(item.valor / maiorServico) * 100} className="h-2 bg-muted">
              <ProgressFilledTrack className="rounded-full bg-lilac" />
            </Progress>
          </View>
        ))}
      </Card>

      <Card className="gap-3 rounded-3xl">
        <Heading size="md" className="font-nunito-bold font-normal">
          Últimos pagamentos
        </Heading>
        {ultimos.length === 0 && <ListaVazia texto="Nenhum pagamento registrado ainda." />}
        {ultimos.map((pagamento) => (
          <View key={pagamento.id} className="flex-row items-center gap-3">
            <IconBubble icon={CheckCircleIcon} tone="mint" size={36} />
            <View className="flex-1 gap-0.5">
              <Text className="font-nunito-bold">{pagamento.descricao}</Text>
              <Text size="sm" className="text-muted-foreground">
                {pagamento.tutor} · {diaRelativo(pagamento.pagoEm, hoje)}
              </Text>
            </View>
            <View className="items-end gap-1">
              <Text className="font-nunito-bold text-mint">+ {brl(pagamento.valor)}</Text>
              <Tag label={pagamento.forma} tone="mint" />
            </View>
          </View>
        ))}
      </Card>
    </>
  );
}
