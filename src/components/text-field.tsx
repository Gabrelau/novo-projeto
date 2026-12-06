import type { ComponentProps } from 'react';
import { View } from 'react-native';

import { Input, InputField } from '@/components/ui/input';
import { Text } from '@/components/ui/text';

type TextFieldProps = ComponentProps<typeof InputField> & {
  label: string;
  /** Texto pequeno ao lado do rótulo, como "opcional". */
  hint?: string;
  /** Mensagem em vermelho embaixo do campo. */
  error?: string | null;
  inputClassName?: string;
};

/** Campo de texto com rótulo e mensagem de erro. Com `multiline`, vira uma caixa de várias linhas. */
export function TextField({ label, hint, error, inputClassName, editable = true, multiline, ...props }: TextFieldProps) {
  return (
    <View className="gap-1.5">
      <Text size="sm" className="font-nunito-bold text-foreground">
        {label}
        {hint && <Text size="sm" className="font-nunito text-muted-foreground"> · {hint}</Text>}
      </Text>
      <Input
        isInvalid={!!error}
        isDisabled={!editable}
        className={`rounded-2xl bg-card px-4 ${multiline ? 'h-24 items-start py-3' : 'h-12'}`}>
        <InputField
          editable={editable}
          multiline={multiline}
          textAlignVertical={multiline ? 'top' : undefined}
          className={`font-nunito text-base ${inputClassName ?? ''}`}
          accessibilityLabel={label}
          {...props}
        />
      </Input>
      {error && (
        <Text size="sm" className="font-nunito-semibold text-destructive">
          {error}
        </Text>
      )}
    </View>
  );
}
