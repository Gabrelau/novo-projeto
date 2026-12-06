import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { CalendarioPeriodo } from '@/components/calendario-periodo';
import { CabecalhoModal } from '@/components/cliente/formulario';
import { EstadoConsulta } from '@/components/estado-consulta';
import { StarIcon, TrashIcon } from '@/components/icons';
import { TextField } from '@/components/text-field';
import { Button, ButtonSpinner, ButtonText } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Heading } from '@/components/ui/heading';
import { Text } from '@/components/ui/text';
import { apagarTemporada, buscarTemporadasFuturas, criarTemporada } from '@/data/reservas';
import { useConsulta } from '@/hooks/use-consulta';
import { useNegocio } from '@/hooks/use-session';
import { useTheme } from '@/hooks/use-theme';
import { lerDia } from '@/lib/datas';
import { mensagemDeErro } from '@/lib/erros';
import { dataParaCampo } from '@/lib/formato';

export default function TemporadasScreen() {
  const { colors } = useTheme();
  const negocio = useNegocio();
  const buscar = useCallback(() => buscarTemporadasFuturas(negocio.id), [negocio.id]);
  const { dados: temporadas, erro, recarregar } = useConsulta(buscar);

  const [nome, setNome] = useState('');
  const [inicio, setInicio] = useState<Date | null>(null);
  const [fim, setFim] = useState<Date | null>(null);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [aviso, setAviso] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const fechar = () => (router.canGoBack() ? router.back() : router.replace('/ajustes'));

  const executar = async (acao: () => Promise<void>) => {
    setOcupado(true);
    setAviso(null);
    try {
      await acao();
      await recarregar();
      return true;
    } catch (e) {
      setAviso(mensagemDeErro(e));
      return false;
    } finally {
      setOcupado(false);
    }
  };

  const adicionar = async () => {
    const encontrados: Record<string, string> = {};
    if (!nome.trim()) encontrados.nome = 'Dê um nome, como "Natal e Ano-Novo".';
    if (!inicio || !fim) encontrados.periodo = 'Toque no primeiro e no último dia do período.';
    setErros(encontrados);
    if (Object.keys(encontrados).length || !inicio || !fim) return;

    if (await executar(() => criarTemporada(negocio.id, nome, inicio, fim))) {
      setNome('');
      setInicio(null);
      setFim(null);
    }
  };

  return (
    <View className="flex-1 bg-background pt-safe">
      <CabecalhoModal titulo="Alta temporada" onFechar={fechar} desabilitado={ocupado} />
      <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentContainerClassName="px-4 pb-12 pt-4">
        <View className="w-full max-w-[720px] gap-4 self-center">
          <Text className="text-muted-foreground">
            Nos dias desses períodos, as reservas usam os preços de alta temporada de cada serviço.
          </Text>

          <Card className="gap-3 rounded-3xl">
            <Heading size="md" className="font-nunito-bold font-normal">
              Próximos períodos
            </Heading>
            <EstadoConsulta temDados={!!temporadas} erro={erro} tentarDeNovo={recarregar} />
            {temporadas?.length === 0 && <Text className="text-muted-foreground">Nenhum período cadastrado.</Text>}
            {temporadas?.map((temporada) => (
              <View key={temporada.id} className="flex-row items-center gap-3">
                <StarIcon size={18} weight="fill" color={colors.sun} />
                <View className="flex-1">
                  <Text className="font-nunito-bold">{temporada.nome}</Text>
                  <Text size="sm" className="text-muted-foreground">
                    {dataParaCampo(lerDia(temporada.inicio))} a {dataParaCampo(lerDia(temporada.fim))}
                  </Text>
                </View>
                <Pressable
                  onPress={() => executar(() => apagarTemporada(temporada.id))}
                  disabled={ocupado}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={`Apagar ${temporada.nome}`}
                  className="h-9 w-9 items-center justify-center rounded-full bg-muted">
                  <TrashIcon size={18} color={colors.danger} />
                </Pressable>
              </View>
            ))}
          </Card>

          <Card className="gap-4 rounded-3xl">
            <Heading size="md" className="font-nunito-bold font-normal">
              Novo período
            </Heading>
            <TextField
              label="Nome"
              value={nome}
              onChangeText={setNome}
              placeholder="Ex.: Natal e Ano-Novo"
              editable={!ocupado}
              error={erros.nome}
            />
            <View className="flex-row gap-4">
              <View className="flex-1">
                <Text size="xs" className="font-nunito-bold text-muted-foreground">
                  COMEÇA EM
                </Text>
                <Text className="font-nunito-bold">{inicio ? dataParaCampo(inicio) : '—'}</Text>
              </View>
              <View className="flex-1">
                <Text size="xs" className="font-nunito-bold text-muted-foreground">
                  TERMINA EM
                </Text>
                <Text className="font-nunito-bold">{fim ? dataParaCampo(fim) : '—'}</Text>
              </View>
            </View>
            <CalendarioPeriodo
              inicio={inicio}
              fim={fim}
              onMudar={(novoInicio, novoFim) => {
                setInicio(novoInicio);
                setFim(novoFim);
              }}
              nomes={{ inicio: 'início', fim: 'fim' }}
            />
            {erros.periodo && (
              <Text size="sm" className="font-nunito-semibold text-destructive">
                {erros.periodo}
              </Text>
            )}
            <Button className="h-12 rounded-2xl" onPress={adicionar} isDisabled={ocupado}>
              {ocupado && <ButtonSpinner color={colors.onPrimary} />}
              <ButtonText className="font-nunito-bold text-base">Adicionar período</ButtonText>
            </Button>
          </Card>

          {aviso && (
            <Text size="sm" className="font-nunito-semibold text-destructive">
              {aviso}
            </Text>
          )}
        </View>
      </ScrollView>
    </View>
  );
}
