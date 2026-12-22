/** Compares two sort keys from left to right. Lower comes first. */
export function compareKeys(x: number[], y: number[]) {
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const difference = (x[i] ?? 0) - (y[i] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}
