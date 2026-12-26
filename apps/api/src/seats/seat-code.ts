/** Builds a seat code such as L2-C-047. */
export function formatSeatCode(level: number, zone: string, number: number): string {
  return `L${level}-${zone}-${String(number).padStart(3, '0')}`;
}
