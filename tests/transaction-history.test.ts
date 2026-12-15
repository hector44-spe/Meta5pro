import { afterEach, expect, it, vi } from "vitest";
import { formatTransaction, notifyDepositSubmitted } from "../components/transactions/history";

const deposit = { id: "demo", type: "DEPOSIT", amount: "1250.50", createdAt: "2026-12-15T12:00:00Z" };

afterEach(() => vi.unstubAllGlobals());

it("displays asset units separately from USD value", () => {
  const item = formatTransaction({ ...deposit, assetSymbol: "BTC", assetAmount: "0.0000000001" });
  expect(item.amount).toBe("0.0000000001 BTC");
  expect(item.totalUSD).toBe("$1,250.50");
});

it.each(["BANK TRANSFER", "PAYPAL"])("keeps %s as the method and USD as the currency", currency => {
  expect(formatTransaction({ ...deposit, currency })).toMatchObject({ amount: "1,250.50 USD", method: currency });
});

it("emits a single deposit update without exposing receipt data", () => {
  const dispatchEvent = vi.fn();
  vi.stubGlobal("window", { dispatchEvent });
  const saved = { ...deposit, receiptUrl: "private", cryptoAddress: "private" };
  notifyDepositSubmitted(saved);
  expect(dispatchEvent).toHaveBeenCalledTimes(1);
  const event = dispatchEvent.mock.calls[0][0];
  expect(event.type).toBe("deposit-submitted");
  expect(event.detail.transaction).toMatchObject(deposit);
  expect(event.detail.transaction).not.toHaveProperty("receiptUrl");
  expect(event.detail.transaction).not.toHaveProperty("cryptoAddress");
});

it("signals a history refetch if the API omits the transaction", () => {
  const dispatchEvent = vi.fn();
  vi.stubGlobal("window", { dispatchEvent });
  notifyDepositSubmitted();
  expect(dispatchEvent).toHaveBeenCalledTimes(1);
  expect(dispatchEvent.mock.calls[0][0].detail).toBeUndefined();
});
