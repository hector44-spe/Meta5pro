import { describe, expect, it, vi } from "vitest";
import { debitPaymentFunding } from "@/lib/payment-funding";
import { InsufficientFundsError } from "@/lib/ledger";
import type { Tx } from "@/lib/prisma";

const quote = { assetSymbol: "BTC", assetPriceUsd: 100000, assetAmount: 0.0001, usdAmount: 10, isCash: false };

function fixture(balance: number) {
  const db = {
    $queryRaw: vi.fn(async (sql: TemplateStringsArray, key: string) => {
      expect(sql.join("?")).toMatch(/SELECT 1 AS locked FROM pg_advisory_xact_lock\(hashtext\(\?\)\)/i);
      expect(key).toBe("copier:BTC");
      return [{ locked: 1 }];
    }),
    assetBalance: {
      findUnique: vi.fn(async () => ({ amount: { toNumber: () => balance } })),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
    transaction: { aggregate: vi.fn(async () => ({ _sum: { assetAmount: null, amount: null } })) },
    ledgerEntry: { createMany: vi.fn() },
    wallet: { findUnique: vi.fn(async () => ({ mainBalance: 42 })) },
  };
  return { db, debit: () => debitPaymentFunding(db as unknown as Tx, "copier", quote, { referenceType: "COPY_TRADE_CREATE" }) };
}

describe("BTC copy trade funding", () => {
  it("locks before reading balances and debits the quoted units once", async () => {
    const { db, debit } = fixture(0.001);
    await expect(debit()).resolves.toBe(42);
    expect(db.$queryRaw).toHaveBeenCalledBefore(db.assetBalance.findUnique);
    expect(db.assetBalance.updateMany).toHaveBeenCalledTimes(1);
    expect(db.assetBalance.updateMany).toHaveBeenCalledWith({
      where: { userId: "copier", symbol: "BTC", amount: { gte: quote.assetAmount } },
      data: { amount: { decrement: quote.assetAmount } },
    });
    expect(db.ledgerEntry.createMany).toHaveBeenCalledTimes(1);
  });

  it("rejects insufficient BTC without charging cash or writing a ledger entry", async () => {
    const { db, debit } = fixture(0);
    await expect(debit()).rejects.toBeInstanceOf(InsufficientFundsError);
    expect(db.assetBalance.updateMany).not.toHaveBeenCalled();
    expect(db.ledgerEntry.createMany).not.toHaveBeenCalled();
  });
});
