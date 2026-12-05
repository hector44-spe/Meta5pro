/**
 * Converts a provider's 24-hour percentage movement into the dollar movement
 * represented by a holding's current value.
 */
export function marketValueChange24h(currentValue: number, changePercent: number): number {
  if (!Number.isFinite(currentValue) || currentValue <= 0 || !Number.isFinite(changePercent) || changePercent <= -100) {
    return 0;
  }

  const previousValue = currentValue / (1 + changePercent / 100);
  return currentValue - previousValue;
}

/** Percentage movement for the complete account, including unchanged cash. */
export function portfolioChangePercent24h(currentValue: number, changeUsd: number): number {
  if (!Number.isFinite(currentValue) || !Number.isFinite(changeUsd)) return 0;
  const previousValue = currentValue - changeUsd;
  return previousValue > 0 ? (changeUsd / previousValue) * 100 : 0;
}
