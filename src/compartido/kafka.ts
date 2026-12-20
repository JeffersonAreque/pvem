import { Kafka, logLevel, type Producer } from 'kafkajs';

export const TOPICO_COMPRAS = 'compras-confirmadas';
const PARTICIONES = 3;

export function crearKafka(brokers: string, clientId = 'pvem'): Kafka {
  return new Kafka({
    clientId,
    brokers: brokers.split(',').map((broker) => broker.trim()),
    logLevel: logLevel.WARN,
    retry: { retries: 8 },
  });
}

// Crea el topico si no existe; varias instancias pueden llamarlo a la vez
export async function asegurarTopico(kafka: Kafka, topico = TOPICO_COMPRAS): Promise<void> {
  const admin = kafka.admin();
  await admin.connect();
  try {
    await admin.createTopics({
      waitForLeaders: true,
      topics: [{ topic: topico, numPartitions: PARTICIONES, replicationFactor: 1 }],
    });
  } finally {
    await admin.disconnect();
  }
}

export async function crearProductor(kafka: Kafka): Promise<Producer> {
  // Idempotente: un reintento de red no duplica el mensaje de una compra
  const productor = kafka.producer({ idempotent: true, maxInFlightRequests: 1 });
  await productor.connect();
  return productor;
}
