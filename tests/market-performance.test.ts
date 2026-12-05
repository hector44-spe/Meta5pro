import { describe, expect, it } from "vitest";
import { marketValueChange24h, portfolioChangePercent24h } from "@/lib/market-performance";

describe("24-hour market performance", () => {
  it("derives a holding's dollar gain from the provider percentage", () => {
    expect(marketValueChange24h(110, 10)).toBeCloseTo(10, 8);
  });

  it("derives a holding's dollar loss from the provider percentage", () => {
    expect(marketValueChange24h(90, -10)).toBeCloseTo(-10, 8);
  });

  it("dilutes asset movement against unchanged account cash", () => {
    expect(portfolioChangePercent24h(1_010, 10)).toBeCloseTo(1, 8);
  });

  it("does not emit invalid values for unusable provider data", () => {
    expect(marketValueChange24h(100, -100)).toBe(0);
    expect(portfolioChangePercent24h(0, 10)).toBe(0);
  });
});
