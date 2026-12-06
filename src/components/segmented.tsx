import { Pressable, View } from 'react-native';

import { Text } from '@/components/ui/text';

type SegmentedProps<T extends string> = {
  options: { value: T; label: string }[];
  /** null: nenhuma opção marcada. */
  value: T | null;
  onChange: (value: T) => void;
  /** Tocar de novo na opção marcada desmarca (para campos opcionais). */
  onClear?: () => void;
  /** Nome do grupo para leitores de tela. */
  label?: string;
};

/** Grupo de botões em que só um fica selecionado (ex.: Mês, Semana, Dia). */
export function Segmented<T extends string>({ options, value, onChange, onClear, label }: SegmentedProps<T>) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} className="flex-row gap-1 rounded-full bg-muted p-1">
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => (selected && onClear ? onClear() : onChange(option.value))}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            className={`flex-1 items-center rounded-full py-2 ${selected ? 'bg-card' : ''}`}>
            <Text
              size="sm"
              className={selected ? 'font-nunito-bold text-foreground' : 'font-nunito-semibold text-muted-foreground'}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
