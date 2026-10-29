"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import AppHeader from "@/features/layout/app-header";
import AppShellGate from "@/features/layout/app-shell-gate";
import SessionGate from "@/features/layout/session-gate";
import WorkspaceProviders from "./workspace-providers";

const HEADER_HIDDEN_PATHS = new Set(["/home", "/landing"]);

export default function WorkspaceShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const normalizedPath = (pathname || "/").replace(/\/+$/, "") || "/";
  const showHeader = !HEADER_HIDDEN_PATHS.has(normalizedPath);

  const shell = (
    <div className="flex h-screen flex-col overflow-hidden">
      {showHeader ? <AppHeader /> : null}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <AppShellGate>{children}</AppShellGate>
      </div>
    </div>
  );

  return (
    <WorkspaceProviders>
      {/* Public pages (/home, /landing) have no session yet; every other screen
          waits for /auth/session and asks to sign in again if it is expired. */}
      {showHeader ? <SessionGate>{shell}</SessionGate> : shell}
    </WorkspaceProviders>
  );
}
