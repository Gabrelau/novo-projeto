import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';

import {
  CabecalhoModal,
  CaoCard,
  caoDaFicha,
  novoCao,
  validarCao,
  type CaoForm,
  type Erros,
} from '@/components/cliente/formulario';
import { RemoverCao, type AcaoDeRemover } from '@/components/cliente/remover-cao';
import { EstadoConsulta } from '@/components/estado-consulta';
import { TrashIcon } from '@/components/icons';
import { Button, ButtonSpinner, ButtonText } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { apagarCao, buscarCliente, mudarSituacaoCao, salvarCao, type CaoDaFicha } from '@/data/clientes';
import { useConsulta } from '@/hooks/use-consulta';
import { useNegocio } from '@/hooks/use-session';
import { useTheme } from '@/hooks/use-theme';
import { mensagemDeErro } from '@/lib/erros';

/** Cão novo do tutor `id`, ou edição do cão `cao`. */
export default function CaoDoClienteScreen() {
  const { id, cao: caoId } = useLocalSearchParams<{ id: string; cao?: string }>();
  const buscar = useCallback(async () => ({ ficha: await buscarCliente(id) }), [id]);
  const { dados, erro, recarregar } = useConsulta(buscar);

  const fechar = () =>
    router.canGoBack() ? router.back() : router.replace({ pathname: '/cliente/[id]', params: { id } });

  const ficha = dados?.ficha;
  const cao = caoId ? ficha?.caes.find((c) => c.id === caoId) : undefined;
  const titulo = caoId ? 'Editar cão' : 'Novo cão';

  if (ficha && (!caoId || cao)) {
    return <FormularioDoCao tutorId={ficha.id} tutor={ficha.nome} cao={cao} titulo={titulo} onFechar={fechar} />;
  }

  return (
    <View className="flex-1 bg-background pt-safe">
      <CabecalhoModal titulo={titulo} onFechar={fechar} />
      <ScrollView contentContainerClassName="px-4 pb-12 pt-4">
        <View className="w-full max-w-[720px] gap-4 self-center">
          <EstadoConsulta temDados={!!dados} erro={erro} tentarDeNovo={recarregar} />
          {dados && <Text className="text-center text-muted-foreground">Cão ou cliente não encontrado.</Text>}
        </View>
      </ScrollView>
    </View>
  );
}

type FormularioDoCaoProps = {
  tutorId: string;
  tutor: string;
  /** Ausente para um cão novo. */
  cao?: CaoDaFicha;
  titulo: string;
  onFechar: () => void;
};

function FormularioDoCao({ tutorId, tutor, cao: original, titulo, onFechar }: FormularioDoCaoProps) {
  const { colors } = useTheme();
  const negocio = useNegocio();
  const [cao, setCao] = useState<CaoForm>(() => (original ? caoDaFicha(original) : novoCao()));
  const [erros, setErros] = useState<Erros>({});
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [mostrarRemover, setMostrarRemover] = useState(false);
  const [removendo, setRemovendo] = useState<AcaoDeRemover | null>(null);

  const remover = async (acao: AcaoDeRemover) => {
    if (!original) return;
    setRemovendo(acao);
    setErroGeral(null);
    try {
      if (acao === 'apagar') await apagarCao(original.id);
      else await mudarSituacaoCao(original.id, acao);
      onFechar();
    } catch (erro) {
      setErroGeral(mensagemDeErro(erro));
      setRemovendo(null);
    }
  };

  const salvar = async () => {
    const encontrados: Erros = {};
    const dados = validarCao(cao, encontrados);
    setErros(encontrados);
    if (Object.keys(encontrados).length) {
      setErroGeral('Confira os campos marcados em vermelho.');
      return;
    }
    setErroGeral(null);
    setSalvando(true);
    try {
      await salvarCao(negocio.id, tutorId, dados);
      onFechar();
    } catch (erro) {
      setErroGeral(mensagemDeErro(erro));
      setSalvando(false);
    }
  };

  return (
    <View className="flex-1 bg-background pt-safe">
      <CabecalhoModal titulo={titulo} onFechar={onFechar} desabilitado={salvando} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerClassName="px-4 pb-12 pt-4">
        <View className="w-full max-w-[720px] gap-4 self-center">
          <Text className="text-muted-foreground">Tutor: {tutor}</Text>
          <CaoCard
            cao={cao}
            titulo="Cão"
            erros={erros}
            desabilitado={salvando}
            onMudar={(mudanca) => setCao((atual) => ({ ...atual, ...mudanca }))}
          />
          {original && original.remedios.length > 0 && (
            <Text size="sm" className="text-muted-foreground">
              Remédio retirado daqui deixa de ser lembrado, mas as doses já dadas continuam no histórico.
            </Text>
          )}
          {erroGeral && (
            <Text size="sm" className="font-nunito-semibold text-destructive">
              {erroGeral}
            </Text>
          )}
          <Button size="lg" className="h-12 rounded-2xl" onPress={salvar} isDisabled={salvando || removendo !== null}>
            {salvando && <ButtonSpinner color={colors.onPrimary} />}
            <ButtonText className="font-nunito-bold text-base">Salvar</ButtonText>
          </Button>

          {original?.ativo &&
            (mostrarRemover ? (
              <RemoverCao
                nome={original.pet.nome}
                ocupado={removendo}
                onEscolher={remover}
                onVoltar={() => setMostrarRemover(false)}
              />
            ) : (
              <Button
                variant="ghost"
                className="self-center rounded-full"
                onPress={() => setMostrarRemover(true)}
                isDisabled={salvando}>
                <TrashIcon size={16} color={colors.danger} />
                <ButtonText className="font-nunito-bold text-destructive">Tirar {original.pet.nome} da lista</ButtonText>
              </Button>
            ))}
        </View>
      </ScrollView>
    </View>
  );
}
