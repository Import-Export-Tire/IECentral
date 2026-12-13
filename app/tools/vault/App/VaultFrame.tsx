"use client";

import { ReactNode } from "react";
import Sidebar, { SidebarMenuButton } from "@/components/Sidebar";
import { VaultTitleMark } from "../VaultIcon";

export function VaultFrame({
  title,
  subtitle,
  actions,
  wide,
  center,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  wide?: boolean;
  center?: boolean;
  children: ReactNode;
}) {
  const widthClass = wide ? "max-w-[1400px]" : "max-w-[49rem]";
  const padClass = "px-4 sm:px-6 lg:px-8";
  return (
    <div className="vault-ui flex h-screen theme-bg-primary">
      <Sidebar />
      <main className="flex-1 overflow-y-auto [scrollbar-gutter:stable]">
        <header
          className="sticky top-0 z-10 border-b theme-border-secondary bg-[var(--surface-primary)]/80 backdrop-blur-sm"
          style={{ boxShadow: "var(--shadow-ios)" }}
        >
          <div className={`mx-auto flex items-center gap-3 py-3 sm:gap-4 sm:py-4 ${padClass} ${widthClass}`}>
            <SidebarMenuButton />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2.5">
                <h1 className="min-w-0 truncate text-xl font-bold theme-text-primary sm:text-2xl">{title}</h1>
                <VaultTitleMark />
              </div>
              {subtitle ? <p className="mt-0.5 text-xs theme-text-tertiary sm:text-sm">{subtitle}</p> : null}
            </div>
            {actions ? <div className="flex flex-wrap items-center justify-end gap-2">{actions}</div> : null}
          </div>
        </header>
        <div
          className={
            center
              ? `flex min-h-[calc(100%-4.5rem)] items-center justify-center px-5 py-12`
              : `mx-auto space-y-5 py-6 ${padClass} ${widthClass}`
          }
        >
          {children}
        </div>
      </main>
    </div>
  );
}
