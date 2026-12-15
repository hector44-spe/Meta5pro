interface TransactionItem {
  id: string;
  date: string;
  reference: string;
  method: string;
  type: string;
  amount: string;
  totalUSD: string;
  status: string;
}

export interface WalletTransaction {
  id: string;
  createdAt: string;
  txHash?: string | null;
  currency?: string | null;
  assetSymbol?: string | null;
  assetAmount?: number | string | null;
  amount: number | string;
  status?: string | null;
  type: string;
}

export const formatTransaction = (transaction: WalletTransaction): TransactionItem => ({
  id: transaction.id,
  date: new Date(transaction.createdAt).toLocaleDateString("en-US", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }),
  reference: transaction.txHash ? `${transaction.txHash.substring(0, 16)}...` : transaction.id.substring(0, 12),
  method: transaction.currency || "Crypto",
  type: "Regular",
  amount: transaction.assetSymbol && transaction.assetAmount != null
    ? `${Number(transaction.assetAmount).toLocaleString("en-US", { maximumFractionDigits: 10 })} ${transaction.assetSymbol}`
    : `${Number(transaction.amount).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`,
  totalUSD: `$${Number(transaction.amount).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
  status: transaction.status?.toLowerCase() || "pending",
});

// Only publish the fields used by history, excluding payment proof and address data.
export function notifyDepositSubmitted(transaction?: WalletTransaction) {
  if (!transaction?.id || transaction.type !== "DEPOSIT") {
    window.dispatchEvent(new Event("deposit-submitted"));
    return;
  }
  const { id, createdAt, txHash, currency, assetSymbol, assetAmount, amount, status, type } = transaction;
  window.dispatchEvent(new CustomEvent("deposit-submitted", {
    detail: { transaction: { id, createdAt, txHash, currency, assetSymbol, assetAmount, amount, status, type } },
  }));
}
