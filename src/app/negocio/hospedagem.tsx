import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { CabecalhoModal } from '@/components/cliente/formulario';
import { Opcao } from '@/components/opcao';
import { Segmented } from '@/components/segmented';
import { TextField } from '@/components/text-field';
import { Button, ButtonSpinner, ButtonText } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Heading } from '@/components/ui/heading';
import { Text } from '@/components/ui/text';
import { salvarConfiguracao } from '@/data/negocio';
import { useNegocio, useSession } from '@/hooks/use-session';
import { useTheme } from '@/hooks/use-theme';
import { horaCurta } from '@/lib/datas';
import type { Enums } from '@/lib/database.types';
import { mensagemDeErro } from '@/lib/erros';
import { mascaraHora } from '@/lib/formato';

const formas: { value: Enums<'forma_cobranca'>; titulo: string; detalhe: string }[] = [
  { value: 'sinal_e_restante', titulo: 'Sinal + restante', detalhe: 'Parte ao reservar e o resto depois' },
  { value: 'na_entrada', titulo: 'Tudo na entrada', detalhe: 'Recebe o valor inteiro quando o cão chega' },
  { value: 'na_saida', titulo: 'Tudo na saída', detalhe: 'Recebe o valor inteiro quando o cão vai embora' },
];

const regrasDoEspecial: { value: Enums<'cobranca_especial'>; titulo: string; detalhe: string }[] = [
  { value: 'valor_extra', titulo: 'Soma um valor por dia', detalhe: 'Entra na faixa da família e paga um valor a mais' },
  { value: 'diaria_propria', titulo: 'Tem diária própria', detalhe: 'Fica fora da faixa e paga a diária de cão especial' },
];

export default function HospedagemECobrancaScreen() {
  const { colors } = useTheme();
  const negocio = useNegocio();
  const { recarregarNegocio } = useSession();

  const [capacidade, setCapacidade] = useState(String(negocio.capacidade));
  const [corte, setCorte] = useState(horaCurta(negocio.horario_corte));
  const [forma, setForma] = useState(negocio.forma_cobranca);
  const [sinal, setSinal] = useState(String(Number(negocio.sinal_percentual)));
  const [restanteEm, setRestanteEm] = useState(negocio.restante_em);
  const [especial, setEspecial] = useState(negocio.cobranca_especial);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const fechar = () => (router.canGoBack() ? router.back() : router.replace('/ajustes'));

  const salvar = async () => {
    const encontrados: Record<string, string> = {};
    const vagas = Number.parseInt(capacidade, 10);
    if (!(vagas > 0)) encontrados.capacidade = 'Informe quantos cães cabem ao mesmo tempo.';
    const [horas, minutos] = corte.split(':').map(Number);
    if (!/^\d{2}:\d{2}$/.test(corte) || horas > 23 || minutos > 59) encontrados.corte = 'Use um horário como 12:00.';
    const percentual = Number(sinal.replace(',', '.'));
    if (forma === 'sinal_e_restante' && !(percentual > 0 && percentual < 100)) {
      encontrados.sinal = 'Use um percentual entre 1 e 99.';
    }
    setErros(encontrados);
    if (Object.keys(encontrados).length) {
      setErroGeral('Confira os campos marcados em vermelho.');
      return;
    }

    setErroGeral(null);
    setSalvando(true);
    try {
      await salvarConfiguracao(negocio.id, {
        capacidade: vagas,
        horario_corte: `${corte}:00`,
        forma_cobranca: forma,
        sinal_percentual: forma === 'sinal_e_restante' ? percentual : Number(negocio.sinal_percentual),
        restante_em: restanteEm,
        cobranca_especial: especial,
      });
      await recarregarNegocio();
      fechar();
    } catch (erro) {
      setErroGeral(mensagemDeErro(erro));
      setSalvando(false);
    }
  };

  return (
    <View className="flex-1 bg-background pt-safe">
      <CabecalhoModal titulo="Hospedagem e cobrança" onFechar={fechar} desabilitado={salvando} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerClassName="px-4 pb-12 pt-4">
        <View className="w-full max-w-[720px] gap-4 self-center">
          <Card className="gap-4 rounded-3xl">
            <Heading size="md" className="font-nunito-bold font-normal">
              Hospedagem
            </Heading>
            <TextField
              label="Quantos cães cabem ao mesmo tempo?"
              value={capacidade}
              onChangeText={(texto) => setCapacidade(texto.replace(/\D/g, ''))}
              keyboardType="number-pad"
              maxLength={3}
              editable={!salvando}
              error={erros.capacidade}
            />
            <TextField
              label="Horário em que a diária vira"
              hint="ex.: 12:00 para diárias de 12h às 12h"
              value={corte}
              onChangeText={(texto) => setCorte(mascaraHora(texto))}
              keyboardType="number-pad"
              maxLength={5}
              editable={!salvando}
              error={erros.corte}
            />
            <Text size="sm" className="text-muted-foreground">
              Um cão ocupa a vaga do dia (e conta uma diária) se está no hotel entre esse horário e a meia-noite.
            </Text>
          </Card>

          <Card className="gap-3 rounded-3xl">
            <Heading size="md" className="font-nunito-bold font-normal">
              Como você cobra
            </Heading>
            <Text size="sm" className="text-muted-foreground">
              Vale para as reservas novas. Cada reserva pode usar outra forma.
            </Text>
            {formas.map((opcao) => (
              <Opcao
                key={opcao.value}
                marcada={forma === opcao.value}
                onPress={() => setForma(opcao.value)}
                titulo={opcao.titulo}
                detalhe={opcao.detalhe}>
                {opcao.value === 'sinal_e_restante' && forma === 'sinal_e_restante' && (
                  <View className="gap-3 pt-2">
                    <TextField
                      label="Sinal (% do total)"
                      value={sinal}
                      onChangeText={(texto) => setSinal(texto.replace(/[^\d,]/g, ''))}
                      keyboardType="decimal-pad"
                      maxLength={5}
                      editable={!salvando}
                      error={erros.sinal}
                    />
                    <View className="gap-1.5">
                      <Text size="sm" className="font-nunito-bold">
                        O restante vence
                      </Text>
                      <Segmented<Enums<'momento_estadia'>>
                        label="O restante vence"
                        value={restanteEm}
                        onChange={setRestanteEm}
                        options={[
                          { value: 'entrada', label: 'Na entrada' },
                          { value: 'saida', label: 'Na saída' },
                        ]}
                      />
                    </View>
                  </View>
                )}
              </Opcao>
            ))}
          </Card>

          <Card className="gap-3 rounded-3xl">
            <Heading size="md" className="font-nunito-bold font-normal">
              Cão especial
            </Heading>
            {regrasDoEspecial.map((opcao) => (
              <Opcao
                key={opcao.value}
                marcada={especial === opcao.value}
                onPress={() => setEspecial(opcao.value)}
                titulo={opcao.titulo}
                detalhe={opcao.detalhe}
              />
            ))}
          </Card>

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
