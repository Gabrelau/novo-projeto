import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/ui/text';

type OpcaoProps = {
  marcada: boolean;
  onPress: () => void;
  titulo: string;
  detalhe?: string;
  /** Conteúdo extra mostrado embaixo, como campos que só valem para esta opção. */
  children?: ReactNode;
};

/** Opção de escolha única em forma de cartão. */
export function Opcao({ marcada, onPress, titulo, detalhe, children }: OpcaoProps) {
  return (
    <View className={`rounded-2xl border-2 px-4 py-3 ${marcada ? 'border-primary bg-accent' : 'border-border bg-card'}`}>
      <Pressable
        onPress={onPress}
        accessibilityRole="radio"
        accessibilityState={{ selected: marcada }}
        className="flex-row items-center gap-3">
        <View
          className={`h-5 w-5 items-center justify-center rounded-full border-2 ${
            marcada ? 'border-primary' : 'border-border'
          }`}>
          {marcada && <View className="h-2.5 w-2.5 rounded-full bg-primary" />}
        </View>
        <View className="flex-1">
          <Text className="font-nunito-bold">{titulo}</Text>
          {detalhe && (
            <Text size="sm" className="text-muted-foreground">
              {detalhe}
            </Text>
          )}
        </View>
      </Pressable>
      {children}
    </View>
  );
}
