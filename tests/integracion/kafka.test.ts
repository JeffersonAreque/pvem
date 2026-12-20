import { randomUUID } from 'node:crypto';
import type { Kafka } from 'kafkajs';
import { asegurarTopico, crearKafka, crearProductor } from '../../src/compartido/kafka';
import { KAFKA_PRUEBAS } from '../ayudantes/entorno';

describe('kafka', () => {
  let kafka: Kafka;
  const topico = `prueba-${randomUUID()}`;

  beforeAll(() => {
    kafka = crearKafka(KAFKA_PRUEBAS, 'pvem-pruebas');
  });

  it('crea el topico una sola vez aunque se pida dos veces', async () => {
    await asegurarTopico(kafka, topico);
    await asegurarTopico(kafka, topico);
    const admin = kafka.admin();
    await admin.connect();
    const metadatos = await admin.fetchTopicMetadata({ topics: [topico] });
    await admin.disconnect();
    expect(metadatos.topics[0].partitions).toHaveLength(3);
  });

  it('publica y consume un mensaje en orden por clave', async () => {
    const productor = await crearProductor(kafka);
    const consumidor = kafka.consumer({ groupId: `grupo-${randomUUID()}` });
    await consumidor.connect();
    await consumidor.subscribe({ topic: topico, fromBeginning: true });
    const recibidos: string[] = [];
    const listo = new Promise<void>((resolver) => {
      void consumidor.run({
        eachMessage: async ({ message }) => {
          recibidos.push(String(message.value));
          if (recibidos.length === 2) resolver();
        },
      });
    });
    await productor.send({
      topic: topico,
      messages: [
        { key: 'evento-1', value: 'primero' },
        { key: 'evento-1', value: 'segundo' },
      ],
    });
    await listo;
    await consumidor.disconnect();
    await productor.disconnect();
    expect(recibidos).toEqual(['primero', 'segundo']);
  }, 30000);
});
