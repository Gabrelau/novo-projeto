import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import {
  CabecalhoModal,
  CamposTutor,
  CaoCard,
  novoCao,
  tutorVazio,
  validarCao,
  validarTutor,
  type CaoForm,
  type Erros,
  type TutorForm,
} from '@/components/cliente/formulario';
import { PlusIcon } from '@/components/icons';
import { Button, ButtonSpinner, ButtonText } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { criarCliente } from '@/data/clientes';
import { useNegocio } from '@/hooks/use-session';
import { useTheme } from '@/hooks/use-theme';
import { mensagemDeErro } from '@/lib/erros';

export default function NovoClienteScreen() {
  const { colors } = useTheme();
  const negocio = useNegocio();
  const [tutor, setTutor] = useState<TutorForm>(tutorVazio);
  const [caes, setCaes] = useState<CaoForm[]>(() => [novoCao()]);
  const [erros, setErros] = useState<Erros>({});
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  // Na web o modal é uma página própria; se ela foi aberta direto, volta para a lista.
  const fechar = () => (router.canGoBack() ? router.back() : router.replace('/clientes'));

  const mudarCao = (chave: string, mudanca: Partial<CaoForm>) =>
    setCaes((lista) => lista.map((cao) => (cao.chave === chave ? { ...cao, ...mudanca } : cao)));

  const salvar = async () => {
    const encontrados: Erros = {};
    const dados = { ...validarTutor(tutor, encontrados), caes: caes.map((cao) => validarCao(cao, encontrados)) };
    setErros(encontrados);
    if (Object.keys(encontrados).length) {
      setErroGeral('Confira os campos marcados em vermelho.');
      return;
    }
    setErroGeral(null);
    setSalvando(true);
    try {
      await criarCliente(negocio.id, dados);
      fechar();
    } catch (erro) {
      setErroGeral(mensagemDeErro(erro));
      setSalvando(false);
    }
  };

  return (
    <View className="flex-1 bg-background pt-safe">
      <CabecalhoModal titulo="Novo cliente" onFechar={fechar} desabilitado={salvando} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerClassName="px-4 pb-12 pt-4">
        <View className="w-full max-w-[720px] gap-4 self-center">
          <CamposTutor tutor={tutor} onMudar={setTutor} erros={erros} desabilitado={salvando} />

          {caes.map((cao, indice) => (
            <CaoCard
              key={cao.chave}
              cao={cao}
              titulo={caes.length > 1 ? `Cão ${indice + 1}` : 'Cão'}
              erros={erros}
              desabilitado={salvando}
              onMudar={(mudanca) => mudarCao(cao.chave, mudanca)}
              onRemover={() => setCaes((lista) => lista.filter((c) => c.chave !== cao.chave))}
            />
          ))}

          <Button
            variant="outline"
            className="h-12 rounded-2xl"
            onPress={() => setCaes((lista) => [...lista, novoCao()])}
            isDisabled={salvando}>
            <PlusIcon size={16} weight="bold" color={colors.text} />
            <ButtonText className="font-nunito-bold text-base">
              {caes.length ? 'Adicionar outro cão' : 'Adicionar um cão'}
            </ButtonText>
          </Button>

          {erroGeral && (
            <Text size="sm" className="font-nunito-semibold text-destructive">
              {erroGeral}
            </Text>
          )}

          <Button size="lg" className="h-12 rounded-2xl" onPress={salvar} isDisabled={salvando}>
            {salvando && <ButtonSpinner color={colors.onPrimary} />}
            <ButtonText className="font-nunito-bold text-base">Salvar cliente</ButtonText>
          </Button>
        </View>
      </ScrollView>
    </View>
  );
}
