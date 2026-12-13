import React from "react";
import type { Viewport } from "next";
import DashboardShell from "@/components/DashboardShell";
import "@/styles/dashboard.css";
import "@/styles/copy-trading.css";
import "@/styles/cold-storage-page.css";
import "@/styles/real-estate-page.css";
import "@/styles/transactions-page.css";

// Let the browser keep dashboard controls inside the device's safe area.
export const viewport: Viewport = { viewportFit: "contain" };

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <DashboardShell>{children}</DashboardShell>;
}
