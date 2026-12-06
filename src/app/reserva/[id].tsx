import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';

import { EstadoConsulta } from '@/components/estado-consulta';
import { CaretLeftIcon, CaretRightIcon, StarIcon, WarningIcon, WhatsappLogoIcon } from '@/components/icons';
import { Cat } from '@/components/illustrations/cat';
import { PetAvatar } from '@/components/pet-avatar';
import { Segmented } from '@/components/segmented';
import { Tag } from '@/components/tag';
import type { Tone } from '@/components/tone';
import { Button, ButtonSpinner, ButtonText } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Heading } from '@/components/ui/heading';
import { Input, InputField, InputSlot } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { marcarTutorAvisado, registrarPagamento } from '@/data/financeiro';
import {
  buscarReserva,
  cancelarReserva,
  confirmarReserva,
  type CobrancaDaReserva,
  type FichaReserva,
} from '@/data/reservas';
import { useConsulta } from '@/hooks/use-consulta';
import { useTheme } from '@/hooks/use-theme';
import { comMaiuscula, horaDe } from '@/lib/datas';
import type { Enums } from '@/lib/database.types';
import { dicaDoErro, mensagemDeErro } from '@/lib/erros';
import {
  brl,
  dinheiroParaCampo,
  lerDinheiro,
  mascaraDinheiro,
  rotuloEtapa,
  rotuloTipoCobranca,
} from '@/lib/formato';
import { linkDoWhatsapp } from '@/lib/whatsapp';

const tomDaEtapa: Record<Enums<'etapa_reserva'>, Tone> = {
  orcamento: 'sun',
  confirmada: 'primary',
  em_andamento: 'mint',
  finalizada: 'neutral',
  cancelada: 'danger',
};

const situacaoDaCobranca: Record<CobrancaDaReserva['situacao'], { rotulo: string; tom: Tone }> = {
  pendente: { rotulo: 'Pendente', tom: 'sun' },
  atrasada: { rotulo: 'Atrasada', tom: 'danger' },
  paga: { rotulo: 'Paga', tom: 'mint' },
  cancelada: { rotulo: 'Cancelada', tom: 'neutral' },
};

/** "qui., 11/12 às 14:00" */
const momento = (data: Date) =>
  `${data.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })} às ${horaDe(data)}`;

const diaMes = (data: Date) => data.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

export default function FichaReservaScreen() {
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();

  // Embrulhado em objeto para separar "carregando" de "não existe".
  const buscar = useCallback(async () => ({ reserva: await buscarReserva(id) }), [id]);
  const { dados, erro, recarregar } = useConsulta(buscar);
  const reserva = dados?.reserva;

  const voltar = () => (router.canGoBack() ? router.back() : router.replace('/agenda'));

  return (
    <View className="flex-1 bg-background pt-safe">
      <View className="flex-row items-center gap-3 border-b border-border px-4 py-3">
        <Pressable
          onPress={voltar}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Voltar"
          className="h-10 w-10 items-center justify-center rounded-full bg-muted">
          <CaretLeftIcon size={20} color={colors.text} />
        </Pressable>
        <Heading size="xl" className="flex-1 font-heading font-normal" numberOfLines={1}>
          {reserva ? reserva.servico.nome : 'Reserva'}
        </Heading>
        {reserva && <Tag label={rotuloEtapa[reserva.etapa]} tone={tomDaEtapa[reserva.etapa]} />}
      </View>

      <ScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="px-4 pb-12 pt-4">
        <View className="w-full max-w-[720px] gap-4 self-center">
          <EstadoConsulta temDados={!!dados} erro={erro} tentarDeNovo={recarregar} />
          {dados && !reserva && (
            <Card className="items-center gap-2 rounded-3xl py-8">
              <Cat size={110} coat="cinza" />
              <Heading size="md" className="font-nunito-bold font-normal">
                Reserva não encontrada
              </Heading>
            </Card>
          )}
          {reserva && <ConteudoDaReserva reserva={reserva} recarregar={recarregar} />}
        </View>
      </ScrollView>
    </View>
  );
}

function ConteudoDaReserva({ reserva, recarregar }: { reserva: FichaReserva; recarregar: () => Promise<void> }) {
  const { colors } = useTheme();
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [semVaga, setSemVaga] = useState<string | null>(null);
  const [confirmandoCancelamento, setConfirmandoCancelamento] = useState(false);

  /** Roda uma ação, recarrega a reserva e mostra o erro, se houver. */
  const executar = async (nome: string, acao: () => Promise<void>) => {
    setOcupado(nome);
    setAviso(null);
    try {
      await acao();
      await recarregar();
      return true;
    } catch (e) {
      if (dicaDoErro(e) === 'sem_vaga') setSemVaga(mensagemDeErro(e));
      else setAviso(mensagemDeErro(e));
      return false;
    } finally {
      setOcupado(null);
    }
  };

  const podeCancelar = reserva.etapa !== 'finalizada' && reserva.etapa !== 'cancelada';
  const nomesDosCaes = reserva.caes.map((c) => c.nome).join(' e ');

  return (
    <>
      <Card className="gap-3 rounded-3xl">
        <Pressable
          onPress={() => router.push({ pathname: '/cliente/[id]', params: { id: reserva.tutor.id } })}
          accessibilityRole="button"
          accessibilityLabel={`Abrir a ficha de ${reserva.tutor.nome}`}
          className="flex-row items-center gap-2">
          <Text className="flex-1 font-nunito-extrabold text-lg">{reserva.tutor.nome}</Text>
          <CaretRightIcon size={16} color={colors.textSecondary} />
        </Pressable>
        <View className="flex-row gap-4">
          <View className="flex-1">
            <Text size="xs" className="font-nunito-bold text-muted-foreground">
              ENTRADA
            </Text>
            <Text className="font-nunito-bold">{comMaiuscula(momento(reserva.entrada))}</Text>
          </View>
          <View className="flex-1">
            <Text size="xs" className="font-nunito-bold text-muted-foreground">
              SAÍDA
            </Text>
            <Text className="font-nunito-bold">{comMaiuscula(momento(reserva.saida))}</Text>
          </View>
        </View>
        {reserva.observacoes && <Text className="text-muted-foreground">{reserva.observacoes}</Text>}
      </Card>

      <Card className="gap-3 rounded-3xl">
        <Heading size="md" className="font-nunito-bold font-normal">
          {reserva.caes.length === 1 ? 'Cão' : 'Cães'}
        </Heading>
        {reserva.caes.map((cao) => {
          const pendentes = cao.pertences.filter((p) => !p.devolvido).reduce((soma, p) => soma + p.quantidade, 0);
          return (
            <View key={cao.id} className="flex-row items-center gap-3">
              <PetAvatar look={cao.look} size={48} />
              <View className="flex-1">
                <Text className="font-nunito-bold">{cao.nome}</Text>
                <Text size="sm" className="text-muted-foreground">
                  {cao.descricao}
                  {pendentes ? ` · ${pendentes} ${pendentes === 1 ? 'pertence' : 'pertences'}` : ''}
                </Text>
              </View>
              {cao.especial && <Tag label="Especial" tone="lilac" icon={StarIcon} />}
            </View>
          );
        })}
      </Card>

      <Card className="gap-2 rounded-3xl">
        <Heading size="md" className="mb-1 font-nunito-bold font-normal">
          Valores
        </Heading>
        {reserva.valorCalculado !== null && (
          <LinhaDeValor
            texto={reserva.adicionais.length ? 'Diárias e adicionais' : 'Diárias'}
            valor={reserva.valorCalculado}
          />
        )}
        {reserva.adicionais.map((a) => (
          <Text key={a.id} size="sm" className="text-muted-foreground">
            · {a.nome} ({brl(a.valor)})
          </Text>
        ))}
        {reserva.desconto > 0 && <LinhaDeValor texto="Desconto" valor={-reserva.desconto} />}
        <View className="flex-row items-center border-t border-border pt-2">
          <Text className="flex-1 font-nunito-extrabold text-lg">Total</Text>
          <Text className="font-nunito-extrabold text-lg">{brl(reserva.valorFinal ?? 0)}</Text>
        </View>
      </Card>

      {reserva.etapa === 'orcamento' ? (
        <Card className="gap-3 rounded-3xl border-0 bg-sun-soft">
          <Text className="font-nunito-bold">Isto ainda é um orçamento.</Text>
          <Text size="sm">Ao confirmar, a reserva passa a ocupar vaga e as cobranças são criadas.</Text>
          <Button
            className="rounded-full"
            onPress={() => executar('confirmar', () => confirmarReserva(reserva.id))}
            isDisabled={ocupado !== null}>
            {ocupado === 'confirmar' && <ButtonSpinner color={colors.onPrimary} />}
            <ButtonText className="font-nunito-bold">Confirmar reserva</ButtonText>
          </Button>
        </Card>
      ) : (
        <Card className="gap-3 rounded-3xl">
          <Heading size="md" className="font-nunito-bold font-normal">
            Cobranças
          </Heading>
          {reserva.cobrancas.length === 0 && <Text className="text-muted-foreground">Nenhuma cobrança.</Text>}
          {reserva.cobrancas.map((cobranca) => (
            <CartaoDeCobranca
              key={cobranca.id}
              cobranca={cobranca}
              reserva={reserva}
              nomesDosCaes={nomesDosCaes}
              ocupado={ocupado !== null}
              executar={executar}
            />
          ))}
        </Card>
      )}

      {semVaga && (
        <Card className="gap-3 rounded-3xl border-0 bg-destructive-soft">
          <View className="flex-row items-center gap-2">
            <WarningIcon size={20} weight="fill" color={colors.danger} />
            <Text className="flex-1 font-nunito-bold">{semVaga}</Text>
          </View>
          <Button
            variant="outline"
            className="self-start rounded-full"
            onPress={async () => {
              if (await executar('confirmar', () => confirmarReserva(reserva.id, true))) setSemVaga(null);
            }}
            isDisabled={ocupado !== null}>
            <ButtonText className="font-nunito-bold">Confirmar mesmo assim</ButtonText>
          </Button>
        </Card>
      )}

      {aviso && (
        <Text size="sm" className="font-nunito-semibold text-destructive">
          {aviso}
        </Text>
      )}

      {podeCancelar &&
        (confirmandoCancelamento ? (
          <Card className="gap-3 rounded-3xl border-0 bg-destructive-soft">
            <Text className="font-nunito-bold">Cancelar esta reserva?</Text>
            <Text size="sm">
              A vaga é liberada e as cobranças ainda não pagas são canceladas. O que já foi pago continua registrado.
            </Text>
            <View className="flex-row flex-wrap gap-2">
              <Button
                variant="destructive"
                className="rounded-full"
                onPress={() => executar('cancelar', () => cancelarReserva(reserva.id))}
                isDisabled={ocupado !== null}>
                {ocupado === 'cancelar' && <ButtonSpinner color="#fff" />}
                <ButtonText className="font-nunito-bold">Sim, cancelar</ButtonText>
              </Button>
              <Button
                variant="outline"
                className="rounded-full"
                onPress={() => setConfirmandoCancelamento(false)}
                isDisabled={ocupado !== null}>
                <ButtonText className="font-nunito-bold">Voltar</ButtonText>
              </Button>
            </View>
          </Card>
        ) : (
          <Button
            variant="ghost"
            className="self-center rounded-full"
            onPress={() => setConfirmandoCancelamento(true)}
            isDisabled={ocupado !== null}>
            <ButtonText className="font-nunito-bold text-destructive">Cancelar reserva</ButtonText>
          </Button>
        ))}
    </>
  );
}

type CartaoDeCobrancaProps = {
  cobranca: CobrancaDaReserva;
  reserva: FichaReserva;
  nomesDosCaes: string;
  ocupado: boolean;
  executar: (nome: string, acao: () => Promise<void>) => Promise<boolean>;
};

function CartaoDeCobranca({ cobranca, reserva, nomesDosCaes, ocupado, executar }: CartaoDeCobrancaProps) {
  const { colors } = useTheme();
  const [recebendo, setRecebendo] = useState(false);
  const [forma, setForma] = useState<Enums<'forma_pagamento'>>('pix');
  const [valor, setValor] = useState(() => dinheiroParaCampo(cobranca.valorAberto));

  const { rotulo, tom } = situacaoDaCobranca[cobranca.situacao];
  const emAberto = cobranca.situacao === 'pendente' || cobranca.situacao === 'atrasada';
  const tipo = rotuloTipoCobranca[cobranca.tipo];

  const cobrarNoWhatsapp = async () => {
    if (!reserva.tutor.telefone) return;
    const primeiroNome = reserva.tutor.nome.split(' ')[0];
    const texto =
      `Olá, ${primeiroNome}! Tudo bem? Passando para lembrar do ${tipo.toLowerCase()} da ` +
      `${reserva.servico.nome.toLowerCase()} de ${nomesDosCaes}: ${brl(cobranca.valorAberto)}, ` +
      `com vencimento em ${diaMes(cobranca.vencimento)}. Obrigado!`;
    await Linking.openURL(linkDoWhatsapp(reserva.tutor.telefone, texto));
    await executar(`avisar-${cobranca.id}`, () => marcarTutorAvisado(cobranca.id));
  };

  const receber = async () => {
    const quanto = lerDinheiro(valor);
    const ok = await executar(`receber-${cobranca.id}`, () =>
      registrarPagamento(cobranca.id, forma, quanto ?? undefined),
    );
    if (ok) setRecebendo(false);
  };

  return (
    <View className="gap-2 rounded-2xl border border-border p-3">
      <View className="flex-row items-center gap-2">
        <View className="flex-1">
          <Text className="font-nunito-bold">
            {tipo} · {brl(cobranca.valor)}
          </Text>
          <Text size="sm" className="text-muted-foreground">
            {cobranca.situacao === 'paga'
              ? 'Recebido'
              : cobranca.situacao === 'cancelada'
                ? 'Não será cobrado'
                : `Vence em ${diaMes(cobranca.vencimento)}`}
            {emAberto && cobranca.valorPago > 0 ? ` · falta ${brl(cobranca.valorAberto)}` : ''}
          </Text>
        </View>
        <Tag label={rotulo} tone={tom} />
      </View>

      {emAberto && cobranca.tutorAvisadoEm && (
        <Text size="xs" className="text-muted-foreground">
          Tutor avisado em {diaMes(cobranca.tutorAvisadoEm)} às {horaDe(cobranca.tutorAvisadoEm)}
        </Text>
      )}

      {emAberto && !recebendo && (
        <View className="flex-row flex-wrap gap-2">
          <Button size="sm" className="rounded-full" onPress={() => setRecebendo(true)} isDisabled={ocupado}>
            <ButtonText className="font-nunito-bold">Recebi</ButtonText>
          </Button>
          {reserva.tutor.telefone ? (
            <Button size="sm" variant="outline" className="rounded-full" onPress={cobrarNoWhatsapp} isDisabled={ocupado}>
              <WhatsappLogoIcon size={16} weight="duotone" color={colors.mint} />
              <ButtonText className="font-nunito-bold">Cobrar no WhatsApp</ButtonText>
            </Button>
          ) : (
            !cobranca.tutorAvisadoEm && (
              <Button
                size="sm"
                variant="outline"
                className="rounded-full"
                onPress={() => executar(`avisar-${cobranca.id}`, () => marcarTutorAvisado(cobranca.id))}
                isDisabled={ocupado}>
                <ButtonText className="font-nunito-bold">Avisei o tutor</ButtonText>
              </Button>
            )
          )}
        </View>
      )}

      {emAberto && recebendo && (
        <View className="gap-3 pt-1">
          <Segmented<Enums<'forma_pagamento'>>
            label="Forma de pagamento"
            value={forma}
            onChange={setForma}
            options={[
              { value: 'pix', label: 'Pix' },
              { value: 'dinheiro', label: 'Dinheiro' },
            ]}
          />
          <View className="flex-row items-center gap-3">
            <Text className="flex-1 font-nunito-semibold">Valor recebido</Text>
            <Input isDisabled={ocupado} className="h-11 w-36 rounded-2xl bg-card px-3">
              <InputSlot>
                <Text size="sm" className="text-muted-foreground">
                  R$
                </Text>
              </InputSlot>
              <InputField
                value={valor}
                onChangeText={(texto) => setValor(mascaraDinheiro(texto))}
                keyboardType="number-pad"
                accessibilityLabel="Valor recebido, em reais"
                className="text-right font-nunito text-base"
              />
            </Input>
          </View>
          <View className="flex-row flex-wrap gap-2">
            <Button size="sm" className="rounded-full" onPress={receber} isDisabled={ocupado}>
              <ButtonText className="font-nunito-bold">Registrar pagamento</ButtonText>
            </Button>
            <Button size="sm" variant="ghost" className="rounded-full" onPress={() => setRecebendo(false)} isDisabled={ocupado}>
              <ButtonText className="font-nunito-bold">Voltar</ButtonText>
            </Button>
          </View>
        </View>
      )}
    </View>
  );
}

function LinhaDeValor({ texto, valor }: { texto: string; valor: number }) {
  return (
    <View className="flex-row items-center">
      <Text className="flex-1">{texto}</Text>
      <Text className="font-nunito-semibold">{valor < 0 ? `− ${brl(-valor)}` : brl(valor)}</Text>
    </View>
  );
}
