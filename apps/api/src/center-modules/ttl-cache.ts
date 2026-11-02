/**
 * Caché en memoria por proceso con vencimiento (TTL) e invalidación por clave.
 *
 * La usa el registro de módulos (ADR-0019, regla 6): el estado de los módulos de un centro se
 * guarda 30 s y se descarta al cambiar un módulo de ese centro. No hay invalidación entre
 * procesos: con varias réplicas de la API un cambio puede tardar hasta el TTL en verse.
 *
 * Carrera que resuelve la «generación»: una lectura que empezó ANTES de una invalidación puede
 * terminar DESPUÉS de ella con datos viejos. Quien lee anota `generation(key)` antes de consultar
 * la base y pasa esa marca a `set`; si hubo una invalidación entremedias, `set` no guarda el
 * valor y la próxima lectura vuelve a consultar.
 */
export class TtlCache<V> {
  private readonly entries = new Map<string, { value: V; expiresAt: number }>();
  private readonly generations = new Map<string, number>();

  /**
   * @param ttlMs duración de cada entrada, en milisegundos.
   * @param now   reloj en milisegundos (inyectable en pruebas).
   */
  constructor(
    private readonly ttlMs: number,
    private readonly now: () => number = () => Date.now(),
  ) {
    if (!Number.isFinite(ttlMs) || ttlMs <= 0) {
      throw new Error('El TTL de la caché debe ser un número positivo de milisegundos.');
    }
  }

  /** Valor vigente, o `undefined` si no existe o ya venció (y entonces se descarta). */
  get(key: string): V | undefined {
    const entry = this.entries.get(key);
    if (entry === undefined) {
      return undefined;
    }
    if (this.now() >= entry.expiresAt) {
      this.entries.delete(key);
      return undefined;
    }
    return entry.value;
  }

  /** Marca de la clave: anótala antes de leer la fuente y pásala a `set`. */
  generation(key: string): number {
    return this.generations.get(key) ?? 0;
  }

  /**
   * Guarda el valor. Si se indica `generation` y la clave se invalidó desde entonces, no guarda
   * nada y devuelve `false`.
   */
  set(key: string, value: V, generation?: number): boolean {
    if (generation !== undefined && generation !== this.generation(key)) {
      return false;
    }
    this.entries.set(key, { value, expiresAt: this.now() + this.ttlMs });
    return true;
  }

  /** Descarta la clave y descarta también cualquier lectura que esté en curso (sube la generación). */
  invalidate(key: string): void {
    this.entries.delete(key);
    this.generations.set(key, this.generation(key) + 1);
  }

  /** Descarta todo (pruebas y apagado). */
  clear(): void {
    for (const key of new Set([...this.entries.keys(), ...this.generations.keys()])) {
      this.invalidate(key);
    }
  }

  get size(): number {
    return this.entries.size;
  }
}
