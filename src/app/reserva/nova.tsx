import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';

import { CalendarioPeriodo } from '@/components/calendario-periodo';
import { CabecalhoModal } from '@/components/cliente/formulario';
import { EstadoConsulta } from '@/components/estado-consulta';
import {
  CalendarDotsIcon,
  CaretDownIcon,
  CaretUpIcon,
  MagnifyingGlassIcon,
  MinusIcon,
  PlusIcon,
  StarIcon,
  WarningIcon,
} from '@/components/icons';
import { Opcao } from '@/components/opcao';
import { PetAvatar } from '@/components/pet-avatar';
import { Segmented } from '@/components/segmented';
import { TextField } from '@/components/text-field';
import { Button, ButtonSpinner, ButtonText } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Heading } from '@/components/ui/heading';
import { Input, InputField, InputSlot } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { buscarClientes, type Cliente } from '@/data/clientes';
import { buscarAdicionaisAceitos, calcularOrcamento, criarReserva, type Orcamento } from '@/data/reservas';
import { buscarServicos, type Servico } from '@/data/servicos';
import { useConsulta } from '@/hooks/use-consulta';
import { useNegocio } from '@/hooks/use-session';
import { useTheme } from '@/hooks/use-theme';
import { horaCurta, lerDia, somarDias } from '@/lib/datas';
import type { Enums } from '@/lib/database.types';
import { dicaDoErro, mensagemDeErro } from '@/lib/erros';
import { brl, juntarDataEHora, lerDinheiro, mascaraDinheiro, mascaraHora, plural } from '@/lib/formato';

type Datas = { entrada: Date | null; entradaHora: string; saida: Date | null; saidaHora: string };

/** Entrada e saída sugeridas: hospedagem de um dia para o outro no horário de corte; creche das 8h às 18h. */
function datasSugeridas(servico: Servico | undefined, dia: Date, corte: string): Datas {
  if (servico?.modalidade === 'diaria') {
    return { entrada: dia, entradaHora: '08:00', saida: dia, saidaHora: '18:00' };
  }
  return { entrada: dia, entradaHora: horaCurta(corte), saida: somarDias(dia, 1), saidaHora: horaCurta(corte) };
}

/** "qui., 11/12" */
const diaCurto = (data: Date) =>
  data.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });

export default function NovaReservaScreen() {
  const negocio = useNegocio();
  const params = useLocalSearchParams<{ tutor?: string; dia?: string }>();

  const buscar = useCallback(async () => {
    const [clientes, servicos, aceitos] = await Promise.all([
      buscarClientes(negocio.id),
      buscarServicos(negocio.id),
      buscarAdicionaisAceitos(negocio.id),
    ]);
    return { clientes, servicos, aceitos };
  }, [negocio.id]);
  const { dados, erro, recarregar } = useConsulta(buscar);

  const fechar = () => (router.canGoBack() ? router.back() : router.replace('/agenda'));

  if (dados) {
    return (
      <FormularioDeReserva
        clientes={dados.clientes.filter((c) => c.ativo)}
        servicos={dados.servicos}
        aceitos={dados.aceitos}
        tutorInicial={params.tutor}
        diaInicial={params.dia ? lerDia(params.dia) : new Date()}
        onFechar={fechar}
      />
    );
  }

  return (
    <View className="flex-1 bg-background pt-safe">
      <CabecalhoModal titulo="Nova reserva" onFechar={fechar} />
      <ScrollView contentContainerClassName="px-4 pb-12 pt-4">
        <View className="w-full max-w-[720px] self-center">
          <EstadoConsulta temDados={false} erro={erro} tentarDeNovo={recarregar} />
        </View>
      </ScrollView>
    </View>
  );
}

type Calculo =
  | { chave: string; estado: 'calculando' }
  | { chave: string; estado: 'pronto'; orcamento: Orcamento }
  | { chave: string; estado: 'erro'; mensagem: string; semPreco: boolean };

type FormularioDeReservaProps = {
  clientes: Cliente[];
  servicos: Servico[];
  aceitos: Record<string, string[]>;
  tutorInicial?: string;
  diaInicial: Date;
  onFechar: () => void;
};

function FormularioDeReserva({ clientes, servicos, aceitos, tutorInicial, diaInicial, onFechar }: FormularioDeReservaProps) {
  const { colors } = useTheme();
  const negocio = useNegocio();
  const principais = servicos.filter((s) => s.modalidade === 'estadia' || s.modalidade === 'diaria');
  const nomeDoServico = Object.fromEntries(servicos.map((s) => [s.id, s.nome]));

  const [tutorId, setTutorId] = useState<string | null>(() =>
    clientes.some((c) => c.id === tutorInicial) ? tutorInicial! : null,
  );
  const tutor = clientes.find((c) => c.id === tutorId);
  const [caes, setCaes] = useState<Set<string>>(() => new Set(tutor?.pets.map((p) => p.id)));
  const [busca, setBusca] = useState('');

  const [servicoId, setServicoId] = useState<string | null>(principais[0]?.id ?? null);
  const servico = principais.find((s) => s.id === servicoId);
  const [datas, setDatas] = useState<Datas>(() => datasSugeridas(servico, diaInicial, negocio.horario_corte));
  const [datasMexidas, setDatasMexidas] = useState(false);
  const [calendarioAberto, setCalendarioAberto] = useState(false);
  const [adicionais, setAdicionais] = useState<Record<string, number>>({});

  const [desconto, setDesconto] = useState('');
  const [forma, setForma] = useState(negocio.forma_cobranca);
  const [sinal, setSinal] = useState(String(Number(negocio.sinal_percentual)));
  const [restanteEm, setRestanteEm] = useState(negocio.restante_em);
  const [observacoes, setObservacoes] = useState('');

  const [calculo, setCalculo] = useState<Calculo | null>(null);
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [semVaga, setSemVaga] = useState<string | null>(null);
  const [salvando, setSalvando] = useState<'orcamento' | 'confirmada' | null>(null);

  const entradaDia = datas.entrada;
  const saidaDia = datas.saida;
  const entrada = entradaDia ? juntarDataEHora(entradaDia, datas.entradaHora) : null;
  const saida = saidaDia ? juntarDataEHora(saidaDia, datas.saidaHora) : null;
  const datasInvertidas = !!entrada && !!saida && saida <= entrada;
  const adicionaisDoServico = (servicoId ? (aceitos[servicoId] ?? []) : []).filter((id) => nomeDoServico[id]);
  const listaDeAdicionais = adicionaisDoServico.flatMap((id) => Array<string>(adicionais[id] ?? 0).fill(id));

  // A chave muda quando qualquer dado do orçamento muda; o cálculo guardado só vale para ela.
  const chaveDoPedido =
    tutorId && servicoId && caes.size && entrada && saida && !datasInvertidas
      ? JSON.stringify({
          servicoId,
          caes: [...caes].sort(),
          entrada: entrada.toISOString(),
          saida: saida.toISOString(),
          adicionais: listaDeAdicionais,
        })
      : null;

  useEffect(() => {
    if (!chaveDoPedido) return;
    const pedido = JSON.parse(chaveDoPedido) as {
      servicoId: string;
      caes: string[];
      entrada: string;
      saida: string;
      adicionais: string[];
    };
    let atual = true;
    // Espera a pessoa parar de digitar antes de perguntar ao banco.
    const espera = setTimeout(async () => {
      setCalculo({ chave: chaveDoPedido, estado: 'calculando' });
      try {
        const orcamento = await calcularOrcamento({
          ...pedido,
          entrada: new Date(pedido.entrada),
          saida: new Date(pedido.saida),
        });
        if (atual) setCalculo({ chave: chaveDoPedido, estado: 'pronto', orcamento });
      } catch (e) {
        if (atual) {
          setCalculo({
            chave: chaveDoPedido,
            estado: 'erro',
            mensagem: mensagemDeErro(e),
            semPreco: dicaDoErro(e) === 'sem_preco',
          });
        }
      }
    }, 400);
    return () => {
      atual = false;
      clearTimeout(espera);
    };
  }, [chaveDoPedido]);

  const calculoAtual = calculo && calculo.chave === chaveDoPedido ? calculo : null;
  const orcamento = calculoAtual?.estado === 'pronto' ? calculoAtual.orcamento : null;
  const valorDesconto = lerDinheiro(desconto) ?? 0;
  const valorFinal = orcamento ? Math.max(orcamento.total - valorDesconto, 0) : null;
  const percentual = Number(sinal.replace(',', '.'));
  const sinalValido = forma !== 'sinal_e_restante' || (percentual > 0 && percentual < 100);

  const escolherTutor = (cliente: Cliente) => {
    setTutorId(cliente.id);
    setCaes(new Set(cliente.pets.map((p) => p.id)));
    setBusca('');
    setSemVaga(null);
  };

  const escolherServico = (id: string) => {
    setServicoId(id);
    setAdicionais({});
    setSemVaga(null);
    if (!datasMexidas) {
      const novo = principais.find((s) => s.id === id);
      setDatas(datasSugeridas(novo, entradaDia ?? diaInicial, negocio.horario_corte));
    }
  };

  const escolherPeriodo = (inicio: Date, fim: Date | null) => {
    setDatasMexidas(true);
    setSemVaga(null);
    setDatas((atual) => ({ ...atual, entrada: inicio, saida: fim }));
    // Com entrada e saída escolhidas, o calendário sai da frente.
    if (fim) setCalendarioAberto(false);
  };

  const mudarHora = (campo: 'entradaHora' | 'saidaHora') => (texto: string) => {
    setDatasMexidas(true);
    setSemVaga(null);
    setDatas((atual) => ({ ...atual, [campo]: mascaraHora(texto) }));
  };

  const salvar = async (etapa: 'orcamento' | 'confirmada', ignorarLotacao = false) => {
    setErroGeral(null);
    if (!tutorId || !servicoId || !entrada || !saida || !caes.size) {
      setErroGeral('Escolha o cliente, pelo menos um cão, o serviço e as datas.');
      return;
    }
    if (datasInvertidas) {
      setErroGeral('A saída precisa ser depois da entrada.');
      return;
    }
    if (!orcamento) {
      setErroGeral('Espere o orçamento ficar pronto.');
      return;
    }
    if (!sinalValido) {
      setErroGeral('Use um percentual de sinal entre 1 e 99.');
      return;
    }
    setSalvando(etapa);
    try {
      await criarReserva({
        tutorId,
        servicoId,
        caes: [...caes],
        entrada,
        saida,
        adicionais: listaDeAdicionais,
        etapa,
        desconto: valorDesconto,
        formaCobranca: forma,
        sinalPercentual: forma === 'sinal_e_restante' ? percentual : Number(negocio.sinal_percentual),
        restanteEm,
        observacoes,
        ignorarLotacao,
      });
      onFechar();
    } catch (e) {
      if (dicaDoErro(e) === 'sem_vaga') setSemVaga(mensagemDeErro(e));
      else setErroGeral(mensagemDeErro(e));
      setSalvando(null);
    }
  };

  const termo = busca.trim().toLocaleLowerCase('pt-BR');
  const sugestoes = termo
    ? clientes.filter((c) =>
        [c.nome, ...c.pets.map((p) => p.nome)].some((nome) => nome.toLocaleLowerCase('pt-BR').includes(termo)),
      )
    : clientes;
  const desabilitado = salvando !== null;

  return (
    <View className="flex-1 bg-background pt-safe">
      <CabecalhoModal titulo="Nova reserva" onFechar={onFechar} desabilitado={desabilitado} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerClassName="px-4 pb-12 pt-4">
        <View className="w-full max-w-[720px] gap-4 self-center">
          {/* Cliente e cães */}
          <Card className="gap-3 rounded-3xl">
            <Heading size="md" className="font-nunito-bold font-normal">
              Cliente
            </Heading>
            {tutor ? (
              <>
                <View className="flex-row items-center gap-3">
                  <Text className="flex-1 font-nunito-extrabold text-lg">{tutor.nome}</Text>
                  <Button variant="outline" size="sm" className="rounded-full" onPress={() => setTutorId(null)} isDisabled={desabilitado}>
                    <ButtonText className="font-nunito-bold">Trocar</ButtonText>
                  </Button>
                </View>
                {tutor.pets.length === 0 && (
                  <Text className="text-destructive">Esse cliente não tem cães ativos. Cadastre um na ficha dele.</Text>
                )}
                {tutor.pets.map((pet) => {
                  const marcado = caes.has(pet.id);
                  return (
                    <Pressable
                      key={pet.id}
                      onPress={() =>
                        setCaes((atual) => {
                          const proximo = new Set(atual);
                          if (marcado) proximo.delete(pet.id);
                          else proximo.add(pet.id);
                          return proximo;
                        })
                      }
                      disabled={desabilitado}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: marcado }}
                      className={`flex-row items-center gap-3 rounded-2xl border-2 p-2 ${
                        marcado ? 'border-primary bg-accent' : 'border-border'
                      }`}>
                      <PetAvatar look={pet.look} size={44} />
                      <View className="flex-1">
                        <Text className="font-nunito-bold">{pet.nome}</Text>
                        <Text size="sm" className="text-muted-foreground">
                          {pet.descricao}
                        </Text>
                      </View>
                      {pet.especial && <StarIcon size={18} weight="fill" color={colors.lilac} />}
                    </Pressable>
                  );
                })}
              </>
            ) : (
              <>
                <Input className="h-12 rounded-full bg-card px-4">
                  <InputSlot>
                    <MagnifyingGlassIcon size={18} color={colors.textSecondary} />
                  </InputSlot>
                  <InputField
                    value={busca}
                    onChangeText={setBusca}
                    placeholder="Buscar tutor ou pet"
                    accessibilityLabel="Buscar tutor ou pet"
                    className="font-nunito text-base"
                  />
                </Input>
                {clientes.length === 0 && (
                  <Text className="text-muted-foreground">Cadastre um cliente na aba Clientes antes de reservar.</Text>
                )}
                {sugestoes.slice(0, 8).map((cliente) => (
                  <Pressable
                    key={cliente.id}
                    onPress={() => escolherTutor(cliente)}
                    accessibilityRole="button"
                    className="flex-row items-center gap-3 py-1">
                    <View className="flex-row">
                      {cliente.pets.slice(0, 3).map((pet, i) => (
                        <View key={pet.id} className={i > 0 ? '-ml-3 rounded-full border-2 border-card' : ''}>
                          <PetAvatar look={pet.look} size={36} />
                        </View>
                      ))}
                    </View>
                    <View className="flex-1">
                      <Text className="font-nunito-bold">{cliente.nome}</Text>
                      <Text size="sm" className="text-muted-foreground">
                        {cliente.pets.map((p) => p.nome).join(', ') || 'Sem cães'}
                      </Text>
                    </View>
                  </Pressable>
                ))}
              </>
            )}
          </Card>

          {/* Serviço e datas */}
          <Card className="gap-4 rounded-3xl">
            <Heading size="md" className="font-nunito-bold font-normal">
              Serviço e datas
            </Heading>
            {principais.length === 0 ? (
              <Text className="text-destructive">Nenhum serviço de hospedagem ou creche ativo.</Text>
            ) : (
              <Segmented<string>
                label="Serviço"
                value={servicoId}
                onChange={escolherServico}
                options={principais.map((s) => ({ value: s.id, label: s.nome }))}
              />
            )}
            <Pressable
              onPress={() => setCalendarioAberto((aberto) => !aberto)}
              disabled={desabilitado}
              accessibilityRole="button"
              accessibilityState={{ expanded: calendarioAberto }}
              accessibilityLabel="Escolher as datas de entrada e saída no calendário"
              className={`flex-row items-center gap-3 rounded-2xl border-2 bg-card px-4 py-3 ${
                calendarioAberto ? 'border-primary' : 'border-border'
              }`}>
              <CalendarDotsIcon size={22} weight="duotone" color={colors.primary} />
              <View className="flex-1 flex-row gap-4">
                <View className="flex-1">
                  <Text size="xs" className="font-nunito-bold text-muted-foreground">
                    ENTRADA
                  </Text>
                  <Text className="font-nunito-bold">{entradaDia ? diaCurto(entradaDia) : 'Escolher'}</Text>
                </View>
                <View className="flex-1">
                  <Text size="xs" className="font-nunito-bold text-muted-foreground">
                    SAÍDA
                  </Text>
                  <Text className={`font-nunito-bold ${saidaDia ? '' : 'text-primary'}`}>
                    {saidaDia ? diaCurto(saidaDia) : 'Escolher'}
                  </Text>
                </View>
              </View>
              {calendarioAberto ? (
                <CaretUpIcon size={18} color={colors.textSecondary} />
              ) : (
                <CaretDownIcon size={18} color={colors.textSecondary} />
              )}
            </Pressable>

            {calendarioAberto && (
              <CalendarioPeriodo
                inicio={entradaDia}
                fim={saidaDia}
                onMudar={escolherPeriodo}
                nomes={{ inicio: 'entrada', fim: 'saída' }}
              />
            )}

            <View className="flex-row gap-3">
              <View className="flex-1">
                <TextField
                  label="Hora da entrada"
                  value={datas.entradaHora}
                  onChangeText={mudarHora('entradaHora')}
                  placeholder="14:00"
                  keyboardType="number-pad"
                  maxLength={5}
                  editable={!desabilitado}
                />
              </View>
              <View className="flex-1">
                <TextField
                  label="Hora da saída"
                  value={datas.saidaHora}
                  onChangeText={mudarHora('saidaHora')}
                  placeholder="12:00"
                  keyboardType="number-pad"
                  maxLength={5}
                  editable={!desabilitado}
                />
              </View>
            </View>
            {datasInvertidas && (
              <Text size="sm" className="font-nunito-semibold text-destructive">
                A saída precisa ser depois da entrada.
              </Text>
            )}
          </Card>

          {/* Adicionais */}
          {adicionaisDoServico.length > 0 && (
            <Card className="gap-3 rounded-3xl">
              <Heading size="md" className="font-nunito-bold font-normal">
                Adicionais
              </Heading>
              {adicionaisDoServico.map((id) => {
                const quantidade = adicionais[id] ?? 0;
                const mudar = (passo: number) =>
                  setAdicionais((atual) => ({ ...atual, [id]: Math.max(0, Math.min(20, quantidade + passo)) }));
                return (
                  <View key={id} className="flex-row items-center gap-3">
                    <Text className="flex-1 font-nunito-semibold">{nomeDoServico[id]}</Text>
                    <Pressable
                      onPress={() => mudar(-1)}
                      disabled={desabilitado || quantidade === 0}
                      accessibilityRole="button"
                      accessibilityLabel={`Menos ${nomeDoServico[id]}`}
                      className={`h-9 w-9 items-center justify-center rounded-full bg-muted ${quantidade === 0 ? 'opacity-40' : ''}`}>
                      <MinusIcon size={16} weight="bold" color={colors.text} />
                    </Pressable>
                    <Text className="w-6 text-center font-nunito-bold">{quantidade}</Text>
                    <Pressable
                      onPress={() => mudar(1)}
                      disabled={desabilitado}
                      accessibilityRole="button"
                      accessibilityLabel={`Mais ${nomeDoServico[id]}`}
                      className="h-9 w-9 items-center justify-center rounded-full bg-muted">
                      <PlusIcon size={16} weight="bold" color={colors.text} />
                    </Pressable>
                  </View>
                );
              })}
            </Card>
          )}

          {/* Orçamento */}
          <Card className="gap-3 rounded-3xl">
            <View className="flex-row items-center gap-2">
              <Heading size="md" className="flex-1 font-nunito-bold font-normal">
                Orçamento
              </Heading>
              {calculoAtual?.estado === 'calculando' && <ActivityIndicator size="small" color={colors.primary} />}
            </View>
            {!chaveDoPedido && (
              <Text className="text-muted-foreground">Escolha o cliente, os cães, o serviço e as datas.</Text>
            )}
            {calculoAtual?.estado === 'erro' && (
              <View className="gap-2">
                <Text className="text-destructive">{calculoAtual.mensagem}</Text>
                {calculoAtual.semPreco && servicoId && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="self-start rounded-full"
                    onPress={() => router.push({ pathname: '/servico/[id]', params: { id: servicoId } })}>
                    <ButtonText className="font-nunito-bold">Cadastrar preços</ButtonText>
                  </Button>
                )}
              </View>
            )}
            {orcamento && valorFinal !== null && (
              <ResumoDoOrcamento orcamento={orcamento} desconto={valorDesconto} valorFinal={valorFinal} />
            )}
            <View className="flex-row items-center gap-3">
              <Text className="flex-1 font-nunito-semibold">Desconto</Text>
              <Input isDisabled={desabilitado} className="h-11 w-36 rounded-2xl bg-card px-3">
                <InputSlot>
                  <Text size="sm" className="text-muted-foreground">
                    R$
                  </Text>
                </InputSlot>
                <InputField
                  value={desconto}
                  onChangeText={(texto) => setDesconto(mascaraDinheiro(texto))}
                  placeholder="0,00"
                  keyboardType="number-pad"
                  accessibilityLabel="Desconto, em reais"
                  className="text-right font-nunito text-base"
                />
              </Input>
            </View>
          </Card>

          {/* Cobrança */}
          <Card className="gap-3 rounded-3xl">
            <Heading size="md" className="font-nunito-bold font-normal">
              Cobrança
            </Heading>
            <Opcao marcada={forma === 'sinal_e_restante'} onPress={() => setForma('sinal_e_restante')} titulo="Sinal + restante">
              {forma === 'sinal_e_restante' && (
                <View className="gap-3 pt-2">
                  <TextField
                    label="Sinal (% do total)"
                    value={sinal}
                    onChangeText={(texto) => setSinal(texto.replace(/[^\d,]/g, ''))}
                    keyboardType="decimal-pad"
                    maxLength={5}
                    editable={!desabilitado}
                    error={sinalValido ? null : 'Use um percentual entre 1 e 99.'}
                  />
                  <Segmented<Enums<'momento_estadia'>>
                    label="O restante vence"
                    value={restanteEm}
                    onChange={setRestanteEm}
                    options={[
                      { value: 'entrada', label: 'Restante na entrada' },
                      { value: 'saida', label: 'Restante na saída' },
                    ]}
                  />
                </View>
              )}
            </Opcao>
            <Opcao marcada={forma === 'na_entrada'} onPress={() => setForma('na_entrada')} titulo="Tudo na entrada" />
            <Opcao marcada={forma === 'na_saida'} onPress={() => setForma('na_saida')} titulo="Tudo na saída" />
            {valorFinal !== null && entrada && saida && sinalValido && (
              <Text size="sm" className="text-muted-foreground">
                {previaDaCobranca(valorFinal, forma, percentual, restanteEm, entrada, saida)}
              </Text>
            )}
          </Card>

          <TextField
            label="Observações"
            hint="opcional"
            value={observacoes}
            onChangeText={setObservacoes}
            placeholder="Ex.: traz a própria ração"
            multiline
            editable={!desabilitado}
          />

          {semVaga && (
            <Card className="gap-3 rounded-3xl border-0 bg-destructive-soft">
              <View className="flex-row items-center gap-2">
                <WarningIcon size={20} weight="fill" color={colors.danger} />
                <Text className="flex-1 font-nunito-bold">{semVaga}</Text>
              </View>
              <Text size="sm">Você pode salvar como orçamento ou confirmar mesmo assim, passando da capacidade.</Text>
              <Button
                variant="outline"
                className="self-start rounded-full"
                onPress={() => salvar('confirmada', true)}
                isDisabled={desabilitado}>
                <ButtonText className="font-nunito-bold">Confirmar mesmo assim</ButtonText>
              </Button>
            </Card>
          )}

          {erroGeral && (
            <Text size="sm" className="font-nunito-semibold text-destructive">
              {erroGeral}
            </Text>
          )}

          <Button size="lg" className="h-12 rounded-2xl" onPress={() => salvar('confirmada')} isDisabled={desabilitado}>
            {salvando === 'confirmada' && <ButtonSpinner color={colors.onPrimary} />}
            <ButtonText className="font-nunito-bold text-base">Confirmar reserva</ButtonText>
          </Button>
          <Button
            variant="outline"
            size="lg"
            className="h-12 rounded-2xl"
            onPress={() => salvar('orcamento')}
            isDisabled={desabilitado}>
            {salvando === 'orcamento' && <ButtonSpinner color={colors.text} />}
            <ButtonText className="font-nunito-bold text-base">Salvar como orçamento</ButtonText>
          </Button>
          <Text size="xs" className="text-center text-muted-foreground">
            Orçamento não ocupa vaga nem gera cobrança até ser confirmado.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

/** "Sinal de R$ 240,00 hoje e restante de R$ 240,00 na entrada (10/12)". */
function previaDaCobranca(
  total: number,
  forma: Enums<'forma_cobranca'>,
  percentual: number,
  restanteEm: Enums<'momento_estadia'>,
  entrada: Date,
  saida: Date,
) {
  if (total <= 0) return 'Sem valor a cobrar.';
  const dia = (data: Date) => data.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  if (forma === 'na_entrada') return `${brl(total)} na entrada (${dia(entrada)}).`;
  if (forma === 'na_saida') return `${brl(total)} na saída (${dia(saida)}).`;
  const sinal = Math.round(total * percentual) / 100;
  const quando = restanteEm === 'entrada' ? `na entrada (${dia(entrada)})` : `na saída (${dia(saida)})`;
  return `Sinal de ${brl(sinal)} ao confirmar e restante de ${brl(total - sinal)} ${quando}.`;
}

type ResumoDoOrcamentoProps = { orcamento: Orcamento; desconto: number; valorFinal: number };

function ResumoDoOrcamento({ orcamento, desconto, valorFinal }: ResumoDoOrcamentoProps) {
  const { colors } = useTheme();
  const diasDeAlta = orcamento.dias.filter((d) => d.alta_temporada).length;

  // Adicionais iguais aparecem juntos: "Translado × 2".
  const agrupados = new Map<string, { nome: string; vezes: number; valor: number }>();
  for (const adicional of orcamento.adicionais) {
    const atual = agrupados.get(adicional.servico_id) ?? { nome: adicional.nome, vezes: 0, valor: 0 };
    agrupados.set(adicional.servico_id, {
      ...atual,
      vezes: atual.vezes + 1,
      valor: atual.valor + Number(adicional.valor),
    });
  }

  return (
    <View className="gap-2">
      <LinhaDoResumo texto={plural(orcamento.diarias, 'diária')} valor={Number(orcamento.valor_diarias)} />
      {diasDeAlta > 0 && (
        <View className="flex-row items-center gap-1.5">
          <StarIcon size={14} weight="fill" color={colors.sun} />
          <Text size="sm" className="text-muted-foreground">
            {plural(diasDeAlta, 'dia', 'dias')} em alta temporada
          </Text>
        </View>
      )}
      {[...agrupados.values()].map((a) => (
        <LinhaDoResumo key={a.nome} texto={a.vezes > 1 ? `${a.nome} × ${a.vezes}` : a.nome} valor={a.valor} />
      ))}
      {desconto > 0 && <LinhaDoResumo texto="Desconto" valor={-desconto} />}
      <View className="flex-row items-center border-t border-border pt-2">
        <Text className="flex-1 font-nunito-extrabold text-lg">Total</Text>
        <Text className="font-nunito-extrabold text-lg">{brl(valorFinal)}</Text>
      </View>
    </View>
  );
}

function LinhaDoResumo({ texto, valor }: { texto: string; valor: number }) {
  return (
    <View className="flex-row items-center">
      <Text className="flex-1">{texto}</Text>
      <Text className="font-nunito-semibold">{valor < 0 ? `− ${brl(-valor)}` : brl(valor)}</Text>
    </View>
  );
}

