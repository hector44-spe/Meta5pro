"use client";

import { useMemo } from "react";
import { useHoldings } from "@/lib/useHoldings";

interface PaymentAssetSelectProps {
  value: string;
  onChange: (symbol: string) => void;
  amountUsd: number;
  cashBalance: number;
  label?: string;
}

export default function PaymentAssetSelect({
  value,
  onChange,
  amountUsd,
  cashBalance,
  label = "Pay with",
}: PaymentAssetSelectProps) {
  const { holdings } = useHoldings();
  const options = useMemo(
    () => holdings.filter((holding) => holding.units > 0 && holding.price != null && holding.price > 0),
    [holdings],
  );
  const selected = options.find((holding) => holding.symbol === value);
  const availableUsd = value === "USD" ? cashBalance : (selected?.usd ?? 0);
  const requiredUnits = value === "USD" || !selected?.price || amountUsd <= 0
    ? null
    : amountUsd / selected.price;
  const sufficient = amountUsd <= 0 || availableUsd + 0.005 >= amountUsd;

  return (
    <label style={{ display: "grid", gap: 7, width: "100%", minWidth: 0 }}>
      <span style={{ color: "rgba(255,255,255,.68)", fontSize: 13, fontWeight: 600 }}>{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        style={{
          width: "100%",
          minHeight: 46,
          padding: "0 14px",
          borderRadius: 10,
          border: `1px solid ${sufficient ? "rgba(255,255,255,.12)" : "rgba(239,68,68,.7)"}`,
          background: "#191d25",
          color: "#fff",
          font: "inherit",
        }}
      >
        <option value="USD">Cash balance — ${cashBalance.toLocaleString(undefined, { maximumFractionDigits: 2 })}</option>
        {options.map((holding) => (
          <option key={holding.symbol} value={holding.symbol}>
            {holding.symbol} — ${(holding.usd ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}
          </option>
        ))}
      </select>
      <span style={{ color: sufficient ? "rgba(255,255,255,.5)" : "#f87171", fontSize: 12 }}>
        {requiredUnits != null
          ? `Estimated charge: ${requiredUnits.toLocaleString(undefined, { maximumFractionDigits: 10 })} ${value}`
          : `Available: $${availableUsd.toLocaleString(undefined, { maximumFractionDigits: 2 })}`}
        {!sufficient ? " — insufficient value" : ""}
      </span>
    </label>
  );
}
