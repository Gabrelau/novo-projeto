import { useState, type PropsWithChildren, type ReactNode } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';

import { Paw } from '@/components/illustrations/paw';
import { Heading } from '@/components/ui/heading';
import { Text } from '@/components/ui/text';
import { useTheme } from '@/hooks/use-theme';

type ScreenProps = PropsWithChildren<{
  title: string;
  subtitle?: string;
  /** Elemento à direita do título, como um desenho ou um botão. */
  aside?: ReactNode;
  /** Liga o "puxar para atualizar"; o indicador gira até a promessa terminar. */
  onAtualizar?: () => Promise<unknown>;
}>;

/** Estrutura padrão das abas: cabeçalho com patinhas de enfeite e conteúdo com rolagem. */
export function Screen({ title, subtitle, aside, onAtualizar, children }: ScreenProps) {
  const { colors } = useTheme();
  // Só o gesto de puxar mostra o indicador; as buscas ao abrir a aba, não.
  const [atualizando, setAtualizando] = useState(false);

  const atualizar = async () => {
    setAtualizando(true);
    try {
      await onAtualizar?.();
    } finally {
      setAtualizando(false);
    }
  };

  return (
    <View className="flex-1 bg-background pt-safe">
      <ScrollView
        contentContainerClassName="px-4 pb-12 pt-4"
        showsVerticalScrollIndicator={false}
        refreshControl={
          onAtualizar ? (
            <RefreshControl
              refreshing={atualizando}
              onRefresh={atualizar}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          ) : undefined
        }>
        <View className="w-full max-w-[720px] gap-4 self-center">
          <View className="flex-row items-center gap-3">
            <View pointerEvents="none" className="absolute inset-0">
              <View className="absolute right-32 top-0">
                <Paw size={18} color={colors.decoration} rotate={-20} />
              </View>
              <View className="absolute right-40 top-9">
                <Paw size={14} color={colors.decoration} rotate={15} />
              </View>
            </View>
            <View className="flex-1 gap-0.5">
              <Heading size="3xl" className="font-heading font-normal">
                {title}
              </Heading>
              {subtitle && <Text className="text-muted-foreground">{subtitle}</Text>}
            </View>
            {aside}
          </View>
          {children}
        </View>
      </ScrollView>
    </View>
  );
}
