import type { FastifyBaseLogger } from 'fastify';
import type Redis from 'ioredis';
import type { Consumer, Kafka } from 'kafkajs';
import type { Pool } from 'pg';
import { TOPICO_COMPRAS } from '../../compartido/kafka';
import type { CompraAprobada } from './publicador';
import { registrarCompra } from './servicio';

export const GRUPO_REGISTRO = 'pvem-registro';

export interface DependenciasConsumidor {
  kafka: Kafka;
  bd: Pool;
  redis: Redis;
  log: FastifyBaseLogger;
  grupo?: string;
}

export async function iniciarConsumidor(deps: DependenciasConsumidor): Promise<Consumer> {
  const consumidor = deps.kafka.consumer({ groupId: deps.grupo ?? GRUPO_REGISTRO });
  await consumidor.connect();
  await consumidor.subscribe({ topic: TOPICO_COMPRAS, fromBeginning: true });
  await consumidor.run({
    // Si registrarCompra falla, kafkajs no confirma el desplazamiento y reintenta el mensaje
    eachMessage: async ({ message }) => {
      const compra = JSON.parse(String(message.value)) as CompraAprobada;
      const resultado = await registrarCompra(deps.bd, deps.redis, compra);
      deps.log.info({ pagoId: compra.pagoId, resultado }, 'compra registrada');
    },
  });
  return consumidor;
}
