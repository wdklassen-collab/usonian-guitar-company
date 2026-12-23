export type Unit = 'in' | 'mm';

export function convertScale(value: number, from: Unit, to: Unit): number {
  if (from === to) return value;
  // Keep the input readable without accumulating display-precision rounding.
  return Number((to === 'mm' ? value * 25.4 : value / 25.4).toPrecision(15));
}

export function fretRows(scale: number, frets: number) {
  const rows: { fret: number; fromNut: number; fromPrevious: number }[] = [];
  let previous = 0;
  for (let n = 1; n <= frets; n++) {
    const fromNut = scale * (1 - Math.pow(2, -n / 12));
    rows.push({ fret: n, fromNut, fromPrevious: fromNut - previous });
    previous = fromNut;
  }
  return rows;
}
