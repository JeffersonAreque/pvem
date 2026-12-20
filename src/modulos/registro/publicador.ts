import type { Producer } from 'kafkajs';
import { TOPICO_COMPRAS } from '../../compartido/kafka';

// Mensaje que publica el pago aprobado y consume el registro de entradas
export interface CompraAprobada {
  pagoId: string;
  eventoId: string;
  compradorId: string;
  butacas: string[];
}

export interface PublicadorCompras {
  publicarCompra(compra: CompraAprobada): Promise<void>;
}

export function crearPublicadorKafka(productor: Producer): PublicadorCompras {
  return {
    async publicarCompra(compra) {
      // La clave por evento mantiene en orden las compras de un mismo evento
      await productor.send({
        topic: TOPICO_COMPRAS,
        messages: [{ key: compra.eventoId, value: JSON.stringify(compra) }],
      });
    },
  };
}
