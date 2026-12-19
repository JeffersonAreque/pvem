-- Esquema inicial de v0.1.0: usuarios (M6), eventos, zonas y butacas (M2).
-- La tabla de entradas con UNIQUE (evento_id, butaca_id) llega con M5 en v0.2.0.

CREATE TABLE usuarios (
  id BIGSERIAL PRIMARY KEY,
  correo VARCHAR(120) NOT NULL UNIQUE,
  nombre VARCHAR(120) NOT NULL,
  hash_clave VARCHAR(255) NOT NULL,
  rol VARCHAR(20) NOT NULL CHECK (rol IN ('administrador', 'comprador')),
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE eventos (
  id BIGSERIAL PRIMARY KEY,
  nombre VARCHAR(150) NOT NULL,
  recinto VARCHAR(150) NOT NULL,
  ciudad VARCHAR(80) NOT NULL,
  fecha_evento TIMESTAMPTZ NOT NULL,
  max_butacas_comprador SMALLINT NOT NULL DEFAULT 4
    CHECK (max_butacas_comprador BETWEEN 1 AND 10),
  estado VARCHAR(20) NOT NULL DEFAULT 'borrador'
    CHECK (estado IN ('borrador', 'publicado', 'cerrado')),
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (nombre, fecha_evento)
);

CREATE TABLE zonas (
  id BIGSERIAL PRIMARY KEY,
  evento_id BIGINT NOT NULL REFERENCES eventos (id) ON DELETE CASCADE,
  nombre VARCHAR(20) NOT NULL CHECK (nombre IN ('Occidente', 'Oriente', 'Norte', 'Sur')),
  -- Montos en centimos enteros (SQP, tabla 15)
  precio_centimos INTEGER NOT NULL CHECK (precio_centimos > 0),
  UNIQUE (evento_id, nombre)
);

CREATE TABLE butacas (
  id BIGSERIAL PRIMARY KEY,
  zona_id BIGINT NOT NULL REFERENCES zonas (id) ON DELETE CASCADE,
  fila VARCHAR(3) NOT NULL,
  numero SMALLINT NOT NULL CHECK (numero > 0),
  codigo VARCHAR(10) NOT NULL,
  UNIQUE (zona_id, codigo)
);

CREATE INDEX idx_zonas_evento ON zonas (evento_id);
CREATE INDEX idx_butacas_zona ON butacas (zona_id);
