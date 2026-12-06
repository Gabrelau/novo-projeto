import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { CaretLeftIcon, CaretRightIcon } from '@/components/icons';
import { Heading } from '@/components/ui/heading';
import { Text } from '@/components/ui/text';
import { useTheme } from '@/hooks/use-theme';
import { comMaiuscula, diasEntre, inicioDoDia } from '@/lib/datas';

const DIAS_DA_SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

type CalendarioPeriodoProps = {
  inicio: Date | null;
  fim: Date | null;
  /**
   * Chamado a cada toque: o primeiro marca o início (e limpa o fim), o
   * segundo marca o fim. Um dia antes do início vira o novo início.
   */
  onMudar: (inicio: Date, fim: Date | null) => void;
  /** Textos da dica no topo, como "entrada" e "saída". */
  nomes?: { inicio: string; fim: string };
};

/** Calendário de um mês para escolher um período tocando no primeiro e no último dia. */
export function CalendarioPeriodo({ inicio, fim, onMudar, nomes = { inicio: 'início', fim: 'fim' } }: CalendarioPeriodoProps) {
  const { colors } = useTheme();
  const base = inicio ?? new Date();
  const [mesVisivel, setMesVisivel] = useState({ ano: base.getFullYear(), mes: base.getMonth() });
  const { ano, mes } = mesVisivel;

  const hoje = inicioDoDia(new Date());
  const diasNoMes = new Date(ano, mes + 1, 0).getDate();
  const celulas: (Date | null)[] = [
    ...Array.from({ length: new Date(ano, mes, 1).getDay() }, () => null),
    ...Array.from({ length: diasNoMes }, (_, i) => new Date(ano, mes, i + 1)),
  ];
  while (celulas.length % 7 !== 0) celulas.push(null);

  const mudarMes = (passo: number) => {
    const novo = new Date(ano, mes + passo, 1);
    setMesVisivel({ ano: novo.getFullYear(), mes: novo.getMonth() });
  };

  const tocar = (dia: Date) => {
    // Sem início, com período completo ou tocando antes do início: começa de novo.
    if (!inicio || fim || diasEntre(inicio, dia) < 0) onMudar(dia, null);
    else onMudar(inicio, dia);
  };

  const dica = !inicio || fim ? `Toque no dia de ${nomes.inicio}` : `Agora toque no dia de ${nomes.fim}`;
  const nomeDoMes = comMaiuscula(new Date(ano, mes, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }));

  return (
    <View className="gap-3">
      <Text size="sm" className="text-center font-nunito-semibold text-primary">
        {dica}
      </Text>
      <View className="flex-row items-center justify-between">
        <Pressable onPress={() => mudarMes(-1)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Mês anterior">
          <CaretLeftIcon size={20} color={colors.textSecondary} />
        </Pressable>
        <Heading size="sm" className="font-nunito-bold font-normal">
          {nomeDoMes}
        </Heading>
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
          if (!dia) return <View key={`vazio-${i}`} className="aspect-square w-[14.28%]" />;
          const ehInicio = !!inicio && diasEntre(inicio, dia) === 0;
          const ehFim = !!fim && diasEntre(fim, dia) === 0;
          const noMeio = !!inicio && !!fim && diasEntre(inicio, dia) > 0 && diasEntre(dia, fim) > 0;
          const ponta = ehInicio || ehFim;
          const ehHoje = diasEntre(hoje, dia) === 0;
          const rotulo = dia.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
          return (
            <Pressable
              key={dia.getDate()}
              onPress={() => tocar(dia)}
              accessibilityRole="button"
              accessibilityState={{ selected: ponta || noMeio }}
              accessibilityLabel={
                ehInicio ? `${rotulo}, ${nomes.inicio}` : ehFim ? `${rotulo}, ${nomes.fim}` : rotulo
              }
              className={`aspect-square w-[14.28%] py-0.5 ${noMeio ? 'bg-accent' : ''} ${
                ehInicio && fim && !ehFim ? 'rounded-l-full bg-accent' : ''
              } ${ehFim && inicio && !ehInicio ? 'rounded-r-full bg-accent' : ''}`}>
              <View
                className={`flex-1 items-center justify-center rounded-full ${ponta ? 'bg-primary' : ''} ${
                  ehHoje && !ponta ? 'border border-primary' : ''
                }`}>
                <Text
                  size="sm"
                  className={`font-nunito-bold ${ponta ? 'text-primary-foreground' : 'text-foreground'}`}>
                  {dia.getDate()}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
