-- v0.2.0: pagos (M4) y entradas emitidas (M5).
-- Las reservas temporales viven en Redis (SQP, seccion 4.4); aqui solo queda lo confirmado.

CREATE TABLE pagos (
  id BIGSERIAL PRIMARY KEY,
  -- RNF-08: la misma clave nunca genera un segundo cobro
  clave_idempotencia UUID NOT NULL UNIQUE,
  comprador_id BIGINT NOT NULL REFERENCES usuarios (id),
  evento_id BIGINT NOT NULL REFERENCES eventos (id),
  butacas BIGINT[] NOT NULL CHECK (cardinality(butacas) > 0),
  monto_centimos INTEGER NOT NULL CHECK (monto_centimos > 0),
  estado VARCHAR(20) NOT NULL DEFAULT 'pendiente'
    CHECK (estado IN ('pendiente', 'aprobado', 'rechazado', 'confirmado', 'conflicto')),
  -- RNF-16: solo el token del procesador y los ultimos cuatro digitos, nunca el numero completo
  token_procesador VARCHAR(64),
  ultimos_digitos CHAR(4),
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE entradas (
  id BIGSERIAL PRIMARY KEY,
  evento_id BIGINT NOT NULL REFERENCES eventos (id),
  butaca_id BIGINT NOT NULL REFERENCES butacas (id),
  pago_id BIGINT NOT NULL REFERENCES pagos (id),
  comprador_id BIGINT NOT NULL REFERENCES usuarios (id),
  codigo VARCHAR(64) NOT NULL UNIQUE,
  emitida_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Ultima barrera contra la sobreventa (RNF-03)
  UNIQUE (evento_id, butaca_id)
);

CREATE INDEX idx_pagos_comprador ON pagos (comprador_id);
CREATE INDEX idx_entradas_comprador ON entradas (comprador_id);
CREATE INDEX idx_entradas_pago ON entradas (pago_id);
