import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { CabecalhoModal, Marcador } from '@/components/cliente/formulario';
import { EstadoConsulta } from '@/components/estado-consulta';
import { PlusIcon, StarIcon } from '@/components/icons';
import { Button, ButtonSpinner, ButtonText } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Heading } from '@/components/ui/heading';
import { Input, InputField, InputSlot } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { buscarPrecosDosAdicionais, buscarTabelaDePrecos, salvarPrecos, type Preco } from '@/data/precos';
import { buscarServicos, type Servico } from '@/data/servicos';
import { useConsulta } from '@/hooks/use-consulta';
import { useNegocio } from '@/hooks/use-session';
import { useTheme } from '@/hooks/use-theme';
import { mensagemDeErro } from '@/lib/erros';
import { brl, dinheiroParaCampo, lerDinheiro, mascaraDinheiro, rotuloModalidade } from '@/lib/formato';

type Tabela = 'normal' | 'alta';

/** Chave de um campo de preço, como "normal:faixa:2" ou "alta:especial:". */
const chave = (tabela: Tabela, tipo: Preco['tipo'], caes?: number) => `${tabela}:${tipo}:${caes ?? ''}`;

export default function PrecosDoServicoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const negocio = useNegocio();

  const buscar = useCallback(async () => {
    const [servicos, tabela, precosAdicionais] = await Promise.all([
      buscarServicos(negocio.id),
      buscarTabelaDePrecos(id),
      buscarPrecosDosAdicionais(negocio.id),
    ]);
    return { servico: servicos.find((s) => s.id === id) ?? null, servicos, tabela, precosAdicionais };
  }, [id, negocio.id]);
  const { dados, erro, recarregar } = useConsulta(buscar);

  const fechar = () => (router.canGoBack() ? router.back() : router.replace('/ajustes'));

  if (dados?.servico) {
    return (
      <FormularioDePrecos
        servico={dados.servico}
        adicionais={dados.servicos.filter((s) => s.modalidade === 'adicional')}
        precos={dados.tabela.precos}
        aceitos={dados.tabela.adicionaisAceitos}
        precosAdicionais={dados.precosAdicionais}
        onFechar={fechar}
      />
    );
  }

  return (
    <View className="flex-1 bg-background pt-safe">
      <CabecalhoModal titulo="Preços" onFechar={fechar} />
      <ScrollView contentContainerClassName="px-4 pb-12 pt-4">
        <View className="w-full max-w-[720px] gap-4 self-center">
          <EstadoConsulta temDados={!!dados} erro={erro} tentarDeNovo={recarregar} />
          {dados && <Text className="text-center text-muted-foreground">Serviço não encontrado.</Text>}
        </View>
      </ScrollView>
    </View>
  );
}

type FormularioDePrecosProps = {
  servico: Servico;
  adicionais: Servico[];
  precos: Preco[];
  aceitos: string[];
  precosAdicionais: Record<string, number>;
  onFechar: () => void;
};

function FormularioDePrecos({ servico, adicionais, precos, aceitos, precosAdicionais, onFechar }: FormularioDePrecosProps) {
  const { colors } = useTheme();
  const negocio = useNegocio();
  const ehAdicional = servico.modalidade === 'adicional';

  const [valores, setValores] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      precos.map((p) => [chave(p.alta_temporada ? 'alta' : 'normal', p.tipo, p.caes ?? undefined), dinheiroParaCampo(p.valor)]),
    ),
  );
  const [faixas, setFaixas] = useState(() => Math.max(3, ...precos.map((p) => p.caes ?? 0)));
  const [usaAlta, setUsaAlta] = useState(() => precos.some((p) => p.alta_temporada));
  const [aceitosAgora, setAceitosAgora] = useState(() => new Set(aceitos));
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const mudar = (campo: string) => (texto: string) => setValores((atual) => ({ ...atual, [campo]: mascaraDinheiro(texto) }));

  const salvar = async () => {
    const lista: Preco[] = [];
    const tabelas: Tabela[] = usaAlta ? ['normal', 'alta'] : ['normal'];
    const adicionar = (tabela: Tabela, tipo: Preco['tipo'], caes?: number) => {
      const valor = lerDinheiro(valores[chave(tabela, tipo, caes)] ?? '');
      if (valor !== null) lista.push({ tipo, alta_temporada: tabela === 'alta', caes: caes ?? null, valor });
    };

    if (ehAdicional) {
      adicionar('normal', 'fixo');
      if (!lista.length) {
        setErroGeral(`Informe quanto custa ${servico.nome.toLowerCase()}.`);
        return;
      }
    } else {
      for (const tabela of tabelas) {
        for (let caes = 1; caes <= faixas; caes++) adicionar(tabela, 'faixa', caes);
        adicionar(tabela, 'cao_extra');
        adicionar(tabela, 'especial');
      }
      if (!lista.some((p) => p.tipo === 'faixa' && p.caes === 1 && !p.alta_temporada)) {
        setErroGeral('Informe pelo menos a diária de 1 cão.');
        return;
      }
    }

    setErroGeral(null);
    setSalvando(true);
    try {
      await salvarPrecos(servico.id, lista, ehAdicional ? null : [...aceitosAgora]);
      onFechar();
    } catch (erro) {
      setErroGeral(mensagemDeErro(erro));
      setSalvando(false);
    }
  };

  const alternarAdicional = (adicionalId: string) =>
    setAceitosAgora((atual) => {
      const proximo = new Set(atual);
      if (proximo.has(adicionalId)) proximo.delete(adicionalId);
      else proximo.add(adicionalId);
      return proximo;
    });

  const blocoDeDiarias = (tabela: Tabela) => (
    <>
      {Array.from({ length: faixas }, (_, i) => i + 1).map((caes) => (
        <LinhaDePreco
          key={caes}
          rotulo={caes === 1 ? '1 cão' : `${caes} cães da mesma família`}
          valor={valores[chave(tabela, 'faixa', caes)] ?? ''}
          onMudar={mudar(chave(tabela, 'faixa', caes))}
          desabilitado={salvando}
        />
      ))}
      <LinhaDePreco
        rotulo="Cada cão a mais"
        dica={`acima de ${faixas} cães`}
        valor={valores[chave(tabela, 'cao_extra')] ?? ''}
        onMudar={mudar(chave(tabela, 'cao_extra'))}
        desabilitado={salvando}
      />
      <LinhaDePreco
        rotulo={negocio.cobranca_especial === 'valor_extra' ? 'Cão especial: valor a mais' : 'Diária do cão especial'}
        dica={negocio.cobranca_especial === 'valor_extra' ? 'soma à diária' : 'fica fora da faixa'}
        valor={valores[chave(tabela, 'especial')] ?? ''}
        onMudar={mudar(chave(tabela, 'especial'))}
        desabilitado={salvando}
      />
    </>
  );

  return (
    <View className="flex-1 bg-background pt-safe">
      <CabecalhoModal titulo={`Preços · ${servico.nome}`} onFechar={onFechar} desabilitado={salvando} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerClassName="px-4 pb-12 pt-4">
        <View className="w-full max-w-[720px] gap-4 self-center">
          {ehAdicional ? (
            <Card className="gap-3 rounded-3xl">
              <Heading size="md" className="font-nunito-bold font-normal">
                {rotuloModalidade[servico.modalidade]}
              </Heading>
              <LinhaDePreco
                rotulo="Preço por vez"
                valor={valores[chave('normal', 'fixo')] ?? ''}
                onMudar={mudar(chave('normal', 'fixo'))}
                desabilitado={salvando}
              />
            </Card>
          ) : (
            <>
              <Card className="gap-3 rounded-3xl">
                <Heading size="md" className="font-nunito-bold font-normal">
                  Diária
                </Heading>
                <Text size="sm" className="text-muted-foreground">
                  Valor por dia para a família inteira. Campos vazios ficam sem preço.
                </Text>
                {blocoDeDiarias('normal')}
                <Button
                  variant="ghost"
                  className="self-start rounded-full"
                  onPress={() => setFaixas((n) => n + 1)}
                  isDisabled={salvando}>
                  <PlusIcon size={16} weight="bold" color={colors.primary} />
                  <ButtonText className="font-nunito-bold text-primary">Preço para {faixas + 1} cães</ButtonText>
                </Button>
              </Card>

              <Card className="gap-3 rounded-3xl">
                <Marcador
                  marcado={usaAlta}
                  onPress={() => setUsaAlta((v) => !v)}
                  texto="Preço diferente na alta temporada"
                />
                {usaAlta && (
                  <>
                    <Text size="sm" className="text-muted-foreground">
                      Vale nos períodos de alta temporada de Ajustes. Campo vazio usa o preço normal.
                    </Text>
                    {blocoDeDiarias('alta')}
                  </>
                )}
              </Card>

              <Card className="gap-3 rounded-3xl">
                <Heading size="md" className="font-nunito-bold font-normal">
                  Adicionais aceitos
                </Heading>
                {adicionais.length === 0 && (
                  <Text className="text-muted-foreground">Nenhum adicional cadastrado.</Text>
                )}
                {adicionais.map((adicional) => (
                  <View key={adicional.id} className="flex-row items-center gap-3">
                    <View className="flex-1">
                      <Marcador
                        marcado={aceitosAgora.has(adicional.id)}
                        onPress={() => alternarAdicional(adicional.id)}
                        texto={adicional.nome}
                      />
                    </View>
                    <Text size="sm" className="text-muted-foreground">
                      {precosAdicionais[adicional.id] !== undefined ? brl(precosAdicionais[adicional.id]) : 'sem preço'}
                    </Text>
                  </View>
                ))}
                <Text size="sm" className="text-muted-foreground">
                  O preço de cada adicional fica na lista de serviços, em Ajustes.
                </Text>
              </Card>
            </>
          )}

          {erroGeral && (
            <Text size="sm" className="font-nunito-semibold text-destructive">
              {erroGeral}
            </Text>
          )}
          <Button size="lg" className="h-12 rounded-2xl" onPress={salvar} isDisabled={salvando}>
            {salvando && <ButtonSpinner color={colors.onPrimary} />}
            <ButtonText className="font-nunito-bold text-base">Salvar preços</ButtonText>
          </Button>
          {!ehAdicional && (
            <View className="flex-row items-center gap-2">
              <StarIcon size={14} weight="fill" color={colors.lilac} />
              <Text size="xs" className="flex-1 text-muted-foreground">
                A regra do cão especial muda em Ajustes → Hospedagem e cobrança.
              </Text>
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

type LinhaDePrecoProps = {
  rotulo: string;
  dica?: string;
  valor: string;
  onMudar: (texto: string) => void;
  desabilitado: boolean;
};

function LinhaDePreco({ rotulo, dica, valor, onMudar, desabilitado }: LinhaDePrecoProps) {
  return (
    <View className="flex-row items-center gap-3">
      <View className="flex-1">
        <Text className="font-nunito-semibold">{rotulo}</Text>
        {dica && (
          <Text size="xs" className="text-muted-foreground">
            {dica}
          </Text>
        )}
      </View>
      <Input isDisabled={desabilitado} className="h-11 w-36 rounded-2xl bg-card px-3">
        <InputSlot>
          <Text size="sm" className="text-muted-foreground">
            R$
          </Text>
        </InputSlot>
        <InputField
          value={valor}
          onChangeText={onMudar}
          placeholder="0,00"
          keyboardType="number-pad"
          editable={!desabilitado}
          accessibilityLabel={`${rotulo}, em reais`}
          className="text-right font-nunito text-base"
        />
      </Input>
    </View>
  );
}
