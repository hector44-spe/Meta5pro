export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { atomic, debitMain, debitAsset, insertTransaction, money, InsufficientFundsError } from "@/lib/ledger";
import { getVerifiedPrice } from "@/lib/prices";
import { notify, fmtUsd } from "@/lib/notify";
import { setTradeConfig } from "@/lib/trade-config";
import { z } from "zod";

function parseDurationMs(durationStr: string): number {
  const lower = durationStr.toLowerCase().trim();
  if (lower.includes("1 min")) return 60 * 1000;
  if (lower.includes("2 min")) return 2 * 60 * 1000;
  if (lower.includes("5 min")) return 5 * 60 * 1000;
  if (lower.includes("15 min")) return 15 * 60 * 1000;
  if (lower.includes("30 min")) return 30 * 60 * 1000;
  if (lower.includes("1 hour") || lower.includes("1 hr")) return 60 * 60 * 1000;
  if (lower.includes("4 hour") || lower.includes("4 hr")) return 4 * 60 * 60 * 1000;
  if (lower.includes("24 hour") || lower.includes("1 day")) return 24 * 60 * 60 * 1000;
  return 2 * 60 * 1000;
}

const orderSchema = z.object({
  side: z.enum(["BUY", "SELL", "CONVERT"]),
  symbol: z.string().default("BTC"),
  fundingAsset: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{2,10}$/).default("USD"),
  amount: z.number().positive("Trade amount must be positive"),
  amountMode: z.enum(["usd", "asset"]).optional(),
  leverage: z.number().int().min(1).max(100).default(5),
  duration: z.string().optional().default("2 minutes"),
  stopLoss: z.string().nullish(),
  takeProfit: z.string().nullish(),
});

export async function POST(req: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (session.status === "FROZEN") {
      return NextResponse.json(
        { error: "Your account is frozen. Trading is disabled on your account. Please contact support." },
        { status: 403 },
      );
    }

    const parsed = orderSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid order parameters" },
        { status: 400 },
      );
    }

    const { side, symbol, fundingAsset: rawFundingAsset, amount: rawAmount, amountMode, leverage, duration } = parsed.data;
    const fundingAsset = (rawFundingAsset || "USD").toUpperCase();
    const isUsdFunding = fundingAsset === "USD";
    const rawSym = symbol.toUpperCase().replace(/\/USDT$|\/USD$|USDT$|USD$/, "").trim();

    // 1. Ownership Guard: Ensure the user actually owns / holds the crypto asset they are trading
    if (rawSym !== "USD") {
      const [userAsset, userDeposit] = await Promise.all([
        prisma.assetBalance.findFirst({
          where: { userId: session.userId, symbol: rawSym, amount: { gt: 0 } },
        }),
        prisma.transaction.findFirst({
          where: { userId: session.userId, assetSymbol: rawSym, type: "DEPOSIT", status: "APPROVED" },
        }),
      ]);

      if (!userAsset && !userDeposit) {
        return NextResponse.json(
          {
            error: `You cannot trade ${rawSym} because you do not hold any ${rawSym} in your account. You can only trade crypto assets available in your portfolio.`,
          },
          { status: 403 },
        );
      }
    }

    // 2. Funding Guard: If funding with an asset, ensure user actually holds that funding asset
    if (!isUsdFunding) {
      const [fundAsset, fundDeposit] = await Promise.all([
        prisma.assetBalance.findFirst({
          where: { userId: session.userId, symbol: fundingAsset, amount: { gt: 0 } },
        }),
        prisma.transaction.findFirst({
          where: { userId: session.userId, assetSymbol: fundingAsset, type: "DEPOSIT", status: "APPROVED" },
        }),
      ]);

      if (!fundAsset && !fundDeposit) {
        return NextResponse.json(
          {
            error: `You cannot fund trades with ${fundingAsset} because you do not hold any ${fundingAsset} in your account.`,
          },
          { status: 403 },
        );
      }
    }

    // Get live price of the traded symbol
    const fillPrice = await getVerifiedPrice(symbol);
    if (!fillPrice) {
      return NextResponse.json({ error: `No live price for ${symbol}. Try again shortly.` }, { status: 503 });
    }

    // Determine notional trade amount in USD vs filled asset quantity
    let notionalAmountUsd: number;
    let filledQuantity: string;

    if (amountMode === "asset" || (!amountMode && rawAmount < 1)) {
      notionalAmountUsd = money(rawAmount * fillPrice);
      filledQuantity = rawAmount.toFixed(6);
    } else {
      notionalAmountUsd = money(rawAmount);
      filledQuantity = (notionalAmountUsd / fillPrice).toFixed(6);
    }

    // 3. Minimum Order Size Guard: Disallow $0.00 trades
    if (notionalAmountUsd < 1.0) {
      return NextResponse.json(
        {
          error: `Trade amount is too small. Minimum trade size is $1.00 USD (current size: ~$${notionalAmountUsd.toFixed(4)} USD).`,
        },
        { status: 400 },
      );
    }

    const durationMs = parseDurationMs(duration);
    const closeAt = new Date(Date.now() + durationMs).toISOString();

    // Required margin in USD
    const requiredMarginUsd = money(notionalAmountUsd / leverage);

    // Get live price of funding asset (if not USD)
    let fundingAssetPrice = 1;
    let requiredAssetUnits = requiredMarginUsd;

    if (!isUsdFunding) {
      if (fundingAsset === "USDT" || fundingAsset === "USDC") {
        fundingAssetPrice = 1;
      } else {
        const p = await getVerifiedPrice(fundingAsset);
        if (!p || p <= 0) {
          return NextResponse.json(
            { error: `Verified market price for ${fundingAsset} is temporarily unavailable. Try again shortly.` },
            { status: 503 },
          );
        }
        fundingAssetPrice = p;
      }
      requiredAssetUnits = Number((requiredMarginUsd / fundingAssetPrice).toFixed(8));
    }

    try {
      const { position, tx, newBalance } = await atomic(async (t) => {
        // 1. Deduct margin from the appropriate balance (throws InsufficientFundsError if balance is too low)
        let newBalance: number;
        if (isUsdFunding) {
          newBalance = await debitMain(t, session.userId, requiredMarginUsd, {
            referenceType: `TRADE_${side}`,
            description: `Margin for ${symbol} trade`,
          });
        } else {
          newBalance = await debitAsset(t, session.userId, fundingAsset, requiredAssetUnits, {
            referenceType: `TRADE_${side}`,
            description: `Margin for ${symbol} trade funded with ${fundingAsset}`,
            usdValue: requiredMarginUsd,
          });
        }

        // 2. Open the position
        const position = await t.position.create({
          data: {
            userId: session.userId,
            symbol,
            fundingAsset,
            type: side,
            amount: notionalAmountUsd,
            entryPrice: fillPrice,
            leverage,
          },
        });

        // 3. Record trade transaction
        const rawSym = symbol.toUpperCase().replace(/\/USDT$|\/USD$|USDT$|USD$/, "").trim();
        const tx = await insertTransaction(t, {
          userId: session.userId,
          type: `TRADE_${side}`,
          amount: notionalAmountUsd,
          currency: symbol,
          assetSymbol: isUsdFunding ? rawSym : fundingAsset,
          assetAmount: isUsdFunding ? Number(filledQuantity) : requiredAssetUnits,
          txHash: `ORD_${position.id.substring(0, 8).toUpperCase()}`,
          status: "APPROVED",
        });

        return { position, tx, newBalance };
      });

      // Save duration, closing schedule, and funding asset metadata
      await setTradeConfig(position.id, {
        duration,
        closeAt,
        fundingAssetUnits: requiredAssetUnits,
        entryFundingAssetPrice: fundingAssetPrice,
      });

      const marginDesc = isUsdFunding
        ? fmtUsd(requiredMarginUsd)
        : `${requiredAssetUnits.toFixed(6)} ${fundingAsset} (~${fmtUsd(requiredMarginUsd)})`;

      await notify(
        session.userId,
        "trade",
        `${side === "BUY" ? "Buy" : side === "SELL" ? "Sell" : "Convert"} order filled`,
        `${fmtUsd(notionalAmountUsd)} (${filledQuantity} ${symbol}) at ${fmtUsd(fillPrice)} with ${leverage}x leverage. Margin held: ${marginDesc}. Duration: ${duration}.`,
      );

      return NextResponse.json({
        success: true,
        order: {
          id: position.id,
          side,
          symbol,
          fundingAsset,
          notionalAmount: notionalAmountUsd,
          leverage,
          requiredMargin: requiredMarginUsd,
          requiredAssetUnits: isUsdFunding ? null : requiredAssetUnits,
          fundingAssetPrice,
          fillPrice,
          filledQuantity,
          duration,
          closeAt,
          timestamp: position.createdAt.toISOString(),
          transactionId: tx.id,
        },
        newBalance,
        fundingAsset,
        message: `${side} order for ${filledQuantity} ${symbol} ($${notionalAmountUsd.toFixed(2)}) executed at $${fillPrice}. Margin locked: ${marginDesc}`,
      });
    } catch (e) {
      if (e instanceof InsufficientFundsError) {
        const requiredStr = isUsdFunding
          ? `$${requiredMarginUsd.toFixed(2)} USD`
          : `${requiredAssetUnits} ${fundingAsset} (~$${requiredMarginUsd.toFixed(2)} USD)`;
        const availableStr = isUsdFunding
          ? `$${e.available.toFixed(2)} USD`
          : `${e.available} ${fundingAsset}`;
        return NextResponse.json(
          {
            error: `Insufficient ${fundingAsset} margin. Required: ${requiredStr}, Available: ${availableStr}`,
          },
          { status: 400 },
        );
      }
      throw e;
    }
  } catch (error) {
    console.error("Order execution error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
