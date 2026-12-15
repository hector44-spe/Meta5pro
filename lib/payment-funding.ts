import type { Tx } from "@/lib/prisma";
import { debitAsset, debitMain, getAssetBalance, InsufficientFundsError, money, type LedgerContext } from "@/lib/ledger";
import { getVerifiedPrice } from "@/lib/prices";

const ASSET_SYMBOL_RE = /^[A-Z0-9]{2,10}$/;

export class PaymentQuoteUnavailableError extends Error {
  constructor(public assetSymbol: string) {
    super(`A verified ${assetSymbol} price is temporarily unavailable`);
  }
}

export interface PaymentFundingQuote {
  assetSymbol: string;
  assetAmount: number;
  assetPriceUsd: number;
  usdAmount: number;
  isCash: boolean;
}

export function normalizeFundingAsset(value: unknown): string {
  const symbol = typeof value === "string" ? value.trim().toUpperCase() : "USD";
  if (!ASSET_SYMBOL_RE.test(symbol)) throw new Error("Invalid payment asset");
  return symbol;
}

/** Resolve the exact quantity to debit. Asset quantities round up so a payment is never underfunded. */
export async function quotePaymentFunding(value: unknown, usdAmount: number): Promise<PaymentFundingQuote> {
  const assetSymbol = normalizeFundingAsset(value);
  if (!(usdAmount > 0) || !Number.isFinite(usdAmount)) throw new Error("Invalid payment amount");
  if (assetSymbol === "USD") {
    return { assetSymbol, assetAmount: usdAmount, assetPriceUsd: 1, usdAmount, isCash: true };
  }

  const price = await getVerifiedPrice(assetSymbol);
  if (!(price && price > 0 && Number.isFinite(price))) {
    throw new PaymentQuoteUnavailableError(assetSymbol);
  }
  const assetAmount = Math.ceil((usdAmount / price) * 1e10) / 1e10;
  return { assetSymbol, assetAmount, assetPriceUsd: price, usdAmount, isCash: false };
}

export async function debitPaymentFunding(
  tx: Tx,
  userId: string,
  quote: PaymentFundingQuote,
  context: LedgerContext = {},
): Promise<number> {
  const paymentContext = { ...context, usdValue: quote.usdAmount };
  if (quote.isCash) return debitMain(tx, userId, quote.usdAmount, paymentContext);

  // Serialize spending for this user's asset. Approved deposits historically live in
  // Transaction rows, while conversions/admin allocations live in AssetBalance.
  // Prisma cannot deserialize the lock function's PostgreSQL void return type.
  await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${`${userId}:${quote.assetSymbol}`}))`;

  const canonicalUnits = await getAssetBalance(tx, userId, quote.assetSymbol);
  const [deposits, externalDebits] = await Promise.all([
    tx.transaction.aggregate({
      where: { userId, type: "DEPOSIT", status: "APPROVED", assetSymbol: quote.assetSymbol },
      _sum: { assetAmount: true, amount: true },
    }),
    tx.transaction.aggregate({
      where: {
        userId,
        assetSymbol: quote.assetSymbol,
        OR: [
          { type: "WITHDRAWAL", status: { in: ["PENDING", "APPROVED"] } },
          { type: "ASSET_PAYMENT_DEBIT", status: "APPROVED" },
        ],
      },
      _sum: { assetAmount: true, amount: true },
    }),
  ]);
  const externalUnits = Math.max(0, Number(deposits._sum.assetAmount ?? 0) - Number(externalDebits._sum.assetAmount ?? 0));
  const availableUnits = canonicalUnits + externalUnits;
  if (availableUnits + 1e-10 < quote.assetAmount) {
    throw new InsufficientFundsError(availableUnits, quote.assetSymbol);
  }

  const canonicalDebit = Math.min(canonicalUnits, quote.assetAmount);
  if (canonicalDebit > 0) {
    await debitAsset(tx, userId, quote.assetSymbol, canonicalDebit, {
      ...paymentContext,
      usdValue: canonicalDebit * quote.assetPriceUsd,
    });
  }

  const externalDebit = Number((quote.assetAmount - canonicalDebit).toFixed(10));
  if (externalDebit > 0) {
    const externalBookUsd = Math.max(0, Number(deposits._sum.amount ?? 0) - Number(externalDebits._sum.amount ?? 0));
    const basisDebitUsd = money(externalUnits > 0 ? externalBookUsd * (externalDebit / externalUnits) : 0);
    if (basisDebitUsd > 0) {
      await debitMain(tx, userId, basisDebitUsd, {
        ...context,
        referenceType: "ASSET_PAYMENT_DEBIT",
        currency: "USD",
        usdValue: basisDebitUsd,
      });
    }
    await tx.transaction.create({
      data: {
        userId,
        type: "ASSET_PAYMENT_DEBIT",
        amount: basisDebitUsd,
        currency: quote.assetSymbol,
        assetSymbol: quote.assetSymbol,
        assetAmount: externalDebit,
        status: "APPROVED",
        approvedAt: new Date(),
      },
    });
  }

  // Preserve the existing API contract: callers named this value `newBalance`
  // before asset funding existed, so it must remain the user's cash balance.
  const wallet = await tx.wallet.findUnique({ where: { userId }, select: { mainBalance: true } });
  return Number(wallet?.mainBalance ?? 0);
}
