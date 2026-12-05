/**
 * Datas no fuso do aparelho. O app é usado no Brasil, então o "hoje" do
 * aparelho é o mesmo das cobranças, que o banco calcula no horário de Brasília.
 */

/** Data no formato das colunas `date` do banco (AAAA-MM-DD). */
export function diaISO(data: Date) {
  const mes = String(data.getMonth() + 1).padStart(2, '0');
  const dia = String(data.getDate()).padStart(2, '0');
  return `${data.getFullYear()}-${mes}-${dia}`;
}

/** Lê uma coluna `date` como meia-noite local (new Date('AAAA-MM-DD') seria UTC). */
export function lerDia(texto: string) {
  const [ano, mes, dia] = texto.split('-').map(Number);
  return new Date(ano, mes - 1, dia);
}

export function inicioDoDia(data: Date) {
  return new Date(data.getFullYear(), data.getMonth(), data.getDate());
}

export function somarDias(data: Date, dias: number) {
  return new Date(data.getFullYear(), data.getMonth(), data.getDate() + dias);
}

export function diasEntre(de: Date, ate: Date) {
  return Math.round((inicioDoDia(ate).getTime() - inicioDoDia(de).getTime()) / 86_400_000);
}

/** "12:00:00" vira { horas: 12, minutos: 0 }. */
function lerHorario(horario: string) {
  const [horas, minutos] = horario.split(':').map(Number);
  return { horas, minutos };
}

/** "12:00:00" vira "12:00". */
export const horaCurta = (horario: string) => horario.slice(0, 5);

/** "12:00:00" vira "12h"; "12:30:00" vira "12h30". */
export function horarioPorExtenso(horario: string) {
  const { horas, minutos } = lerHorario(horario);
  return minutos ? `${horas}h${String(minutos).padStart(2, '0')}` : `${horas}h`;
}

export function horaDe(momento: Date) {
  return momento.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

export const comMaiuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1);

/**
 * Janela em que um cão ocupa a vaga do dia: do horário de corte até a
 * meia-noite. Assim quem sai antes do corte não ocupa o dia da saída, e a
 * creche que passa o dia conta só no próprio dia.
 */
export function janelaDaVaga(dia: Date, horarioCorte: string) {
  const { horas, minutos } = lerHorario(horarioCorte);
  return {
    inicio: new Date(dia.getFullYear(), dia.getMonth(), dia.getDate(), horas, minutos),
    fim: somarDias(dia, 1),
  };
}

/** "Hoje", "Amanhã", "Há 3 dias", "Sexta" ou "12/03", relativo a hoje. */
export function diaRelativo(data: Date, hoje = new Date()) {
  const diferenca = diasEntre(hoje, data);
  if (diferenca === 0) return 'Hoje';
  if (diferenca === 1) return 'Amanhã';
  if (diferenca === -1) return 'Ontem';
  if (diferenca < 0 && diferenca >= -6) return `Há ${-diferenca} dias`;
  if (diferenca > 0 && diferenca <= 6) {
    return comMaiuscula(data.toLocaleDateString('pt-BR', { weekday: 'long' }).split('-')[0]);
  }
  return data.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}
