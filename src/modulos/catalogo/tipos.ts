export type NombreZona = 'Occidente' | 'Oriente' | 'Norte' | 'Sur';
export type EstadoEvento = 'borrador' | 'publicado' | 'cerrado';

export interface ResumenEvento {
  id: string;
  nombre: string;
  recinto: string;
  ciudad: string;
  fechaEvento: string;
  estado: EstadoEvento;
  precioDesdeCentimos: number;
}

export interface Zona {
  id: string;
  nombre: NombreZona;
  precioCentimos: number;
  aforo: number;
  butacasDisponibles: number;
}

export interface DetalleEvento extends ResumenEvento {
  maxButacasComprador: number;
  zonas: Zona[];
}

export interface Butaca {
  id: string;
  fila: string;
  numero: number;
  codigo: string;
  estado: 'disponible' | 'reservada' | 'vendida';
}
