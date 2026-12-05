import { ActivityIndicator, View } from 'react-native';

import { Dog } from '@/components/illustrations/dog';
import { Button, ButtonText } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Heading } from '@/components/ui/heading';
import { Text } from '@/components/ui/text';
import { useTheme } from '@/hooks/use-theme';

type EstadoConsultaProps = {
  temDados: boolean;
  erro: string | null;
  tentarDeNovo: () => void;
};

/**
 * Carregamento e erro de uma consulta. Sem dados ainda, ocupa o lugar do
 * conteúdo; com dados na tela, um erro ao atualizar vira só um aviso.
 */
export function EstadoConsulta({ temDados, erro, tentarDeNovo }: EstadoConsultaProps) {
  const { colors } = useTheme();

  if (temDados) {
    if (!erro) return null;
    return (
      <Text size="sm" className="text-center font-nunito-semibold text-destructive">
        Não deu para atualizar: {erro}
      </Text>
    );
  }

  if (!erro) {
    return (
      <View className="items-center py-16">
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  return (
    <Card className="items-center gap-2 rounded-3xl py-8">
      <Dog size={96} coat="cinza" tongue={false} />
      <Heading size="md" className="font-nunito-bold font-normal">
        Não conseguimos carregar
      </Heading>
      <Text className="text-center text-muted-foreground">{erro}</Text>
      <Button className="mt-2 rounded-full" onPress={tentarDeNovo}>
        <ButtonText className="font-nunito-bold">Tentar de novo</ButtonText>
      </Button>
    </Card>
  );
}

/** Mensagem curta para uma lista sem itens, dentro de um card. */
export function ListaVazia({ texto }: { texto: string }) {
  return <Text className="text-muted-foreground">{texto}</Text>;
}
