import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';

import {
  CabecalhoModal,
  CamposTutor,
  tutorDaFicha,
  validarTutor,
  type Erros,
  type TutorForm,
} from '@/components/cliente/formulario';
import { EstadoConsulta } from '@/components/estado-consulta';
import { Button, ButtonSpinner, ButtonText } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { atualizarTutor, buscarCliente, type FichaCliente } from '@/data/clientes';
import { useConsulta } from '@/hooks/use-consulta';
import { useTheme } from '@/hooks/use-theme';
import { mensagemDeErro } from '@/lib/erros';

export default function EditarTutorScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const buscar = useCallback(async () => ({ ficha: await buscarCliente(id) }), [id]);
  const { dados, erro, recarregar } = useConsulta(buscar);

  const fechar = () =>
    router.canGoBack() ? router.back() : router.replace({ pathname: '/cliente/[id]', params: { id } });

  if (dados?.ficha) {
    // Os campos começam com os dados do banco e não mudam se a ficha recarregar.
    return <FormularioDoTutor ficha={dados.ficha} onFechar={fechar} />;
  }

  return (
    <View className="flex-1 bg-background pt-safe">
      <CabecalhoModal titulo="Editar tutor" onFechar={fechar} />
      <ScrollView contentContainerClassName="px-4 pb-12 pt-4">
        <View className="w-full max-w-[720px] gap-4 self-center">
          <EstadoConsulta temDados={!!dados} erro={erro} tentarDeNovo={recarregar} />
          {dados && <Text className="text-center text-muted-foreground">Cliente não encontrado.</Text>}
        </View>
      </ScrollView>
    </View>
  );
}

function FormularioDoTutor({ ficha, onFechar }: { ficha: FichaCliente; onFechar: () => void }) {
  const { colors } = useTheme();
  const [tutor, setTutor] = useState<TutorForm>(() => tutorDaFicha(ficha));
  const [erros, setErros] = useState<Erros>({});
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const salvar = async () => {
    const encontrados: Erros = {};
    const dados = validarTutor(tutor, encontrados);
    setErros(encontrados);
    if (Object.keys(encontrados).length) {
      setErroGeral('Confira os campos marcados em vermelho.');
      return;
    }
    setErroGeral(null);
    setSalvando(true);
    try {
      await atualizarTutor(ficha.id, dados);
      onFechar();
    } catch (erro) {
      setErroGeral(mensagemDeErro(erro));
      setSalvando(false);
    }
  };

  return (
    <View className="flex-1 bg-background pt-safe">
      <CabecalhoModal titulo="Editar tutor" onFechar={onFechar} desabilitado={salvando} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerClassName="px-4 pb-12 pt-4">
        <View className="w-full max-w-[720px] gap-4 self-center">
          <CamposTutor tutor={tutor} onMudar={setTutor} erros={erros} desabilitado={salvando} />
          {erroGeral && (
            <Text size="sm" className="font-nunito-semibold text-destructive">
              {erroGeral}
            </Text>
          )}
          <Button size="lg" className="h-12 rounded-2xl" onPress={salvar} isDisabled={salvando}>
            {salvando && <ButtonSpinner color={colors.onPrimary} />}
            <ButtonText className="font-nunito-bold text-base">Salvar</ButtonText>
          </Button>
        </View>
      </ScrollView>
    </View>
  );
}
