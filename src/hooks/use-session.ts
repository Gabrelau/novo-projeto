import { useContext } from 'react';

import { SessionContext } from '@/components/session-provider';

/** Sessão do Supabase e negócio do usuário logado. */
export function useSession() {
  const context = useContext(SessionContext);
  if (!context) {
    throw new Error('useSession precisa estar dentro de SessionProvider');
  }
  return context;
}

/** Negócio do usuário, nas telas que só abrem quando ele existe (as abas). */
export function useNegocio() {
  const { negocio } = useSession();
  if (!negocio) {
    throw new Error('useNegocio só pode ser usado nas telas de quem já tem negócio');
  }
  return negocio;
}
