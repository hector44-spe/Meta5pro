import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { getSettings } from "@/lib/appSettings";
import type { CopyExpert } from "@/types/copy-trading";
import { normalizeExpertPicture, normalizeExpertPictures } from "@/lib/copy-expert-image";
import { getCatalogExperts, saveCatalogExpert, setCatalogExpertSubscription } from "@/lib/relational-catalogs";
import { PaymentQuoteUnavailableError, quotePaymentFunding } from "@/lib/payment-funding";
import { withAdminAudit } from "@/lib/admin-audit";

export const dynamic = "force-dynamic";

export type { CopyExpert };

async function getStoredExperts(): Promise<CopyExpert[]> {
  return normalizeExpertPictures(await getCatalogExperts()) as CopyExpert[];
}

async function saveStoredExperts(experts: CopyExpert[]): Promise<void> {
  for (const expert of experts) await saveCatalogExpert(expert);
}

// GET: list experts and current user info
export async function GET() {
  try {
    const session = await getSession();
    const isAdmin = session?.role === "ADMIN";

    const settings = await getSettings("copyExperts");
    const requireAccessCode = Boolean(settings?.requireAccessCode);

    if (requireAccessCode && !isAdmin) {
      const cookieStore = await cookies();
      const isUnlocked = cookieStore.get("mg5_copy_access_unlocked")?.value === "1";
      if (!isUnlocked) {
        return NextResponse.json(
          {
            success: true,
            locked: true,
            requireAccessCode: true,
            experts: [],
            userId: session?.userId || "user_guest",
            isAdmin: false,
          },
          { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } },
        );
      }
    }

    const experts = await getStoredExperts();

    return NextResponse.json(
      {
        success: true,
        locked: false,
        experts,
        userId: session?.userId || "user_guest",
        isAdmin,
      },
      { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } },
    );
  } catch (err: any) {
    console.error("Error fetching copy trading experts:", err);
    return NextResponse.json(
      { error: "Failed to fetch experts" },
      { status: 500 }
    );
  }
}

// PUT: Admin save/update or delete an expert
async function putExpert(req: Request) {
  try {
    const session = await getSession();
    if (!session || session.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Unauthorized. Admin only." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { action, expert, expertId } = body;
    let experts = await getStoredExperts();

    if (action === "delete") {
      if (!expertId) {
        return NextResponse.json(
          { error: "Missing expertId to delete" },
          { status: 400 }
        );
      }
      experts = experts.filter(
        (e) => e.id !== expertId && e.ref !== expertId
      );
      await prisma.copyExpert.deleteMany({ where: { OR: [{ id: expertId }, { ref: expertId }] } });
      return NextResponse.json({ success: true, experts });
    }

    if (action === "save") {
      if (!expert || !expert.name) {
        return NextResponse.json(
          { error: "Invalid expert data" },
          { status: 400 }
        );
      }

      const id = expert.id || expert.ref || `expert_${Date.now()}`;
      const existingIdx = experts.findIndex(
        (e) => e.id === id || e.ref === id
      );

      const expertPayload: CopyExpert = {
        id,
        ref: expert.ref || id,
        name: expert.name,
        username: expert.username || "",
        picture: normalizeExpertPicture(expert.picture, id),
        bio: expert.bio || "",
        winRate: Number(expert.winRate) || 0,
        profitShare: Number(expert.profitShare) || 0,
        wins: Number(expert.wins) || 0,
        losses: Number(expert.losses) || 0,
        tradesCount: Number(expert.tradesCount) || 0,
        minimumStartUp: Number(expert.minimumStartUp) || 0,
        followers: Number(expert.followers) || 0,
        tickType: expert.tickType || "none",
        subscriberList: Array.isArray(expert.subscriberList)
          ? expert.subscriberList
          : existingIdx >= 0
          ? experts[existingIdx].subscriberList
          : [],
      };

      if (existingIdx >= 0) {
        experts[existingIdx] = expertPayload;
      } else {
        experts.unshift(expertPayload);
      }

      await saveStoredExperts(experts);
      return NextResponse.json({ success: true, experts });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (err: any) {
    console.error("Error managing expert:", err);
    return NextResponse.json(
      { error: err.message || "Internal server error" },
      { status: 500 }
    );
  }
}

export const PUT = withAdminAudit("ADMIN_COPY_EXPERTS", putExpert);

// POST: Copy or Cancel copying an expert for the current user
async function postExpertSubscription(req: Request) {
  try {
    const session = await getSession();
    if (!session || !session.userId) {
      return NextResponse.json(
        { error: "Please log in to copy an expert." },
        { status: 401 }
      );
    }

    const { expertId, action, fundingAsset = "USD" } = await req.json();
    if (!expertId || !action) {
      return NextResponse.json(
        { error: "Missing expertId or action" },
        { status: 400 }
      );
    }

    const experts = await getStoredExperts();
    const idx = experts.findIndex(
      (e) => e.id === expertId || e.ref === expertId
    );

    if (idx === -1) {
      return NextResponse.json({ error: "Expert not found" }, { status: 404 });
    }

    const target = experts[idx];
    const subList = Array.isArray(target.subscriberList)
      ? [...target.subscriberList]
      : [];

    if (action === "copy") {
      const user = await prisma.user.findUnique({
        where: { id: session.userId },
        include: { wallet: true },
      });

      if (!user) {
        return NextResponse.json({ error: "User not found" }, { status: 404 });
      }

      const funding = await quotePaymentFunding(fundingAsset, target.minimumStartUp || 0.01);
      let available = Number(user.wallet?.mainBalance || 0);
      if (!funding.isCash) {
        const [canonical, deposits, debits] = await Promise.all([
          prisma.assetBalance.findUnique({
            where: { userId_symbol: { userId: session.userId, symbol: funding.assetSymbol } },
            select: { amount: true },
          }),
          prisma.transaction.aggregate({
            where: { userId: session.userId, type: "DEPOSIT", status: "APPROVED", assetSymbol: funding.assetSymbol },
            _sum: { assetAmount: true },
          }),
          prisma.transaction.aggregate({
            where: {
              userId: session.userId,
              assetSymbol: funding.assetSymbol,
              OR: [
                { type: "WITHDRAWAL", status: { in: ["PENDING", "APPROVED"] } },
                { type: "ASSET_PAYMENT_DEBIT", status: "APPROVED" },
              ],
            },
            _sum: { assetAmount: true },
          }),
        ]);
        available = Number(canonical?.amount || 0)
          + Math.max(0, Number(deposits._sum.assetAmount || 0) - Number(debits._sum.assetAmount || 0));
      }
      if (target.minimumStartUp && available < funding.assetAmount) {
        return NextResponse.json(
          {
            error: `Insufficient ${funding.assetSymbol} value. Minimum startup is $${target.minimumStartUp.toLocaleString()}`,
          },
          { status: 400 }
        );
      }

      if (!subList.includes(session.userId)) {
        subList.push(session.userId);
        target.followers = Number(target.followers || 0) + 1;
      }
    } else if (action === "cancel") {
      const uIndex = subList.indexOf(session.userId);
      if (uIndex !== -1) {
        subList.splice(uIndex, 1);
        target.followers = Math.max(0, Number(target.followers || 0) - 1);
      }
    }

    target.subscriberList = subList;
    await setCatalogExpertSubscription(target.id, session.userId, action === "copy");
    const refreshed = (await getStoredExperts()).find((item) => item.id === target.id) ?? target;

    return NextResponse.json({
      success: true,
      message:
        action === "copy"
          ? "Expert copied successfully!"
          : "Copying cancelled successfully.",
      expert: refreshed,
    });
  } catch (err: any) {
    if (err instanceof PaymentQuoteUnavailableError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    console.error("Error in copy trading action:", err);
    return NextResponse.json(
      { error: err.message || "Failed to process request" },
      { status: 500 }
    );
  }
}

export const POST = withAdminAudit("ADMIN_COPY_SUBSCRIPTIONS", postExpertSubscription);
