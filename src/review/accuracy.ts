export function moveAccuracy(loss: number): number {
  const x = 103.1668 * Math.exp(-0.04354 * loss * 100) - 3.1669;
  return Math.min(100, Math.max(0, x));
}

export function averageAccuracy(values: number[]): number | undefined {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : undefined;
}
