import { prisma } from "@/lib/prisma";
import { atomic, creditMain, creditAsset, insertTransaction, money } from "@/lib/ledger";
import { getVerifiedPrice } from "@/lib/prices";
import { fmtUsd } from "@/lib/notify";
import { getTradeConfig } from "@/lib/trade-config";

export async function closePositionAndSettle({
  positionId,
  overridePnl,
  fundingAssetOverride,
  closedByAdmin = false,
}: {
  positionId: string;
  overridePnl?: number;
  fundingAssetOverride?: string;
  closedByAdmin?: boolean;
}) {
  const pos = await prisma.position.findUnique({
    where: { id: positionId },
  });

  if (!pos) {
    throw new Error("Position not found");
  }
  if (pos.status === "CLOSED") {
    throw new Error("Position is already closed");
  }

  const entryPrice = pos.entryPrice.toNumber();
  const amount = pos.amount.toNumber();
  const requiredMargin = amount / pos.leverage;
  const currentMarkPrice = await getVerifiedPrice(pos.symbol);
  if (!currentMarkPrice) {
    throw new Error(`A recent verified price for ${pos.symbol} is unavailable`);
  }

  const config = await getTradeConfig(pos.id);

  let finalPnl: number;
  if (typeof overridePnl === "number" && !isNaN(overridePnl)) {
    finalPnl = money(overridePnl);
  } else if (config?.isCustomPnl && typeof config.customPnl === "number") {
    finalPnl = money(config.customPnl);
  } else if (pos.pnl && pos.pnl.toNumber() !== 0) {
    finalPnl = pos.pnl.toNumber();
  } else {
    const move = pos.type === "BUY"
      ? (currentMarkPrice - entryPrice) / entryPrice
      : (entryPrice - currentMarkPrice) / entryPrice;
    finalPnl = money(move * amount);
  }

  const returnCapital = money(Math.max(0, requiredMargin + finalPnl));
  const fundingAsset = (fundingAssetOverride || pos.fundingAsset || "USD").toUpperCase();
  const isUsdFunding = fundingAsset === "USD";

  // Calculate return in funding asset units if not USD
  let currentFundingPrice = 1;
  let returnAssetUnits = returnCapital;

  if (!isUsdFunding) {
    if (fundingAsset === "USDT" || fundingAsset === "USDC") {
      currentFundingPrice = 1;
    } else {
      const p = await getVerifiedPrice(fundingAsset);
      currentFundingPrice = p && p > 0 ? p : (config?.entryFundingAssetPrice || 1);
    }
    returnAssetUnits = Number((returnCapital / currentFundingPrice).toFixed(8));
  }

  const newBalance = await atomic(async (tx) => {
    const res = await tx.position.updateMany({
      where: { id: pos.id, status: "OPEN" },
      data: {
        status: "CLOSED",
        pnl: finalPnl,
        closedAt: new Date(),
        fundingAsset,
      },
    });

    if (res.count !== 1) return null;

    let balance: number;
    if (isUsdFunding) {
      balance = await creditMain(tx, pos.userId, returnCapital, {
        referenceType: "TRADE_CLOSE",
        description: `Returned capital + PnL for trade #${pos.id.slice(0, 8)}`,
      });
    } else {
      balance = await creditAsset(tx, pos.userId, fundingAsset, returnAssetUnits, {
        referenceType: "TRADE_CLOSE",
        description: `Returned capital + PnL for trade #${pos.id.slice(0, 8)} funded with ${fundingAsset}`,
        usdValue: returnCapital,
      });
    }

    await insertTransaction(tx, {
      userId: pos.userId,
      type: "TRADE_CLOSE",
      amount: returnCapital,
      currency: pos.symbol,
      assetSymbol: isUsdFunding ? null : fundingAsset,
      assetAmount: isUsdFunding ? null : returnAssetUnits,
      txHash: `CLOSE_${pos.id.substring(0, 8).toUpperCase()}`,
      status: "APPROVED",
    });

    await tx.closedTradeResult.create({
      data: {
        positionId: pos.id,
        userId: pos.userId,
        fundingAsset,
        marketSymbol: pos.symbol,
        pnl: finalPnl,
      },
    });

    const outcome = finalPnl >= 0 ? "profit" : "loss";
    const signedPnl = `${finalPnl >= 0 ? "+" : "-"}${fmtUsd(Math.abs(finalPnl))}`;
    const returnDesc = isUsdFunding
      ? `${fmtUsd(returnCapital)} returned to your trading balance`
      : `${returnAssetUnits.toFixed(6)} ${fundingAsset} (~${fmtUsd(returnCapital)}) returned to your ${fundingAsset} balance`;

    await tx.notification.create({
      data: {
        userId: pos.userId,
        kind: finalPnl >= 0 ? "trade_profit" : "trade_loss",
        title: `${signedPnl} ${outcome} made`,
        body: `${signedPnl} ${outcome} made using ${fundingAsset} on ${pos.symbol}. ${returnDesc}.`,
      },
    });

    return balance;
  });

  if (newBalance === null) {
    throw new Error("Position is already closed");
  }

  const message = isUsdFunding
    ? `Position closed. Realized PnL: ${finalPnl >= 0 ? "+" : ""}$${finalPnl.toFixed(2)}. Capital returned: $${returnCapital.toFixed(2)}`
    : `Position closed. Realized PnL: ${finalPnl >= 0 ? "+" : ""}$${finalPnl.toFixed(2)}. Capital returned: ${returnAssetUnits.toFixed(6)} ${fundingAsset} (~$${returnCapital.toFixed(2)})`;

  return {
    success: true,
    pnl: finalPnl,
    returnCapital,
    returnAssetUnits: isUsdFunding ? null : returnAssetUnits,
    newBalance,
    fundingAsset,
    message,
  };
}
