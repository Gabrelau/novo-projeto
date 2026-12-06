/** Link do WhatsApp para um telefone brasileiro com DDD, com uma mensagem pronta opcional. */
export function linkDoWhatsapp(telefone: string, texto?: string) {
  const digitos = telefone.replace(/\D/g, '');
  const numero = digitos.length <= 11 ? `55${digitos}` : digitos;
  return `https://wa.me/${numero}${texto ? `?text=${encodeURIComponent(texto)}` : ''}`;
}
