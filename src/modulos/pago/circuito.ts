export type EstadoCircuito = 'cerrado' | 'abierto' | 'semiabierto';

// RNF-07: tras varias fallas seguidas se deja de llamar al procesador por un tiempo,
// para no sumar esperas de 10 s a cada comprador mientras el procesador esta caido
export class CircuitoProcesador {
  private fallosSeguidos = 0;
  private abiertoDesde: number | null = null;

  constructor(
    private readonly umbralFallos = 5,
    private readonly esperaMs = 30_000,
    private readonly reloj: () => number = Date.now,
  ) {}

  get estado(): EstadoCircuito {
    if (this.abiertoDesde === null) {
      return 'cerrado';
    }
    return this.reloj() - this.abiertoDesde >= this.esperaMs ? 'semiabierto' : 'abierto';
  }

  permiteLlamar(): boolean {
    return this.estado !== 'abierto';
  }

  registrarExito(): void {
    this.fallosSeguidos = 0;
    this.abiertoDesde = null;
  }

  registrarFallo(): void {
    this.fallosSeguidos += 1;
    // En semiabierto basta un fallo para volver a abrir
    if (this.estado === 'semiabierto' || this.fallosSeguidos >= this.umbralFallos) {
      this.abiertoDesde = this.reloj();
    }
  }
}
