"use client";

import React, { useCallback, useEffect, useMemo, useState, Suspense } from "react";
import { createPortal } from "react-dom";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  LayoutDashboard,
  ArrowDownToLine,
  ArrowUpFromLine,
  ListOrdered,
  Users,
  Wallet,
  LogOut,
  RefreshCw,
  Menu,
  X,
  Check,
  Search,
  Eye,
  Save,
  Copy,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Clock,
  ShieldCheck,
  UserX,
  UserCheck,
  DollarSign,
  Bell,
  ExternalLink,
  Loader2,
  RotateCcw,
  Wrench,
  TrendingUp,
  Radio,
  CreditCard,
  Layers,
  Sparkles,
  ArrowLeft,
  Cpu,
  UserPlus,
  ChevronDown,
  MessageSquare,
  ScanFace,
  Snowflake,
  Key,
  Mail,
  ClipboardList,
} from "lucide-react";
import styles from "./page.module.css";
import CustomConfirmModal, { CustomConfirmState } from "@/components/UI/CustomConfirmModal";
import AdminSettingsDrawer from "@/components/AdminSettingsDrawer";
import ExpertsSection from "./sections/ExpertsSection";
import TradesSection from "./sections/TradesSection";
import SignalsSection from "./sections/SignalsSection";
import StakingSection from "./sections/StakingSection";
import MiningSection from "./sections/MiningSection";
import ReferralsSection from "./sections/ReferralsSection";
import CardRequestsSection from "./sections/CardRequestsSection";
import CardsSection from "./sections/CardsSection";
import SubscriptionsSection from "./sections/SubscriptionsSection";
import DepositAddressSection from "./sections/DepositAddressSection";
import SupportSection from "./sections/SupportSection";
import VerificationSection from "./sections/VerificationSection";
import AuditLogsSection from "./sections/AuditLogsSection";
import assetsData from "@/data/assetsData.json";

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

interface AdminTx {
  id: string;
  userId: string;
  userEmail: string | null;
  userFullName: string | null;
  type: string;
  amount: number;
  currency: string;
  cryptoAddress: string | null;
  txHash: string | null;
  receiptUrl: string | null;
  assetSymbol?: string | null;
  assetAmount?: number | null;
  status: string;
  createdAt: string;
}

interface AddressItem {
  id: string;
  token: string;
  symbol: string;
  network: string;
  address: string;
  memo: string | null;
}

interface AdminUser {
  id: string;
  email: string;
  username: string;
  fullName: string | null;
  phoneNumber: string | null;
  role: string;
  status: string;
  createdAt: string;
  mainBalance: number;
  portfolioBalance: number;
  holdingsValue: number;
  interestBalance: number;
  totalDeposited: number;
  totalWithdrawn: number;
  withdrawalCode?: string | null;
  isVerified?: boolean;
}

const ADMIN_ASSET_OPTIONS = [
  { symbol: "USD", name: "US Dollar (Cash trading & withdrawal wallet)", type: "Cash" },
  ...(assetsData as Array<{ symbol: string; name: string; type: string }>),
]
  .filter((asset, index, list) => list.findIndex((item) => item.symbol.toUpperCase() === asset.symbol.toUpperCase()) === index)
  .sort((a, b) => a.symbol === "USD" ? -1 : b.symbol === "USD" ? 1 : a.name.localeCompare(b.name));

type Section =
  | "overview"
  | "deposits"
  | "withdrawals"
  | "users"
  | "experts"
  | "trades"
  | "signals"
  | "staking"
  | "mining"
  | "referrals"
  | "card-requests"
  | "cards"
  | "subscriptions"
  | "addresses"
  | "verifications"
  | "support"
  | "transactions"
  | "audit-logs";

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const usd = (n: number) =>
  `$${Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

const coins = (t: { assetSymbol?: string | null; assetAmount?: number | null }) =>
  t.assetSymbol && t.assetAmount ? `${Number(Number(t.assetAmount).toFixed(8))} ${t.assetSymbol}` : null;

const shortId = (id: string) => id.replace(/^tx_/, "").slice(0, 8).toUpperCase();

const typeLabel = (t: string) =>
  ({
    DEPOSIT: "Deposit",
    WITHDRAWAL: "Withdrawal",
    INVESTMENT_SUBSCRIBE: "Plan subscription",
    TRADE_BUY: "Trade (buy)",
    TRADE_SELL: "Trade (sell)",
    TRADE_CONVERT: "Trade (convert)",
    TRADE_CLOSE: "Trade closed",
  })[t] ?? t;

function StatusPill({ status }: { status: string }) {
  const cls =
    status === "APPROVED" || status === "ACTIVE"
      ? styles.pillGreen
      : status === "FROZEN"
        ? styles.pillCyan
        : status === "PENDING"
          ? styles.pillAmber
          : styles.pillRed;
  const label = status === "FROZEN" ? "Frozen" : status.charAt(0) + status.slice(1).toLowerCase();
  return <span className={`${styles.pill} ${cls}`}>{label}</span>;
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

function AdminContent() {
  const searchParams = useSearchParams();
  const urlSection = searchParams?.get("section") as Section | null;

  const validSections: Section[] = useMemo(
    () => [
      "overview",
      "deposits",
      "withdrawals",
      "users",
      "experts",
      "trades",
      "signals",
      "staking",
      "mining",
      "referrals",
      "card-requests",
      "cards",
      "subscriptions",
      "addresses",
      "verifications",
      "support",
      "transactions",
      "audit-logs",
    ],
    []
  );

  const [section, setSection] = useState<Section>(() => {
    if (urlSection && validSections.includes(urlSection)) return urlSection;
    return "overview";
  });

  // Keep section synced across refresh, deep links, and browser back/forward
  useEffect(() => {
    if (urlSection && validSections.includes(urlSection) && urlSection !== section) {
      setSection(urlSection);
    }
  }, [urlSection, validSections, section]);

  useEffect(() => {
    const onPop = () => {
      try {
        const s = new URLSearchParams(window.location.search).get("section") as Section;
        if (s && validSections.includes(s)) {
          setSection(s);
        }
      } catch {}
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [validSections]);
  const [navOpen, setNavOpen] = useState(false);
  const [manageDrawerOpen, setManageDrawerOpen] = useState(false);

  const [transactions, setTransactions] = useState<AdminTx[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [addresses, setAddresses] = useState<AddressItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [adminEmail, setAdminEmail] = useState("");
  const [pendingVerifications, setPendingVerifications] = useState(0);
  const [cardsCount, setCardsCount] = useState(0);
  const [subscriptionsCount, setSubscriptionsCount] = useState(0);

  // Approve / reject confirmation
  const [confirmTx, setConfirmTx] = useState<{ tx: AdminTx; action: "approve" | "reject" } | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState("");

  // Proof preview
  const [previewProofUrl, setPreviewProofUrl] = useState<string | null>(null);

  // Toast
  const [toast, setToast] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const flash = useCallback((kind: "ok" | "error", text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => setToast(null), 3500);
  }, []);

  const loadAll = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const fetchOpts: RequestInit = {
        cache: "no-store",
        headers: {
          "Cache-Control": "no-cache, no-store, must-revalidate",
          Pragma: "no-cache",
        },
      };
      const [txRes, userRes, addrRes, meRes, verifRes, cardsRes, subsRes] = await Promise.all([
        fetch("/api/admin/transactions", fetchOpts),
        fetch("/api/admin/users", fetchOpts),
        fetch("/api/settings/addresses", fetchOpts),
        fetch("/api/auth/me", fetchOpts),
        fetch("/api/admin/verifications", fetchOpts),
        fetch("/api/admin/cards", fetchOpts),
        fetch("/api/admin/subscriptions", fetchOpts),
      ]);
      if (txRes.ok) setTransactions((await txRes.json()).transactions || []);
      if (userRes.ok) setUsers((await userRes.json()).users || []);
      if (addrRes.ok) setAddresses((await addrRes.json()).addresses || []);
      if (meRes.ok) setAdminEmail((await meRes.json()).user?.email || "");
      if (verifRes.ok) {
        const vData = await verifRes.json();
        const pending = (vData.submissions || []).filter((s: { status: string }) => s.status === "PENDING").length;
        setPendingVerifications(pending);
      }
      if (cardsRes.ok) {
        const cData = await cardsRes.json();
        const cList = cData.cards || [];
        const pending = cList.filter((c: any) => c.status === "pending").length;
        setCardsCount(pending > 0 ? pending : cList.length);
      }
      if (subsRes.ok) {
        const sData = await subsRes.json();
        const invList = sData.investments || [];
        const active = invList.filter((i: any) => i.status === "RUNNING").length;
        setSubscriptionsCount(active > 0 ? active : invList.length);
      }
    } catch {
      if (!silent) flash("error", "Could not load data. Check your connection and refresh.");
    } finally {
      setLoading(false);
    }
  }, [flash]);

  // Load shared admin data once, then refresh it when the tab becomes active again.
  // Section changes do not require another request and previously caused overlapping
  // initial loads while the page was hydrating.
  useEffect(() => {
    loadAll(false);

    const handleFocus = () => {
      if (document.visibilityState === "visible") {
        loadAll(true);
      }
    };
    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleFocus);
    return () => {
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleFocus);
    };
  }, [loadAll]);

  // Close the mobile menu and persist the section in the URL. Keeping the URL as
  // the single source of truth avoids a server/client hydration mismatch.
  const go = (s: Section) => {
    setSection(s);
    setNavOpen(false);
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    try {
      const u = new URL(window.location.href);
      u.searchParams.set("section", s);
      window.history.replaceState(null, "", u.toString());
    } catch {}
  };

  const pendingDeposits = transactions.filter((t) => t.type === "DEPOSIT" && t.status === "PENDING");
  const pendingWithdrawals = transactions.filter((t) => t.type === "WITHDRAWAL" && t.status === "PENDING");

  const runAction = async () => {
    if (!confirmTx) return;
    setActionBusy(true);
    setActionError("");
    try {
      const res = await fetch(`/api/admin/transactions/${confirmTx.tx.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: confirmTx.action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Action failed");
      flash("ok", `${typeLabel(confirmTx.tx.type)} ${confirmTx.action === "approve" ? "approved" : "rejected"}.`);
      setConfirmTx(null);
      await loadAll();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Action failed");
    } finally {
      setActionBusy(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/login";
  };

  const nav: { id: Section; label: string; icon: React.ReactNode; count?: number }[] = [
    { id: "overview", label: "Overview", icon: <LayoutDashboard size={18} /> },
    { id: "deposits", label: "Deposits", icon: <ArrowDownToLine size={18} />, count: pendingDeposits.length },
    { id: "withdrawals", label: "Withdrawals", icon: <ArrowUpFromLine size={18} />, count: pendingWithdrawals.length },
    { id: "users", label: "Users", icon: <Users size={18} />, count: users.filter((u) => u.role !== "ADMIN").length || users.length },
    { id: "experts", label: "Experts", icon: <UserCheck size={18} /> },
    { id: "trades", label: "Trades", icon: <TrendingUp size={18} /> },
    { id: "signals", label: "Signals", icon: <Radio size={18} /> },
    { id: "staking", label: "Staking", icon: <Layers size={18} /> },
    { id: "mining", label: "Mining", icon: <Cpu size={18} /> },
    { id: "referrals", label: "Referrals", icon: <UserPlus size={18} /> },
    { id: "card-requests", label: "Card requests", icon: <CreditCard size={18} />, count: cardsCount },
    { id: "cards", label: "Cards", icon: <Layers size={18} /> },
    { id: "subscriptions", label: "Subscription", icon: <Sparkles size={18} />, count: subscriptionsCount },
    { id: "addresses", label: "Deposit addresses", icon: <Wallet size={18} /> },
    { id: "verifications", label: "Verification", icon: <ScanFace size={18} />, count: pendingVerifications },
    { id: "support", label: "Live support", icon: <MessageSquare size={18} /> },
    { id: "audit-logs", label: "Audit logs", icon: <ClipboardList size={18} /> },
  ];

  const titles: Record<Section, [string, string]> = {
    overview: ["Overview", "Platform activity overview"],
    deposits: ["Deposits", "Review and manage user deposits"],
    withdrawals: ["Withdrawals", "Review and manage user withdrawals"],
    users: ["Users", "Manage accounts and balances"],
    experts: ["Experts", "Copy trading experts and copiers"],
    trades: ["Trades", "User trades and positions"],
    signals: ["Signals", "Signal packages and purchases"],
    staking: ["Staking", "Staking pools and user staking contracts"],
    mining: ["Mining", "Cloud mining pools and active contracts"],
    referrals: ["Referrals", "Referral program codes, balances, and investor rewards"],
    "card-requests": ["Card Requests", "User card requests"],
    cards: ["Cards", "Manage card products and settings"],
    subscriptions: ["Subscriptions", "Investment plans and subscribers"],
    addresses: ["Deposit Addresses", "Manage deposit wallet addresses"],
    verifications: ["Identity Verification", "Review investor identity documents"],
    support: ["Live Support", "View and reply to customer conversations"],
    transactions: ["Transactions", "Platform transaction logs"],
    "audit-logs": ["Audit Logs", "Complete audit trail of all actions performed by this admin account"],
  };

  return (
    <div className={styles.shell}>
      {/* ---------------- Sidebar ---------------- */}
      <aside className={`${styles.sidebar} ${navOpen ? styles.sidebarOpen : ""}`} aria-label="Admin navigation">
        <div className={styles.brand}>
          <ShieldCheck size={22} />
          <div>
            <div className={styles.brandTitle}>Admin</div>
            <div className={styles.brandSub}>Control panel</div>
          </div>
          <button type="button" className={styles.navClose} onClick={() => setNavOpen(false)} aria-label="Close menu">
            <X size={20} />
          </button>
        </div>

        <nav className={styles.nav}>
          {nav.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`${styles.navItem} ${section === item.id ? styles.navItemActive : ""}`}
              onClick={() => {
                setManageDrawerOpen(false);
                go(item.id);
              }}
              aria-current={section === item.id ? "page" : undefined}
            >
              {item.icon}
              <span>{item.label}</span>
              {!!item.count && <span className={styles.navCount}>{item.count}</span>}
            </button>
          ))}
        </nav>

        <div className={styles.sidebarFooter}>
          <Link href="/dashboard" className={styles.backToPanelBtn}>
            <ArrowLeft size={16} />
            <span>Back to Panel</span>
          </Link>
          <div className={styles.adminWho} title={adminEmail}>
            <div className={styles.adminAvatar}>{(adminEmail[0] || "A").toUpperCase()}</div>
            <span>{adminEmail || "Administrator"}</span>
          </div>
          <button type="button" className={styles.logoutBtn} onClick={handleLogout}>
            <LogOut size={16} />
            Log out
          </button>
        </div>
      </aside>
      {navOpen && <div className={styles.scrim} onClick={() => setNavOpen(false)} />}

      {/* ---------------- Main ---------------- */}
      <main className={styles.main}>
        <header className={styles.topbar}>
          <button type="button" className={styles.menuBtn} onClick={() => setNavOpen(true)} aria-label="Open menu">
            <Menu size={20} />
          </button>
          <div className={styles.pageTitles}>
            <h1>{titles[section]?.[0] || "Admin"}</h1>
            <p>{titles[section]?.[1] || "Control panel"}</p>
          </div>
          <Link href="/dashboard" className={styles.topbarBackBtn} title="Return to Client Dashboard">
            <ArrowLeft size={15} />
            <span className={styles.hideSm}>Back to Panel</span>
          </Link>
          <button type="button" className={styles.btnGhost} onClick={() => loadAll(false)} disabled={loading}>
            <RefreshCw size={15} className={loading ? styles.spin : ""} />
            <span className={styles.hideSm}>Refresh</span>
          </button>
        </header>

        <div key={section} className={styles.sectionWrap}>
          {section === "overview" && (
            <Overview
              loading={loading}
              transactions={transactions}
              users={users}
              pendingDeposits={pendingDeposits}
              pendingWithdrawals={pendingWithdrawals}
              onReview={(tx, action) => setConfirmTx({ tx, action })}
              onGo={go}
              onPreview={setPreviewProofUrl}
            />
          )}

          {section === "deposits" && (
            <TxSection
              loading={loading}
              pending={pendingDeposits}
              history={transactions.filter((t) => t.type === "DEPOSIT" && t.status !== "PENDING")}
              kind="deposit"
              onReview={(tx, action) => setConfirmTx({ tx, action })}
              onPreview={setPreviewProofUrl}
            />
          )}

          {section === "withdrawals" && (
            <TxSection
              loading={loading}
              pending={pendingWithdrawals}
              history={transactions.filter((t) => t.type === "WITHDRAWAL" && t.status !== "PENDING")}
              kind="withdrawal"
              onReview={(tx, action) => setConfirmTx({ tx, action })}
              onPreview={setPreviewProofUrl}
            />
          )}

          {section === "transactions" && (
            <AllTransactions
              loading={loading}
              transactions={transactions}
              onPreview={setPreviewProofUrl}
            />
          )}

          {section === "users" && (
            <UsersSection
              loading={loading}
              users={users}
              onChanged={() => loadAll(false)}
              flash={flash}
            />
          )}

          {section === "experts" && <ExpertsSection flash={flash} />}

          {section === "trades" && <TradesSection users={users} flash={flash} />}

          {section === "signals" && <SignalsSection flash={flash} />}

          {section === "staking" && <StakingSection />}

          {section === "mining" && <MiningSection />}

          {section === "referrals" && <ReferralsSection />}

          {section === "card-requests" && <CardRequestsSection flash={flash} onUpdate={loadAll} />}

          {section === "cards" && <CardsSection flash={flash} />}

          {section === "subscriptions" && <SubscriptionsSection flash={flash} onUpdate={loadAll} />}

          {section === "addresses" && <DepositAddressSection flash={flash} />}

          {section === "verifications" && <VerificationSection flash={flash} onCountChange={setPendingVerifications} />}

          {section === "support" && <SupportSection flash={flash} />}

          {section === "audit-logs" && <AuditLogsSection flash={flash} />}
        </div>
      </main>

      {/* ---------------- Approve / reject confirmation ---------------- */}
      {confirmTx && (
        <div className={styles.modalBackdrop} onClick={() => !actionBusy && setConfirmTx(null)}>
          <div className={styles.modal} role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHead}>
              <h2>
                {confirmTx.action === "approve" ? "Approve" : "Reject"} {typeLabel(confirmTx.tx.type).toLowerCase()}?
              </h2>
              <button type="button" className={styles.iconBtn} onClick={() => setConfirmTx(null)} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <dl className={styles.detailList}>
              <dt>User</dt>
              <dd>{confirmTx.tx.userEmail}</dd>
              <dt>Amount</dt>
              <dd className={styles.mono}>
                {coins(confirmTx.tx) ? `${coins(confirmTx.tx)} (${usd(confirmTx.tx.amount)})` : usd(confirmTx.tx.amount)}
              </dd>
              <dt>Asset</dt>
              <dd>{confirmTx.tx.currency}</dd>
              {confirmTx.tx.cryptoAddress && (
                <>
                  <dt>{confirmTx.tx.type === "WITHDRAWAL" ? "Send to" : "Paid to"}</dt>
                  <dd className={`${styles.mono} ${styles.breakAll}`}>{confirmTx.tx.cryptoAddress}</dd>
                </>
              )}
              {confirmTx.tx.txHash && !confirmTx.tx.txHash.startsWith("PROOF_") && (
                <>
                  <dt>Tx hash</dt>
                  <dd className={`${styles.mono} ${styles.breakAll}`}>{confirmTx.tx.txHash}</dd>
                </>
              )}
            </dl>
            <p className={styles.modalNote}>
              {confirmTx.tx.type === "DEPOSIT" && confirmTx.action === "approve" &&
                "Only approve after you've confirmed the payment arrived. The amount will be added to the user's balance."}
              {confirmTx.tx.type === "DEPOSIT" && confirmTx.action === "reject" &&
                "The deposit will be marked rejected. No balance changes."}
              {confirmTx.tx.type === "WITHDRAWAL" && confirmTx.action === "approve" &&
                "Approve once you have sent the crypto to the address above. The held funds are marked as withdrawn."}
              {confirmTx.tx.type === "WITHDRAWAL" && confirmTx.action === "reject" &&
                "The held amount will be returned to the user's balance."}
              {" "}The user gets an email either way.
            </p>
            {confirmTx.tx.receiptUrl && (
              <button type="button" className={styles.linkBtn} onClick={() => setPreviewProofUrl(confirmTx.tx.receiptUrl)}>
                <Eye size={15} /> View payment proof
              </button>
            )}
            {actionError && (
              <div className={styles.errorText}>
                <AlertCircle size={15} /> {actionError}
              </div>
            )}
            <div className={styles.modalActions}>
              <button type="button" className={styles.btnGhost} onClick={() => setConfirmTx(null)} disabled={actionBusy}>
                Cancel
              </button>
              <button
                type="button"
                className={confirmTx.action === "approve" ? styles.btnSuccess : styles.btnDanger}
                onClick={runAction}
                disabled={actionBusy}
              >
                {actionBusy ? <Loader2 size={15} className={styles.spin} /> : confirmTx.action === "approve" ? <Check size={15} /> : <X size={15} />}
                {confirmTx.action === "approve" ? "Approve" : "Reject"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- Proof preview ---------------- */}
      {previewProofUrl && (
        <div className={styles.modalBackdrop} onClick={() => setPreviewProofUrl(null)}>
          <div className={`${styles.modal} ${styles.modalWide}`} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHead}>
              <h2>Payment proof</h2>
              <div style={{ display: "flex", gap: 8 }}>
                <a className={styles.iconBtn} href={previewProofUrl} target="_blank" rel="noreferrer" aria-label="Open in new tab">
                  <ExternalLink size={17} />
                </a>
                <button type="button" className={styles.iconBtn} onClick={() => setPreviewProofUrl(null)} aria-label="Close">
                  <X size={18} />
                </button>
              </div>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={previewProofUrl} alt="Payment proof screenshot" className={styles.proofImg} />
          </div>
        </div>
      )}

      {toast && (
        <div className={`${styles.toast} ${toast.kind === "ok" ? styles.toastOk : styles.toastErr}`} role="status">
          {toast.kind === "ok" ? <CheckCircle2 size={17} /> : <AlertCircle size={17} />}
          {toast.text}
        </div>
      )}

      {manageDrawerOpen && (
        <AdminSettingsDrawer
          onClose={() => setManageDrawerOpen(false)}
          onLogout={handleLogout}
        />
      )}
    </div>
  );
}

function AdminLoadingFallback() {
  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar}>
        <div className={styles.brand}>
          <ShieldCheck size={22} />
          <div>
            <div className={styles.brandTitle}>Admin</div>
            <div className={styles.brandSub}>Control panel</div>
          </div>
        </div>
      </aside>
      <main className={styles.main}>
        <header className={styles.topbar}>
          <div className={styles.pageTitles}>
            <div className={styles.skeletonCell} style={{ width: 140, height: 24, marginBottom: 6 }} />
            <div className={styles.skeletonCell} style={{ width: 220, height: 14 }} />
          </div>
        </header>
        <div className={styles.sectionWrap}>
          <div className={styles.stats}>
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className={styles.statCard}>
                <span className={styles.skeletonStatVal} />
                <span className={styles.skeletonStatSub} />
              </div>
            ))}
          </div>
          <section className={styles.card}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 16 }}>
              <div className={styles.skeletonCell} style={{ width: 160, height: 20 }} />
            </div>
            <div className={styles.tableWrap} style={{ minHeight: 200 }}>
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className={styles.skeletonCell} style={{ width: "100%", height: 38, marginBottom: 8 }} />
              ))}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

export default function AdminPage() {
  return (
    <Suspense fallback={<AdminLoadingFallback />}>
      <AdminContent />
    </Suspense>
  );
}

/* ------------------------------------------------------------------ */
/* Overview                                                            */
/* ------------------------------------------------------------------ */

function Overview({
  transactions,
  users,
  pendingDeposits,
  pendingWithdrawals,
  onReview,
  onGo,
  onPreview,
  loading = false,
}: {
  transactions: AdminTx[];
  users: AdminUser[];
  pendingDeposits: AdminTx[];
  pendingWithdrawals: AdminTx[];
  onReview: (tx: AdminTx, action: "approve" | "reject") => void;
  onGo: (s: Section) => void;
  onPreview: (url: string) => void;
  loading?: boolean;
}) {
  const sum = (list: AdminTx[]) => list.reduce((a, t) => a + Number(t.amount), 0);
  const investors = users.filter((u) => u.role !== "ADMIN");
  const totalBalances = investors.reduce((a, u) => a + Number(u.portfolioBalance ?? u.mainBalance), 0);
  const waiting = [...pendingDeposits, ...pendingWithdrawals].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );

  return (
    <>
      <div className={styles.stats}>
        <button type="button" className={styles.statCard} onClick={() => onGo("deposits")}>
          <span className={`${styles.statIcon} ${styles.iconGreen}`}><ArrowDownToLine size={18} /></span>
          <span className={styles.statLabel}>Deposits to review</span>
          <span className={styles.statValue}>
            {loading ? <span className={styles.skeletonStatVal} /> : pendingDeposits.length}
          </span>
          <span className={styles.statSub}>
            {loading ? <span className={styles.skeletonStatSub} /> : `${usd(sum(pendingDeposits))} waiting`}
          </span>
        </button>
        <button type="button" className={styles.statCard} onClick={() => onGo("withdrawals")}>
          <span className={`${styles.statIcon} ${styles.iconAmber}`}><ArrowUpFromLine size={18} /></span>
          <span className={styles.statLabel}>Withdrawals to review</span>
          <span className={styles.statValue}>
            {loading ? <span className={styles.skeletonStatVal} /> : pendingWithdrawals.length}
          </span>
          <span className={styles.statSub}>
            {loading ? <span className={styles.skeletonStatSub} /> : `${usd(sum(pendingWithdrawals))} on hold`}
          </span>
        </button>
        <button type="button" className={styles.statCard} onClick={() => onGo("users")}>
          <span className={`${styles.statIcon} ${styles.iconBlue}`}><Users size={18} /></span>
          <span className={styles.statLabel}>Investors</span>
          <span className={styles.statValue}>
            {loading ? <span className={styles.skeletonStatVal} /> : investors.length}
          </span>
          <span className={styles.statSub}>
            {loading ? (
              <span className={styles.skeletonStatSub} />
            ) : (
              (() => {
                const susp = investors.filter((u) => u.status === "SUSPENDED").length;
                const froz = investors.filter((u) => u.status === "FROZEN").length;
                const parts: string[] = [];
                if (susp > 0) parts.push(`${susp} suspended`);
                if (froz > 0) parts.push(`${froz} frozen`);
                return parts.length > 0 ? parts.join(" · ") : `${investors.length} active`;
              })()
            )}
          </span>
        </button>
        <button type="button" className={styles.statCard} onClick={() => onGo("users")}>
          <span className={`${styles.statIcon} ${styles.iconPurple}`}><DollarSign size={18} /></span>
          <span className={styles.statLabel}>Investor balances</span>
          <span className={styles.statValue}>
            {loading ? <span className={styles.skeletonStatVal} /> : usd(totalBalances)}
          </span>
          <span className={styles.statSub}>
            {loading ? <span className={styles.skeletonStatSub} /> : "across all accounts"}
          </span>
        </button>
      </div>

      <section className={styles.card}>
        <div className={styles.cardHead}>
          <h2><Clock size={17} /> Waiting for review</h2>
          <span className={styles.muted}>Oldest first</span>
        </div>
        {loading ? (
          <TxTable rows={[]} showType loading />
        ) : waiting.length === 0 ? (
          <Empty icon={<CheckCircle2 size={28} />} text="All caught up. Nothing is waiting for review." />
        ) : (
          <TxTable rows={waiting.slice(0, 8)} showType onReview={onReview} onPreview={onPreview} />
        )}
        {!loading && waiting.length > 8 && (
          <p className={styles.muted} style={{ marginTop: 12 }}>
            Showing 8 of {waiting.length}. Open Deposits or Withdrawals to see the rest.
          </p>
        )}
      </section>

      <section className={styles.card}>
        <div className={styles.cardHead}>
          <h2><ListOrdered size={17} /> Recent activity</h2>
          <button type="button" className={styles.linkBtn} onClick={() => onGo("transactions")}>
            View all
          </button>
        </div>
        {loading ? (
          <TxTable rows={[]} showType loading />
        ) : transactions.length === 0 ? (
          <Empty icon={<ListOrdered size={28} />} text="No transactions yet." />
        ) : (
          <TxTable rows={transactions.slice(0, 6)} showType onPreview={onPreview} />
        )}
      </section>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Deposits / withdrawals                                              */
/* ------------------------------------------------------------------ */

function TxSection({
  pending,
  history,
  kind,
  onReview,
  onPreview,
  loading = false,
}: {
  pending: AdminTx[];
  history: AdminTx[];
  kind: "deposit" | "withdrawal";
  onReview: (tx: AdminTx, action: "approve" | "reject") => void;
  onPreview: (url: string) => void;
  loading?: boolean;
}) {
  return (
    <>
      <section className={styles.card}>
        <div className={styles.cardHead}>
          <h2>
            <Clock size={17} /> Waiting for review{" "}
            {loading ? (
              <span className={styles.skeletonBox} style={{ width: 24, height: 18, borderRadius: 10 }} />
            ) : (
              <span className={styles.countChip}>{pending.length}</span>
            )}
          </h2>
        </div>
        {loading ? (
          <TxTable rows={[]} showType loading onPreview={onPreview} />
        ) : pending.length === 0 ? (
          <Empty icon={<CheckCircle2 size={28} />} text={`No ${kind}s waiting for review.`} />
        ) : (
          <TxTable rows={pending} onReview={onReview} onPreview={onPreview} />
        )}
      </section>

      <section className={styles.card}>
        <div className={styles.cardHead}>
          <h2><ListOrdered size={17} /> History</h2>
        </div>
        {loading ? (
          <TxTable rows={[]} showType loading onPreview={onPreview} />
        ) : history.length === 0 ? (
          <Empty icon={<ListOrdered size={28} />} text={`No processed ${kind}s yet.`} />
        ) : (
          <TxTable rows={history} onPreview={onPreview} />
        )}
      </section>
    </>
  );
}

function AllTransactions({
  transactions,
  onPreview,
  loading = false,
}: {
  transactions: AdminTx[];
  onPreview: (url: string) => void;
  loading?: boolean;
}) {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [type, setType] = useState("all");

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return transactions.filter(
      (t) =>
        (status === "all" || t.status === status) &&
        (type === "all" || (type === "TRADE" ? t.type.startsWith("TRADE") : t.type === type)) &&
        (!s ||
          (t.userEmail || "").toLowerCase().includes(s) ||
          t.id.toLowerCase().includes(s) ||
          (t.txHash || "").toLowerCase().includes(s)),
    );
  }, [transactions, q, status, type]);

  return (
    <section className={styles.card}>
      <div className={styles.filters}>
        <label className={styles.searchBox}>
          <Search size={16} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search email, reference or hash" />
        </label>
        <select className={styles.select} value={type} onChange={(e) => setType(e.target.value)} aria-label="Type">
          <option value="all">All types</option>
          <option value="DEPOSIT">Deposits</option>
          <option value="WITHDRAWAL">Withdrawals</option>
          <option value="INVESTMENT_SUBSCRIBE">Subscriptions</option>
          <option value="TRADE">Trades</option>
        </select>
        <select className={styles.select} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
          <option value="all">All statuses</option>
          <option value="PENDING">Pending</option>
          <option value="APPROVED">Approved</option>
          <option value="REJECTED">Rejected</option>
        </select>
      </div>
      {loading ? (
        <TxTable rows={[]} showType loading onPreview={onPreview} />
      ) : rows.length === 0 ? (
        <Empty icon={<Search size={28} />} text="No transactions match these filters." />
      ) : (
        <TxTable rows={rows} showType onPreview={onPreview} />
      )}
    </section>
  );
}

function TxTable({
  rows,
  showType,
  onReview,
  onPreview,
  loading = false,
}: {
  rows: AdminTx[];
  showType?: boolean;
  onReview?: (tx: AdminTx, action: "approve" | "reject") => void;
  onPreview?: (url: string) => void;
  loading?: boolean;
}) {
  return (
    <>
      <div className={styles.tableWrap} style={{ minHeight: "180px" }}>
      <table className={styles.table} style={{ minWidth: showType ? "1060px" : "950px" }}>
        <thead>
          <tr>
            <th style={{ minWidth: "110px", width: "110px" }}>Reference</th>
            <th style={{ minWidth: "190px" }}>User</th>
            {showType && <th style={{ minWidth: "110px", width: "110px" }}>Type</th>}
            <th className={styles.right} style={{ minWidth: "125px", width: "125px" }}>Amount</th>
            <th style={{ minWidth: "130px", width: "130px" }}>Asset</th>
            <th style={{ minWidth: "105px", width: "105px" }}>Proof</th>
            <th style={{ minWidth: "125px", width: "125px" }}>Date</th>
            <th style={{ minWidth: "190px", width: "190px", textAlign: "right" }}>{onReview ? "Action" : "Status"}</th>
          </tr>
        </thead>
        <tbody>
          {loading ? (
            Array.from({ length: 4 }).map((_, i) => (
              <tr key={i}>
                <td style={{ minWidth: "110px" }}><div className={styles.skeletonCell} style={{ width: 70 }} /></td>
                <td style={{ minWidth: "190px" }}>
                  <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                    <div className={styles.skeletonCell} style={{ width: 130 }} />
                    <div className={styles.skeletonCell} style={{ width: 90 }} />
                  </div>
                </td>
                {showType && <td style={{ minWidth: "110px" }}><div className={styles.skeletonCell} style={{ width: 75 }} /></td>}
                <td className={styles.right} style={{ minWidth: "125px" }}><div className={styles.skeletonCell} style={{ width: 65, marginLeft: "auto" }} /></td>
                <td style={{ minWidth: "130px" }}><div className={styles.skeletonCell} style={{ width: 65 }} /></td>
                <td style={{ minWidth: "105px" }}><div className={styles.skeletonCell} style={{ width: 45 }} /></td>
                <td style={{ minWidth: "125px" }}><div className={styles.skeletonCell} style={{ width: 85 }} /></td>
                <td style={{ minWidth: "190px", textAlign: "right" }}><div className={styles.skeletonCell} style={{ width: 80, marginLeft: "auto" }} /></td>
              </tr>
            ))
          ) : (
            rows.map((t) => (
            <tr key={t.id}>
              <td className={styles.mono}>{shortId(t.id)}</td>
              <td>
                <div className={styles.userCell}>
                  <span>{t.userFullName || "—"}</span>
                  <small>{t.userEmail}</small>
                </div>
              </td>
              {showType && <td>{typeLabel(t.type)}</td>}
              <td className={`${styles.right} ${styles.mono} ${styles.strong}`}>{usd(t.amount)}</td>
              <td className={styles.muted}>
                {coins(t) ? (
                  <div className={styles.userCell}>
                    <span className={styles.mono}>{coins(t)}</span>
                    <small>{t.currency}</small>
                  </div>
                ) : (
                  t.currency
                )}
              </td>
              <td style={{ minWidth: "105px", width: "105px" }}>
                {t.receiptUrl ? (
                  <button type="button" className={styles.linkBtn} onClick={() => onPreview?.(t.receiptUrl!)}>
                    <Eye size={14} /> View
                  </button>
                ) : t.txHash && !t.txHash.startsWith("PROOF_") && t.type === "DEPOSIT" ? (
                  <span className={`${styles.mono} ${styles.muted}`} title={t.txHash}>
                    {t.txHash.slice(0, 10)}…
                  </span>
                ) : (
                  <span className={styles.muted}>—</span>
                )}
              </td>
              <td className={styles.muted} style={{ minWidth: "125px", width: "125px", whiteSpace: "nowrap" }}>{when(t.createdAt)}</td>
              <td style={{ minWidth: "190px", width: "190px", textAlign: "right" }}>
                {onReview && t.status === "PENDING" ? (
                  <div className={styles.rowActions} style={{ justifyContent: "flex-end" }}>
                    <button type="button" className={styles.btnSuccessSm} onClick={() => onReview(t, "approve")}>
                      <Check size={14} /> Approve
                    </button>
                    <button type="button" className={styles.btnDangerSm} onClick={() => onReview(t, "reject")}>
                      <X size={14} /> Reject
                    </button>
                  </div>
                ) : (
                  <div style={{ display: "flex", justifyContent: "flex-end" }}>
                    <StatusPill status={t.status} />
                  </div>
                )}
              </td>
            </tr>
          )))}
        </tbody>
      </table>
      </div>

      {/* Phone layout: one card per transaction */}
      <ul className={styles.cardList}>
        {loading ? (
          Array.from({ length: 3 }).map((_, i) => (
            <li key={i} className={styles.itemCard}>
              <div className={styles.itemTop}>
                <div className={styles.skeletonCell} style={{ width: 140 }} />
                <div className={styles.skeletonCell} style={{ width: 60 }} />
              </div>
              <div className={styles.skeletonCell} style={{ width: "80%" }} />
            </li>
          ))
        ) : (
          rows.map((t) => (
          <li key={t.id} className={styles.itemCard}>
            <div className={styles.itemTop}>
              <div className={styles.userCell}>
                <span>{t.userFullName || t.userEmail}</span>
                <small>{t.userEmail}</small>
              </div>
              <span className={`${styles.mono} ${styles.strong}`}>{usd(t.amount)}</span>
            </div>
            <div className={styles.itemMeta}>
              <span>{typeLabel(t.type)}</span>
              <span>{coins(t) ?? t.currency}</span>
              <span>{when(t.createdAt)}</span>
              <span className={styles.mono}>#{shortId(t.id)}</span>
            </div>
            <div className={styles.itemBottom}>
              {t.receiptUrl ? (
                <button type="button" className={styles.linkBtn} onClick={() => onPreview?.(t.receiptUrl!)}>
                  <Eye size={14} /> View proof
                </button>
              ) : (
                <span />
              )}
              {onReview && t.status === "PENDING" ? (
                <div className={styles.rowActions}>
                  <button type="button" className={styles.btnSuccessSm} onClick={() => onReview(t, "approve")}>
                    <Check size={14} /> Approve
                  </button>
                  <button type="button" className={styles.btnDangerSm} onClick={() => onReview(t, "reject")}>
                    <X size={14} /> Reject
                  </button>
                </div>
              ) : (
                <StatusPill status={t.status} />
              )}
            </div>
          </li>
        )))}
      </ul>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Users                                                               */
/* ------------------------------------------------------------------ */

function UsersSection({
  loading,
  users,
  onChanged,
  flash,
}: {
  loading?: boolean;
  users: AdminUser[];
  onChanged: () => Promise<void>;
  flash: (k: "ok" | "error", t: string) => void;
}) {
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<AdminUser | null>(null);
  const [amount, setAmount] = useState("");
  const [action, setAction] = useState<"credit" | "debit">("credit");
  const [assetSymbol, setAssetSymbol] = useState("USD");
  const [assetPickerOpen, setAssetPickerOpen] = useState(false);
  const [assetSearch, setAssetSearch] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [statusBusy, setStatusBusy] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState("all");
  const [confirmState, setConfirmState] = useState<CustomConfirmState | null>(null);

  // Notify user modal state
  const [notifyUser, setNotifyUser] = useState<AdminUser | null>(null);
  const [notifyTitle, setNotifyTitle] = useState("");
  const [notifyBody, setNotifyBody] = useState("");
  const [notifyKind, setNotifyKind] = useState("custom");
  const [notifyBusy, setNotifyBusy] = useState(false);
  const [notifyError, setNotifyError] = useState("");

  const rows = users.filter((u) => {
    if (statusFilter !== "all" && u.status !== statusFilter) return false;
    const s = q.trim().toLowerCase();
    return (
      !s ||
      u.email.toLowerCase().includes(s) ||
      (u.fullName || "").toLowerCase().includes(s) ||
      u.username.toLowerCase().includes(s)
    );
  });
  const selectedAssetOption = ADMIN_ASSET_OPTIONS.find((asset) => asset.symbol === assetSymbol) || ADMIN_ASSET_OPTIONS[0];
  const filteredAssetOptions = ADMIN_ASSET_OPTIONS.filter((asset) => {
    const query = assetSearch.trim().toLowerCase();
    return !query
      || asset.symbol.toLowerCase().includes(query)
      || asset.name.toLowerCase().includes(query)
      || asset.type.toLowerCase().includes(query);
  }).slice(0, 60);

  const openAdjust = (u: AdminUser) => {
    setSelected(u);
    setAmount("");
    setNote("");
    setAction("credit");
    setAssetSymbol("USD");
    setAssetPickerOpen(false);
    setAssetSearch("");
    setError("");
  };

  const submitAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    const n = parseFloat(amount);
    if (!n || n <= 0) return setError("Enter an amount greater than 0.");
    if (note.trim().length < 3) return setError("Add a short reason. It is saved in the audit log.");
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/users/${selected.id}/balance`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: n, action, assetSymbol, note: note.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Adjustment failed");
      flash("ok", data.message);
      setSelected(null);
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Adjustment failed");
    } finally {
      setBusy(false);
    }
  };

  const changeStatus = (u: AdminUser, next: "ACTIVE" | "FROZEN" | "SUSPENDED") => {
    const isFreeze = next === "FROZEN";
    const isSuspend = next === "SUSPENDED";
    const actionLabel = isFreeze ? "Freeze" : isSuspend ? "Suspend" : (u.status === "FROZEN" ? "Unfreeze" : "Reactivate");
    const message = isFreeze
      ? `Freezing ${u.email} will disable their trading, conversions, and withdrawals. The user will still be able to log in and make deposits.`
      : isSuspend
        ? `Are you sure you want to suspend ${u.email}? The user will be immediately logged out and blocked from logging in.`
        : `Are you sure you want to restore full active access for ${u.email}?`;

    setConfirmState({
      title: `${actionLabel} ${u.email}?`,
      message,
      confirmText: actionLabel,
      danger: isSuspend,
      onConfirm: async () => {
        setStatusBusy(u.id);
        try {
          const res = await fetch(`/api/admin/users/${u.id}/status`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status: next }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || "Update failed");
          flash("ok", `${u.email} is now ${next.toLowerCase()}.`);
          await onChanged();
        } catch (err) {
          flash("error", err instanceof Error ? err.message : "Update failed");
        } finally {
          setStatusBusy(null);
          setConfirmState(null);
        }
      },
    });
  };

  const openNotify = (u: AdminUser) => {
    setNotifyUser(u);
    setNotifyTitle("");
    setNotifyBody("");
    setNotifyKind("custom");
    setNotifyError("");
  };

  const submitNotify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notifyUser) return;
    if (!notifyTitle.trim()) return setNotifyError("Enter a notification title.");
    if (!notifyBody.trim()) return setNotifyError("Enter notification content.");
    setNotifyBusy(true);
    setNotifyError("");
    try {
      const res = await fetch(`/api/admin/users/${notifyUser.id}/notify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: notifyTitle.trim(),
          body: notifyBody.trim(),
          kind: notifyKind,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to send notification");
      flash("ok", `Notification delivered to ${notifyUser.email}.`);
      setNotifyUser(null);
    } catch (err) {
      setNotifyError(err instanceof Error ? err.message : "Failed to send notification");
    } finally {
      setNotifyBusy(false);
    }
  };

  // Withdrawal code modal state
  const [codeUser, setCodeUser] = useState<AdminUser | null>(null);
  const [customWithdrawalCode, setCustomWithdrawalCode] = useState("");
  const [codeBusy, setCodeBusy] = useState(false);
  const [codeModalError, setCodeModalError] = useState("");

  const openWithdrawalCodeModal = (u: AdminUser) => {
    setCodeUser(u);
    setCustomWithdrawalCode(u.withdrawalCode || "");
    setCodeModalError("");
  };

  const submitWithdrawalCode = async (codeToSave: string | null) => {
    if (!codeUser) return;
    setCodeBusy(true);
    setCodeModalError("");
    try {
      const res = await fetch(`/api/admin/users/${codeUser.id}/withdrawal-code`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ withdrawalCode: codeToSave }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update withdrawal code");
      flash("ok", data.message || "Withdrawal code updated");
      setCodeUser(null);
      await onChanged();
    } catch (err) {
      setCodeModalError(err instanceof Error ? err.message : "Failed to update withdrawal code");
    } finally {
      setCodeBusy(false);
    }
  };

  const [verifyingId, setVerifyingId] = useState<string | null>(null);

  const toggleVerifyUser = async (u: AdminUser) => {
    const next = !u.isVerified;
    setVerifyingId(u.id);
    try {
      const res = await fetch(`/api/admin/users/${u.id}/verify`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ verified: next }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update verification status");
      flash("ok", next ? `User ${u.fullName || u.email} is now verified.` : `Verification revoked for ${u.fullName || u.email}.`);
      await onChanged();
    } catch (err: any) {
      flash("error", err?.message || "Failed to update verification");
    } finally {
      setVerifyingId(null);
    }
  };

  return (
    <>
      <section className={styles.card}>
        <div className={styles.filters}>
          <label className={styles.searchBox}>
            <Search size={16} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email or username" />
          </label>
          <select
            className={styles.select}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by Status"
          >
            <option value="all">All statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="FROZEN">Frozen</option>
            <option value="SUSPENDED">Suspended</option>
          </select>
          <span className={styles.muted}>{rows.length} of {users.length}</span>
        </div>
        {loading ? (
          <div className={styles.tableWrap} style={{ minHeight: "220px" }}>
            <table className={styles.table} style={{ minWidth: "960px" }}>
              <thead>
                <tr>
                  <th style={{ minWidth: "190px" }}>User</th>
                  <th style={{ minWidth: "85px" }}>Role</th>
                  <th style={{ minWidth: "90px" }}>Status</th>
                  <th className={styles.right} style={{ minWidth: "125px" }}>Total balance</th>
                  <th className={styles.right} style={{ minWidth: "115px" }}>Deposited</th>
                  <th className={styles.right} style={{ minWidth: "115px" }}>Withdrawn</th>
                  <th style={{ minWidth: "115px" }}>Joined</th>
                  <th style={{ minWidth: "200px", textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    <td>
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <div className={styles.skeletonCell} style={{ width: 34, height: 34, borderRadius: "50%" }} />
                        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                          <div className={styles.skeletonCell} style={{ width: 120 }} />
                          <div className={styles.skeletonCell} style={{ width: 80 }} />
                        </div>
                      </div>
                    </td>
                    <td><div className={styles.skeletonCell} style={{ width: 55 }} /></td>
                    <td><div className={styles.skeletonCell} style={{ width: 60 }} /></td>
                    <td className={styles.right}><div className={styles.skeletonCell} style={{ width: 75, marginLeft: "auto" }} /></td>
                    <td className={styles.right}><div className={styles.skeletonCell} style={{ width: 70, marginLeft: "auto" }} /></td>
                    <td className={styles.right}><div className={styles.skeletonCell} style={{ width: 70, marginLeft: "auto" }} /></td>
                    <td><div className={styles.skeletonCell} style={{ width: 80 }} /></td>
                    <td style={{ textAlign: "right" }}><div className={styles.skeletonCell} style={{ width: 100, marginLeft: "auto" }} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : rows.length === 0 ? (
          <Empty icon={<Users size={28} />} text="No users match your search." />
        ) : (
          <div className={styles.tableWrap} style={{ minHeight: "220px" }}>
            <table className={styles.table} style={{ minWidth: "960px" }}>
              <thead>
                <tr>
                  <th style={{ minWidth: "190px" }}>User</th>
                  <th style={{ minWidth: "85px" }}>Role</th>
                  <th style={{ minWidth: "90px" }}>Status</th>
                  <th className={styles.right} style={{ minWidth: "125px" }}>Total balance</th>
                  <th className={styles.right} style={{ minWidth: "115px" }}>Deposited</th>
                  <th className={styles.right} style={{ minWidth: "115px" }}>Withdrawn</th>
                  <th style={{ minWidth: "115px" }}>Joined</th>
                  <th style={{ minWidth: "200px", textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <div className={styles.userCell}>
                        <div className={styles.userAvatar}>{(u.email[0] || "U").toUpperCase()}</div>
                        <div style={{ minWidth: 0, overflow: "hidden" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                            <span style={{ fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                              {u.fullName || u.username}
                            </span>
                            {u.isVerified && (
                              <span
                                title="Verified Account"
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  width: 15,
                                  height: 15,
                                  borderRadius: "50%",
                                  backgroundColor: "#10b981",
                                  color: "#ffffff",
                                  flexShrink: 0,
                                }}
                              >
                                <CheckCircle2 size={12} strokeWidth={2.5} />
                              </span>
                            )}
                          </div>
                          <div className={styles.faint} style={{ fontSize: "12px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{u.email}</div>
                        </div>
                      </div>
                    </td>
                    <td>{u.role === "ADMIN" ? <span className={`${styles.pill} ${styles.pillBlue}`}>Admin</span> : "Investor"}</td>
                    <td>
                      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                        <StatusPill status={u.status} />
                        {u.isVerified ? (
                          <span style={{ fontSize: "11px", color: "#10b981", fontWeight: 600, display: "inline-flex", alignItems: "center", gap: 3 }}>
                            <CheckCircle2 size={11} strokeWidth={2.5} /> Verified
                          </span>
                        ) : (
                          <span style={{ fontSize: "11px", color: "#ef4444", fontWeight: 600, display: "inline-flex", alignItems: "center", gap: 3 }}>
                            <XCircle size={11} strokeWidth={2.5} /> Unverified
                          </span>
                        )}
                      </div>
                    </td>
                    <td className={`${styles.right} ${styles.mono} ${styles.strong}`}>
                      <div>{usd(u.portfolioBalance ?? u.mainBalance)}</div>
                      {Number(u.portfolioBalance ?? 0) !== Number(u.mainBalance ?? 0) && (
                        <div style={{ fontSize: "11px", fontWeight: 400, color: "var(--a-muted)" }}>
                          Cash: {usd(u.mainBalance)}
                        </div>
                      )}
                    </td>
                    <td className={`${styles.right} ${styles.mono} ${styles.muted}`}>{usd(u.totalDeposited)}</td>
                    <td className={`${styles.right} ${styles.mono} ${styles.muted}`}>{usd(u.totalWithdrawn)}</td>
                    <td className={styles.muted}>{new Date(u.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</td>
                    <td style={{ textAlign: "right" }}>
                      <div className={styles.rowActions}>
                        <button
                          type="button"
                          className={u.isVerified ? styles.btnSuccessSm : styles.btnGhostSm}
                          onClick={() => toggleVerifyUser(u)}
                          disabled={verifyingId === u.id}
                          title={u.isVerified ? "Revoke account verification" : "Approve account verification"}
                          style={u.isVerified ? { backgroundColor: "rgba(16, 185, 129, 0.15)", color: "#10b981", borderColor: "rgba(16, 185, 129, 0.3)" } : {}}
                        >
                          <CheckCircle2 size={14} /> {verifyingId === u.id ? "Saving..." : u.isVerified ? "Verified" : "Verify"}
                        </button>
                        <button type="button" className={styles.btnGhostSm} onClick={() => openNotify(u)} title="Send notification">
                          <Bell size={14} /> Notify
                        </button>
                        <button type="button" className={styles.btnGhostSm} onClick={() => openWithdrawalCodeModal(u)} title="Set withdrawal code">
                          <Key size={14} /> Code
                        </button>
                        <button type="button" className={styles.btnGhostSm} onClick={() => openAdjust(u)}>
                          <DollarSign size={14} /> Balance
                        </button>
                        {u.role !== "ADMIN" && (
                          <>
                            {u.status === "ACTIVE" && (
                              <>
                                <button
                                  type="button"
                                  className={styles.btnIceSm}
                                  onClick={() => changeStatus(u, "FROZEN")}
                                  disabled={statusBusy === u.id}
                                  title="Freeze account (Deposits allowed, trading and withdrawals restricted)"
                                >
                                  <Snowflake size={14} /> Freeze
                                </button>
                                <button
                                  type="button"
                                  className={styles.btnDangerSm}
                                  onClick={() => changeStatus(u, "SUSPENDED")}
                                  disabled={statusBusy === u.id}
                                  title="Suspend account"
                                >
                                  <UserX size={14} /> Suspend
                                </button>
                              </>
                            )}
                            {u.status === "FROZEN" && (
                              <>
                                <button
                                  type="button"
                                  className={styles.btnSuccessSm}
                                  onClick={() => changeStatus(u, "ACTIVE")}
                                  disabled={statusBusy === u.id}
                                  title="Unfreeze account"
                                >
                                  <UserCheck size={14} /> Unfreeze
                                </button>
                                <button
                                  type="button"
                                  className={styles.btnDangerSm}
                                  onClick={() => changeStatus(u, "SUSPENDED")}
                                  disabled={statusBusy === u.id}
                                  title="Suspend account"
                                >
                                  <UserX size={14} /> Suspend
                                </button>
                              </>
                            )}
                            {u.status === "SUSPENDED" && (
                              <button
                                type="button"
                                className={styles.btnSuccessSm}
                                onClick={() => changeStatus(u, "ACTIVE")}
                                disabled={statusBusy === u.id}
                                title="Reactivate account"
                              >
                                <UserCheck size={14} /> Reactivate
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {rows.length > 0 && (
          <ul className={styles.cardList}>
            {rows.map((u) => (
              <li key={u.id} className={styles.itemCard}>
                <div className={styles.itemTop}>
                  <div className={styles.userCell}>
                    <div className={styles.userAvatar}>{(u.email[0] || "U").toUpperCase()}</div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: "13.5px" }}>{u.fullName || u.username}</div>
                      <div className={styles.faint} style={{ fontSize: "11.5px" }}>{u.email}</div>
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                    {u.role === "ADMIN" && <span className={`${styles.pill} ${styles.pillBlue}`}>Admin</span>}
                    <StatusPill status={u.status} />
                    {u.isVerified ? (
                      <span style={{ fontSize: "11px", color: "#10b981", fontWeight: 600, display: "inline-flex", alignItems: "center", gap: 3 }}>
                        <CheckCircle2 size={11} strokeWidth={2.5} /> Verified
                      </span>
                    ) : (
                      <span style={{ fontSize: "11px", color: "#ef4444", fontWeight: 600, display: "inline-flex", alignItems: "center", gap: 3 }}>
                        <XCircle size={11} strokeWidth={2.5} /> Unverified
                      </span>
                    )}
                  </div>
                </div>
                <div className={styles.itemMetaGrid}>
                  <div className={styles.itemMetaCol}>
                    <span className={styles.itemMetaLabel}>Total Balance</span>
                    <span className={styles.itemMetaValue} style={{ color: "#34d399" }}>{usd(u.portfolioBalance ?? u.mainBalance)}</span>
                    {Number(u.portfolioBalance ?? 0) !== Number(u.mainBalance ?? 0) && (
                      <span style={{ fontSize: "11px", color: "var(--a-muted)" }}>Cash: {usd(u.mainBalance)}</span>
                    )}
                  </div>
                  <div className={styles.itemMetaCol}>
                    <span className={styles.itemMetaLabel}>Total Deposited</span>
                    <span className={styles.itemMetaValue}>{usd(u.totalDeposited)}</span>
                  </div>
                  <div className={styles.itemMetaCol}>
                    <span className={styles.itemMetaLabel}>Total Withdrawn</span>
                    <span className={styles.itemMetaValue}>{usd(u.totalWithdrawn)}</span>
                  </div>
                  <div className={styles.itemMetaCol}>
                    <span className={styles.itemMetaLabel}>Joined Date</span>
                    <span className={styles.itemMetaValue}>{new Date(u.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</span>
                  </div>
                </div>
                <div className={styles.itemBottom} style={{ flexWrap: "wrap", gap: "6px" }}>
                  <button type="button" className={styles.btnGhostSm} onClick={() => openNotify(u)} style={{ height: "32px", fontSize: "12px" }}>
                    <Bell size={13} /> Notify
                  </button>
                  <button type="button" className={styles.btnGhostSm} onClick={() => openWithdrawalCodeModal(u)} style={{ height: "32px", fontSize: "12px" }}>
                    <Key size={13} /> Code
                  </button>
                  <button type="button" className={styles.btnGhostSm} onClick={() => openAdjust(u)} style={{ height: "32px", fontSize: "12px" }}>
                    <DollarSign size={13} /> Balance
                  </button>
                  {u.role !== "ADMIN" && (
                    <div style={{ display: "flex", gap: "6px", marginLeft: "auto", flexWrap: "wrap" }}>
                      {u.status === "ACTIVE" && (
                        <>
                          <button
                            type="button"
                            className={styles.btnIceSm}
                            onClick={() => changeStatus(u, "FROZEN")}
                            disabled={statusBusy === u.id}
                            style={{ height: "32px", fontSize: "12px" }}
                            title="Freeze account (Deposits allowed, trading and withdrawals restricted)"
                          >
                            <Snowflake size={13} /> Freeze
                          </button>
                          <button
                            type="button"
                            className={styles.btnDangerSm}
                            onClick={() => changeStatus(u, "SUSPENDED")}
                            disabled={statusBusy === u.id}
                            style={{ height: "32px", fontSize: "12px" }}
                            title="Suspend account"
                          >
                            <UserX size={13} /> Suspend
                          </button>
                        </>
                      )}
                      {u.status === "FROZEN" && (
                        <>
                          <button
                            type="button"
                            className={styles.btnSuccessSm}
                            onClick={() => changeStatus(u, "ACTIVE")}
                            disabled={statusBusy === u.id}
                            style={{ height: "32px", fontSize: "12px" }}
                            title="Unfreeze account"
                          >
                            <UserCheck size={13} /> Unfreeze
                          </button>
                          <button
                            type="button"
                            className={styles.btnDangerSm}
                            onClick={() => changeStatus(u, "SUSPENDED")}
                            disabled={statusBusy === u.id}
                            style={{ height: "32px", fontSize: "12px" }}
                            title="Suspend account"
                          >
                            <UserX size={13} /> Suspend
                          </button>
                        </>
                      )}
                      {u.status === "SUSPENDED" && (
                        <button
                          type="button"
                          className={styles.btnSuccessSm}
                          onClick={() => changeStatus(u, "ACTIVE")}
                          disabled={statusBusy === u.id}
                          style={{ height: "32px", fontSize: "12px" }}
                          title="Reactivate account"
                        >
                          <UserCheck size={13} /> Reactivate
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {selected && createPortal(
        <div className={`${styles.modalBackdrop} project-edit-modal-overlay ${styles.userOverlay}`} onClick={() => !busy && setSelected(null)}>
          <form className={`${styles.modal} project-edit-modal-dialog`} role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} onSubmit={submitAdjust}>
            <div className={styles.modalHead}>
              <h2>Adjust balance</h2>
              <button type="button" className={styles.iconBtn} onClick={() => setSelected(null)} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <dl className={styles.detailList}>
              <dt>User</dt>
              <dd>{selected.email}</dd>
              <dt>Total balance</dt>
              <dd className={styles.mono}>{usd(selected.portfolioBalance ?? selected.mainBalance)}</dd>
              <dt>Cash balance</dt>
              <dd className={styles.mono}>{usd(selected.mainBalance)}</dd>
            </dl>
            <div className={styles.segmented} role="radiogroup" aria-label="Adjustment type">
              <button type="button" role="radio" aria-checked={action === "credit"} className={action === "credit" ? styles.segActive : ""} onClick={() => setAction("credit")}>
                Add funds
              </button>
              <button type="button" role="radio" aria-checked={action === "debit"} className={action === "debit" ? styles.segActive : ""} onClick={() => { setAction("debit"); setAssetSymbol("USD"); setAssetPickerOpen(false); setAssetSearch(""); }}>
                Remove funds
              </button>
            </div>
            {action === "credit" && (
              <label className={styles.field}>
                <span>Asset to add</span>
                <div className={styles.assetPicker}>
                  <button type="button" className={styles.assetPickerTrigger} aria-haspopup="listbox" aria-expanded={assetPickerOpen} onClick={() => { setAssetPickerOpen((open) => !open); setAssetSearch(""); }}>
                    <span><strong>{selectedAssetOption.symbol}</strong> · {selectedAssetOption.name}</span>
                    <ChevronDown size={16} />
                  </button>
                  {assetPickerOpen && (
                    <div className={styles.assetPickerMenu}>
                      <div className={styles.assetPickerSearch}>
                        <Search size={15} />
                        <input value={assetSearch} onChange={(e) => setAssetSearch(e.target.value)} placeholder="Search asset name or symbol" aria-label="Search assets" />
                      </div>
                      <div className={styles.assetPickerOptions} role="listbox" aria-label="Assets">
                        {filteredAssetOptions.length === 0 ? (
                          <div className={styles.assetPickerEmpty}>No matching asset</div>
                        ) : filteredAssetOptions.map((asset) => (
                          <button
                            type="button"
                            role="option"
                            aria-selected={asset.symbol === assetSymbol}
                            className={`${styles.assetPickerOption} ${asset.symbol === assetSymbol ? styles.assetPickerOptionActive : ""}`}
                            key={asset.symbol}
                            onClick={() => { setAssetSymbol(asset.symbol); setAssetPickerOpen(false); setAssetSearch(""); }}
                          >
                            <span><strong>{asset.symbol}</strong><small>{asset.name}</small></span>
                            <small>{asset.type}</small>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </label>
            )}
            <label className={styles.field}>
              <span>{assetSymbol === "USD" ? "Amount (USD)" : "Acquisition value (USD)"}</span>
              <input className={styles.input} type="number" min="0" step="0.01" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" />
            </label>
            {action === "credit" && assetSymbol === "USD" && (
              <p className={styles.modalNote} style={{ color: "#34d399", borderColor: "rgba(52, 211, 153, 0.25)" }}>
                USD Cash funds will be credited directly to the user&apos;s real trading wallet. The user will be able to place trades, invest, and request withdrawals immediately.
              </p>
            )}
            {action === "credit" && assetSymbol !== "USD" && (
              <p className={styles.modalNote}>
                The USD value will be converted to {assetSymbol} with a verified live price. The resulting units will appear in the client&apos;s dashboard assets and will move with the market price. (Note: margin trades fund from Cash balance).
              </p>
            )}
            <label className={styles.field}>
              <span>Reason (saved in the audit log)</span>
              <input className={styles.input} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Correction for deposit ABC123" maxLength={200} />
            </label>
            {error && (
              <div className={styles.errorText}>
                <AlertCircle size={15} /> {error}
              </div>
            )}
            <div className={styles.modalActions}>
              <button type="button" className={styles.btnGhost} onClick={() => setSelected(null)} disabled={busy}>
                Cancel
              </button>
              <button type="submit" className={action === "credit" ? styles.btnSuccess : styles.btnDanger} disabled={busy}>
                {busy && <Loader2 size={15} className={styles.spin} />}
                {action === "credit" ? assetSymbol === "USD" ? "Add USD funds" : `Add ${assetSymbol}` : "Remove funds"}
              </button>
            </div>
          </form>
        </div>,
        document.body
      )}

      {notifyUser && createPortal(
        <div className={`${styles.modalBackdrop} ${styles.userOverlay}`} onClick={() => !notifyBusy && setNotifyUser(null)}>
          <form className={styles.modal} role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} onSubmit={submitNotify}>
            <div className={styles.modalHead}>
              <h2>Send notification</h2>
              <button type="button" className={styles.iconBtn} onClick={() => setNotifyUser(null)} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <dl className={styles.detailList}>
              <dt>Recipient</dt>
              <dd>{notifyUser.fullName ? `${notifyUser.fullName} (${notifyUser.email})` : notifyUser.email}</dd>
            </dl>
            <label className={styles.field}>
              <span>Notification Kind / Category</span>
              <select className={styles.select} value={notifyKind} onChange={(e) => setNotifyKind(e.target.value)}>
                <option value="custom">General / Custom Notice</option>
                <option value="admin">Admin Message</option>
                <option value="alert">Security / Urgent Alert</option>
                <option value="system">System Notification</option>
                <option value="deposit">Deposit Update</option>
                <option value="trade">Trade / Market Update</option>
              </select>
            </label>
            <label className={styles.field}>
              <span>Title</span>
              <input
                className={styles.input}
                value={notifyTitle}
                onChange={(e) => setNotifyTitle(e.target.value)}
                placeholder="e.g. Account Verification Approved"
                maxLength={100}
              />
            </label>
            <label className={styles.field}>
              <span>Message</span>
              <textarea
                className={styles.input}
                style={{ minHeight: "80px", resize: "vertical" }}
                value={notifyBody}
                onChange={(e) => setNotifyBody(e.target.value)}
                placeholder="Enter notification details for the user..."
                maxLength={500}
              />
            </label>
            {notifyError && (
              <div className={styles.errorText}>
                <AlertCircle size={15} /> {notifyError}
              </div>
            )}
            <div className={styles.modalActions}>
              <button type="button" className={styles.btnGhost} onClick={() => setNotifyUser(null)} disabled={notifyBusy}>
                Cancel
              </button>
              <button type="submit" className={styles.btnSuccess} disabled={notifyBusy}>
                {notifyBusy && <Loader2 size={15} className={styles.spin} />}
                Send Notification
              </button>
            </div>
          </form>
        </div>,
        document.body
      )}

      {codeUser && createPortal(
        <div className={`${styles.modalBackdrop} ${styles.userOverlay}`} onClick={() => !codeBusy && setCodeUser(null)}>
          <div className={styles.modal} role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHead}>
              <h2>User withdrawal code</h2>
              <button type="button" className={styles.iconBtn} onClick={() => setCodeUser(null)} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <dl className={styles.detailList}>
              <dt>User</dt>
              <dd>{codeUser.fullName ? `${codeUser.fullName} (${codeUser.email})` : codeUser.email}</dd>
              <dt>Status</dt>
              <dd>
                {codeUser.withdrawalCode ? (
                  <span style={{ color: "#38bdf8", fontWeight: 600 }}>Custom code set: {codeUser.withdrawalCode}</span>
                ) : (
                  <span style={{ color: "#94a3b8" }}>Using default code (123456)</span>
                )}
              </dd>
            </dl>
            <label className={styles.field}>
              <span>Custom withdrawal code</span>
              <input
                className={styles.input}
                value={customWithdrawalCode}
                onChange={(e) => setCustomWithdrawalCode(e.target.value)}
                placeholder="Leave blank for default (123456)"
                maxLength={30}
              />
            </label>
            <p className={styles.modalNote}>
              If a custom code is set, this user must enter it to process withdrawals. If left blank, the system default code (<strong>123456</strong>) will apply.
            </p>
            {codeModalError && (
              <div className={styles.errorText}>
                <AlertCircle size={15} /> {codeModalError}
              </div>
            )}
            <div className={styles.modalActions} style={{ display: "flex", gap: "8px" }}>
              {codeUser.withdrawalCode && (
                <button
                  type="button"
                  className={styles.btnDangerSm}
                  style={{ marginRight: "auto" }}
                  disabled={codeBusy}
                  onClick={() => submitWithdrawalCode(null)}
                >
                  Reset to default
                </button>
              )}
              <button type="button" className={styles.btnGhost} onClick={() => setCodeUser(null)} disabled={codeBusy}>
                Cancel
              </button>
              <button
                type="button"
                className={styles.btnSuccess}
                disabled={codeBusy}
                onClick={() => submitWithdrawalCode(customWithdrawalCode.trim() || null)}
              >
                {codeBusy && <Loader2 size={15} className={styles.spin} />}
                Save code
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      <CustomConfirmModal
        state={confirmState}
        onClose={() => setConfirmState(null)}
      />
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Deposit addresses: each card saves on its own                       */
/* ------------------------------------------------------------------ */

function AddressesSection({
  addresses,
  onSaved,
  flash,
}: {
  addresses: AddressItem[];
  onSaved: (a: AddressItem) => void;
  flash: (k: "ok" | "error", t: string) => void;
}) {
  if (addresses.length === 0) {
    return (
      <section className={styles.card}>
        <Empty icon={<Wallet size={28} />} text="No deposit addresses configured. Run the seed script to create them." />
      </section>
    );
  }
  return (
    <div className={styles.addrGrid}>
      {addresses.map((a) => (
        <AddressCard key={a.id} item={a} onSaved={onSaved} flash={flash} />
      ))}
    </div>
  );
}

function AddressCard({
  item,
  onSaved,
  flash,
}: {
  item: AddressItem;
  onSaved: (a: AddressItem) => void;
  flash: (k: "ok" | "error", t: string) => void;
}) {
  const [address, setAddress] = useState(item.address);
  const [memo, setMemo] = useState(item.memo ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);

  // Keep in sync if the list is refreshed from the server
  useEffect(() => {
    setAddress(item.address);
    setMemo(item.memo ?? "");
  }, [item.address, item.memo]);

  const dirty = address.trim() !== item.address || (memo.trim() || null) !== (item.memo ?? null);
  const showMemo = ["XRP", "XLM", "EOS", "TON", "ATOM"].includes(item.symbol) || !!item.memo;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dirty) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/settings/addresses/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address: address.trim(), memo: memo.trim() || null }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Save failed");
      onSaved(data.address);
      setSavedAt(Date.now());
      flash("ok", `${item.symbol} (${item.network}) address saved.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(item.address);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard unavailable */
    }
  };

  return (
    <form className={`${styles.addrCard} ${dirty ? styles.addrDirty : ""}`} onSubmit={save}>
      <div className={styles.addrHead}>
        <div className={styles.addrToken}>
          <span className={styles.addrSymbol}>{item.symbol}</span>
          <div>
            <div className={styles.strong}>{item.token}</div>
            <div className={styles.muted}>{item.network} network</div>
          </div>
        </div>
        {dirty ? (
          <span className={`${styles.pill} ${styles.pillAmber}`}>Unsaved</span>
        ) : savedAt && Date.now() - savedAt < 5000 ? (
          <span className={`${styles.pill} ${styles.pillGreen}`}>Saved</span>
        ) : (
          <button type="button" className={styles.iconBtn} onClick={copy} aria-label="Copy current address" title="Copy current address">
            {copied ? <Check size={16} /> : <Copy size={16} />}
          </button>
        )}
      </div>

      <label className={styles.field}>
        <span>Receiving address</span>
        <input
          className={`${styles.input} ${styles.mono}`}
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          spellCheck={false}
          autoComplete="off"
        />
      </label>

      {showMemo && (
        <label className={styles.field}>
          <span>Memo / destination tag</span>
          <input className={styles.input} value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="Optional" />
        </label>
      )}

      {error && (
        <div className={styles.errorText}>
          <AlertCircle size={15} /> {error}
        </div>
      )}

      <div className={styles.addrActions}>
        {dirty && (
          <button
            type="button"
            className={styles.btnGhostSm}
            onClick={() => {
              setAddress(item.address);
              setMemo(item.memo ?? "");
              setError("");
            }}
            disabled={busy}
          >
            <RotateCcw size={14} /> Undo
          </button>
        )}
        <button type="submit" className={styles.btnPrimarySm} disabled={!dirty || busy}>
          {busy ? <Loader2 size={14} className={styles.spin} /> : <Save size={14} />}
          Save
        </button>
      </div>
    </form>
  );
}

/* ------------------------------------------------------------------ */

function Empty({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <div className={styles.empty}>
      {icon}
      <p>{text}</p>
    </div>
  );
}
