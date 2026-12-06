import { View } from 'react-native';

import { Button, ButtonSpinner, ButtonText } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useTheme } from '@/hooks/use-theme';

export type AcaoDeRemover = 'faleceu' | 'nao_frequenta' | 'apagar';

type RemoverCaoProps = {
  nome: string;
  /** Ação em andamento, para mostrar o carregando no botão certo. */
  ocupado: AcaoDeRemover | null;
  onEscolher: (acao: AcaoDeRemover) => void;
  onVoltar: () => void;
};

/** Escolha de como tirar um cão da lista do tutor. */
export function RemoverCao({ nome, ocupado, onEscolher, onVoltar }: RemoverCaoProps) {
  const { colors } = useTheme();
  const desabilitado = ocupado !== null;

  return (
    <View className="gap-3 rounded-2xl bg-destructive-soft p-3">
      <Text className="font-nunito-bold">Tirar {nome} da lista?</Text>

      <View className="gap-1">
        <Button variant="outline" className="self-start rounded-full" onPress={() => onEscolher('faleceu')} isDisabled={desabilitado}>
          {ocupado === 'faleceu' && <ButtonSpinner color={colors.text} />}
          <ButtonText className="font-nunito-bold">Faleceu</ButtonText>
        </Button>
        <Text size="xs" className="text-muted-foreground">
          Sai da lista e das reservas novas. O histórico de estadias continua guardado.
        </Text>
      </View>

      <View className="gap-1">
        <Button
          variant="outline"
          className="self-start rounded-full"
          onPress={() => onEscolher('nao_frequenta')}
          isDisabled={desabilitado}>
          {ocupado === 'nao_frequenta' && <ButtonSpinner color={colors.text} />}
          <ButtonText className="font-nunito-bold">Não frequenta mais</ButtonText>
        </Button>
        <Text size="xs" className="text-muted-foreground">
          Mesma coisa, para quando o cão deixou de vir. Dá para reativar depois.
        </Text>
      </View>

      <View className="gap-1">
        <Button variant="destructive" className="self-start rounded-full" onPress={() => onEscolher('apagar')} isDisabled={desabilitado}>
          {ocupado === 'apagar' && <ButtonSpinner color="#fff" />}
          <ButtonText className="font-nunito-bold">Apagar cadastro</ButtonText>
        </Button>
        <Text size="xs" className="text-muted-foreground">
          Só para cadastro feito por engano, de um cão que nunca teve reserva. Não dá para desfazer.
        </Text>
      </View>

      <Button variant="ghost" className="self-start rounded-full" onPress={onVoltar} isDisabled={desabilitado}>
        <ButtonText className="font-nunito-bold">Voltar</ButtonText>
      </Button>
    </View>
  );
}
