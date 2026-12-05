import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

import { mensagemDeErro } from '@/lib/erros';

type Estado<T> = {
  dados: T | null;
  erro: string | null;
  carregando: boolean;
};

/**
 * Busca dados sempre que a tela ganha foco e quando `buscar` muda (ex.: outro
 * mês na agenda). Os dados anteriores ficam na tela enquanto a nova busca roda.
 * `buscar` deve lançar o erro da consulta.
 */
export function useConsulta<T>(buscar: () => Promise<T>) {
  const [estado, setEstado] = useState<Estado<T>>({ dados: null, erro: null, carregando: true });
  // Só a resposta do pedido mais recente é usada.
  const ultimoPedido = useRef(0);

  const recarregar = useCallback(async () => {
    const pedido = ++ultimoPedido.current;
    setEstado((atual) => ({ ...atual, carregando: true }));
    try {
      const dados = await buscar();
      if (pedido === ultimoPedido.current) setEstado({ dados, erro: null, carregando: false });
    } catch (erro) {
      if (pedido === ultimoPedido.current) {
        setEstado((atual) => ({ dados: atual.dados, erro: mensagemDeErro(erro), carregando: false }));
      }
    }
  }, [buscar]);

  useFocusEffect(
    useCallback(() => {
      recarregar();
    }, [recarregar]),
  );

  return { ...estado, recarregar };
}
