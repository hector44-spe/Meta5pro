export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { getPrices } from "@/lib/prices";
import { marketValueChange24h } from "@/lib/market-performance";

const roundTo = (value: number, digits: number) => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

/**
 * Per-asset holdings for the signed-in user:
 *   approved deposits − (pending + approved) withdrawals, per coin,
 * valued at the live price. Pending withdrawals count as already out
 * because those funds are on hold.
 */
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // Market and database work run together so waiting for a verified cold-start
  // price snapshot does not add another serial delay to the holdings request.
  const pricesPromise = getPrices();
  const holdingsPromise = Promise.all([
    prisma.transaction.groupBy({
      by: ["assetSymbol"],
      where: { userId: session.userId, type: "DEPOSIT", status: "APPROVED", assetSymbol: { not: null } },
      _sum: { assetAmount: true, amount: true },
    }),
    prisma.transaction.groupBy({
      by: ["assetSymbol"],
      where: {
        userId: session.userId,
        assetSymbol: { not: null },
        OR: [
          { type: "WITHDRAWAL", status: { in: ["PENDING", "APPROVED"] } },
          { type: "ASSET_PAYMENT_DEBIT", status: "APPROVED" },
        ],
      },
      _sum: { assetAmount: true, amount: true },
    }),
    prisma.transaction.groupBy({
      by: ["assetSymbol"],
      where: { userId: session.userId, type: "DEPOSIT", status: "PENDING", assetSymbol: { not: null } },
      _sum: { assetAmount: true },
    }),
    prisma.transaction.findMany({
      where: {
        userId: session.userId,
        type: { in: ["TRADE_CONVERT", "ASSET_BASIS"] },
        status: "APPROVED",
        assetSymbol: { not: null },
      },
      orderBy: { createdAt: "asc" },
      select: { currency: true, amount: true, assetSymbol: true, assetAmount: true },
    }),
    prisma.assetBalance
      .findMany({ where: { userId: session.userId, amount: { gt: 0 } } })
      .catch((error) => {
        console.error("Asset balance lookup failed; returning deposit holdings only:", error);
        return [];
      }),
    prisma.closedTradeResult.groupBy({
      by: ["fundingAsset"],
      where: { userId: session.userId },
      _sum: { pnl: true },
    }),
  ]);
  const [snap, [deposits, withdrawals, pendingDeposits, conversions, portfolioAssets, closedTradeResults]] = await Promise.all([
    pricesPromise,
    holdingsPromise,
  ]);

  // Older approved deposits pre-date assetSymbol/assetAmount. Repair them once
  // using their booked USD value and the first available market snapshot so
  // they remain visible and move with subsequent prices instead of vanishing.
  void prisma.transaction.findMany({
    where: {
      userId: session.userId,
      type: "DEPOSIT",
      OR: [{ assetSymbol: null }, { assetAmount: null }],
    },
    select: { id: true, amount: true, currency: true, assetSymbol: true },
  }).then((legacyDeposits) => Promise.all(legacyDeposits.map(async (transaction) => {
    const parsedSymbol = transaction.assetSymbol?.toUpperCase()
      || transaction.currency.trim().match(/^([A-Z0-9]{2,10})/i)?.[1]?.toUpperCase();
    const price = parsedSymbol ? snap.prices[parsedSymbol] : null;
    if (!parsedSymbol || !price || price <= 0) return;
    await prisma.transaction.update({
      where: { id: transaction.id },
      data: {
        assetSymbol: parsedSymbol,
        assetAmount: transaction.amount.toNumber() / price,
      },
    });
  }))).catch((error) => console.error("Legacy holding repair failed:", error));

  const externalUnits = new Map<string, number>();
  const externalBook = new Map<string, number>();
  const externalCost = new Map<string, number>();
  const convertedUnits = new Map<string, number>();
  const convertedCost = new Map<string, number>();
  const portfolioUnits = new Map<string, number>();
  const realizedTradePnl = new Map<string, number>();

  for (const result of closedTradeResults) {
    realizedTradePnl.set(result.fundingAsset.toUpperCase(), Number(result._sum.pnl ?? 0));
  }

  // 1. Deposits (Strictly APPROVED deposits only)
  for (const d of deposits) {
    if (d.assetSymbol) {
      const sym = d.assetSymbol.toUpperCase();
      const depositUnits = Number(d._sum.assetAmount ?? 0);
      externalUnits.set(sym, (externalUnits.get(sym) ?? 0) + depositUnits);
      externalBook.set(sym, (externalBook.get(sym) ?? 0) + Number(d._sum.amount ?? 0));
    }
  }

  // 2. Withdrawals
  for (const w of withdrawals) {
    if (w.assetSymbol) {
      const sym = w.assetSymbol.toUpperCase();
      externalUnits.set(sym, (externalUnits.get(sym) ?? 0) - Number(w._sum.assetAmount ?? 0));
      externalBook.set(sym, (externalBook.get(sym) ?? 0) - Number(w._sum.amount ?? 0));
    }
  }

  // Keep the acquisition basis of the remaining externally deposited units.
  for (const d of deposits) {
    if (!d.assetSymbol) continue;
    const sym = d.assetSymbol.toUpperCase();
    const depositedUnits = Number(d._sum.assetAmount ?? 0);
    const remainingUnits = Math.max(0, externalUnits.get(sym) ?? 0);
    const remainingRatio = depositedUnits > 0 ? Math.min(1, remainingUnits / depositedUnits) : 0;
    externalCost.set(sym, Number(d._sum.amount ?? 0) * remainingRatio);
  }

  // 3. Canonical balances created by conversions.
  for (const asset of portfolioAssets) {
    portfolioUnits.set(asset.symbol.toUpperCase(), asset.amount.toNumber());
  }

  // Rebuild the conversion cost ledger chronologically. USD purchases establish
  // acquisition cost; asset-to-asset conversions carry the source asset's
  // weighted-average cost into the received asset instead of resetting P&L.
  for (const conversion of conversions) {
    if (!conversion.assetSymbol) continue;
    const from = conversion.currency.toUpperCase();
    const to = conversion.assetSymbol.toUpperCase();
    const receivedUnits = Number(conversion.assetAmount ?? 0);

    if (from === "USD") {
      if (to !== "USD" && receivedUnits > 0) {
        convertedUnits.set(to, (convertedUnits.get(to) ?? 0) + receivedUnits);
        convertedCost.set(to, (convertedCost.get(to) ?? 0) + conversion.amount.toNumber());
      }
      continue;
    }

    const sourceUnits = convertedUnits.get(from) ?? 0;
    const sourceCost = convertedCost.get(from) ?? 0;
    const removedUnits = Math.min(sourceUnits, conversion.amount.toNumber());
    const removedCost = sourceUnits > 0 ? sourceCost * (removedUnits / sourceUnits) : 0;
    convertedUnits.set(from, Math.max(0, sourceUnits - removedUnits));
    convertedCost.set(from, Math.max(0, sourceCost - removedCost));

    // If historical source cost is unknown, leave the received units uncovered;
    // the calculation below initializes only that unknown portion at current
    // value rather than inventing an artificial gain.
    if (to !== "USD" && receivedUnits > 0 && removedCost > 0) {
      convertedUnits.set(to, (convertedUnits.get(to) ?? 0) + receivedUnits);
      convertedCost.set(to, (convertedCost.get(to) ?? 0) + removedCost);
    }
  }

  // Older AssetBalance rows may pre-date acquisition transactions. Previously
  // their unknown basis was recalculated from the latest price on every request,
  // which permanently forced their return to $0. Snapshot that uncovered basis
  // once with a deterministic transaction id, then let future prices move it.
  const legacyBasisRows = [...portfolioUnits.entries()].flatMap(([symbol, balanceUnits]) => {
    const knownUnits = convertedUnits.get(symbol) ?? 0;
    const uncoveredUnits = Math.max(0, balanceUnits - knownUnits);
    const price = snap.prices[symbol];
    if (!(uncoveredUnits > 0) || !(price > 0)) return [];
    const basisUsd = roundTo(uncoveredUnits * price, 2);
    return [{ symbol, uncoveredUnits, basisUsd }];
  });

  await Promise.all(legacyBasisRows.map(({ symbol, uncoveredUnits, basisUsd }) =>
    prisma.transaction.upsert({
      where: { id: `legacy-basis:${session.userId}:${symbol}` },
      create: {
        id: `legacy-basis:${session.userId}:${symbol}`,
        userId: session.userId,
        type: "ASSET_BASIS",
        amount: basisUsd,
        currency: "USD",
        assetSymbol: symbol,
        assetAmount: uncoveredUnits,
        status: "APPROVED",
        approvedAt: new Date(),
      },
      update: {},
    }),
  ));

  // Include the just-created basis immediately rather than waiting for the next
  // 15-second holdings refresh.
  for (const { symbol, uncoveredUnits, basisUsd } of legacyBasisRows) {
    convertedUnits.set(symbol, (convertedUnits.get(symbol) ?? 0) + uncoveredUnits);
    convertedCost.set(symbol, (convertedCost.get(symbol) ?? 0) + basisUsd);
  }

  const pending = new Map(pendingDeposits.map((p) => [p.assetSymbol!.toUpperCase(), Number(p._sum.assetAmount ?? 0)]));
  const symbols = new Set([...externalUnits.keys(), ...portfolioUnits.keys(), ...pending.keys(), ...realizedTradePnl.keys()]);
  const holdings = [...symbols]
    .map((symbol) => {
      const depositedUnits = Math.max(0, externalUnits.get(symbol) ?? 0);
      const convertedBalance = Math.max(0, portfolioUnits.get(symbol) ?? 0);
      const u = depositedUnits + convertedBalance;
      const price = snap.prices[symbol] ?? null;
      const usd = price != null ? u * price : null;
      const acquiredByConversion = convertedUnits.get(symbol) ?? 0;
      const knownConvertedCost = convertedCost.get(symbol) ?? 0;
      const coveredConvertedUnits = Math.min(convertedBalance, acquiredByConversion);
      const convertedBasis = acquiredByConversion > 0
        ? knownConvertedCost * (coveredConvertedUnits / acquiredByConversion)
        : 0;
      const uncoveredConvertedUnits = Math.max(0, convertedBalance - coveredConvertedUnits);
      const costBasisUsd = (externalCost.get(symbol) ?? 0) + convertedBasis + (price != null ? uncoveredConvertedUnits * price : 0);
      const changeUsd = usd != null ? usd - costBasisUsd : 0;
      const changePercent = costBasisUsd > 0 ? (changeUsd / costBasisUsd) * 100 : 0;
      const marketChange24h = Number.isFinite(snap.changes24h[symbol]) ? snap.changes24h[symbol] : 0;
      const marketChange24hUsd = usd != null ? marketValueChange24h(usd, marketChange24h) : 0;
      const tradePnl = realizedTradePnl.get(symbol) ?? 0;
      return {
        symbol,
        units: Number(u.toFixed(8)),
        price,
        // Preserve sub-cent movement for smaller portfolios. Presentation
        // components decide how many decimals to show.
        usd: usd != null ? roundTo(usd, 6) : null,
        costBasisUsd: roundTo(costBasisUsd, 6),
        changeUsd: roundTo(changeUsd, 6),
        changePercent: roundTo(changePercent, 6),
        marketChange24h: roundTo(marketChange24h, 6),
        marketChange24hUsd: roundTo(marketChange24hUsd, 6),
        externalBookUsd: Math.round((externalBook.get(symbol) ?? 0) * 100) / 100,
        pendingUnits: Number((pending.get(symbol) ?? 0).toFixed(8)),
        realizedTradePnl: Math.round(tradePnl * 100) / 100,
      };
    })
    .filter((h) => h.units > 0 || h.pendingUnits > 0 || h.realizedTradePnl !== 0)
    .sort((a, b) => (b.usd ?? 0) - (a.usd ?? 0));

  const totalUsd = holdings.reduce((sum, holding) => sum + (holding.usd ?? 0), 0);
  const totalCostBasisUsd = holdings.reduce((sum, holding) => sum + holding.costBasisUsd, 0);
  const totalChangeUsd = totalUsd - totalCostBasisUsd;
  const totalMarketChange24hUsd = holdings.reduce((sum, holding) => sum + holding.marketChange24hUsd, 0);
  const previousHoldingsValue = totalUsd - totalMarketChange24hUsd;
  const externalBookUsd = [...externalBook.values()].reduce((sum, amount) => sum + amount, 0);

  return NextResponse.json({
    success: true,
    holdings,
    summary: {
      totalUsd: roundTo(totalUsd, 6),
      totalCostBasisUsd: roundTo(totalCostBasisUsd, 6),
      totalChangeUsd: roundTo(totalChangeUsd, 6),
      totalChangePercent: totalCostBasisUsd > 0 ? roundTo((totalChangeUsd / totalCostBasisUsd) * 100, 6) : 0,
      totalMarketChange24hUsd: roundTo(totalMarketChange24hUsd, 6),
      totalMarketChange24hPercent: previousHoldingsValue > 0
        ? roundTo((totalMarketChange24hUsd / previousHoldingsValue) * 100, 6)
        : 0,
      externalBookUsd: Math.round(externalBookUsd * 100) / 100,
      equityAdjustmentUsd: roundTo(totalUsd - externalBookUsd, 6),
    },
    pricesUpdatedAt: snap.updatedAt,
    live: snap.live,
  });
}
