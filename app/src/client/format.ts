/** Las unidades enteras se convierten a cadena para mostrarlas sin perder precisión. */
export function formatLiters(milliliters: bigint): string {
  return (Number(milliliters) / 1000).toLocaleString("es-ES", {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  });
}

export function formatMoney(milli: bigint): string {
  return (Number(milli) / 1000).toLocaleString("es-ES", {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  });
}

export function formatKm(meters: bigint): string {
  return (Number(meters) / 1000).toLocaleString("es-ES", {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  });
}

export function formatDate(unixSeconds: bigint): string {
  return new Date(Number(unixSeconds) * 1000).toLocaleString("es-ES");
}
