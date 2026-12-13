"use client";

import { useEffect, useRef, useState } from "react";
import Protected from "../../protected";
import Sidebar, { MobileHeader, SidebarMenuButton } from "@/components/Sidebar";
import { useUndockSidebar } from "@/app/sidebar-context";
import { usePermissions } from "@/lib/usePermissions";
import Card from "@/components/ui/Card";
import ProfitTimeline from "@/components/tire-profit/ProfitTimeline";
import ProfitSheet from "@/components/tire-profit/ProfitSheet";
import DropDesk from "@/components/tire-profit/DropDesk";
import type { AddedFile } from "@/lib/tire-profit/Services/integrate";

const TABS = [
  { id: "profit", label: "Profit" },
  { id: "sheet", label: "Sheet" },
  { id: "drop", label: "Drop" },
] as const;

type TabId = (typeof TABS)[number]["id"];

function isTab(value: string): value is TabId {
  return TABS.some((tab) => tab.id === value);
}

export default function TireProfitPage() {
  const permissions = usePermissions();
  useUndockSidebar();
  const [tab, setTab] = useState<TabId>("profit");
  const [added, setAdded] = useState<AddedFile[]>([]);
  const additionsTouched = useRef(false);

  useEffect(() => {
    function sync() {
      const fromHash = window.location.hash.replace("#", "");
      if (fromHash === "diagram") {
        window.history.replaceState(null, "", "#profit");
        setTab("profit");
        return;
      }
      if (fromHash === "calculate") {
        window.history.replaceState(null, "", "#drop");
        setTab("drop");
        return;
      }
      if (isTab(fromHash)) setTab(fromHash);
    }
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);

  useEffect(() => {
    let cancel = false;
    fetch("/api/tire-profit/additions")
      .then((response) => response.json())
      .then((body: { files?: AddedFile[] }) => {
        if (!cancel && !additionsTouched.current) setAdded(body.files || []);
      })
      .catch(() => {});
    return () => {
      cancel = true;
    };
  }, []);

  function changeAdded(files: AddedFile[]) {
    additionsTouched.current = true;
    setAdded(files);
  }

  function go(id: TabId) {
    setTab(id);
    window.history.replaceState(null, "", `#${id}`);
  }

  if (!permissions.menu.tireProfit && !permissions.isLoading && permissions.tier < 3) {
    return (
      <Protected minTier={3}>
        <div className="flex h-dvh theme-bg">
          <Sidebar />
          <main className="flex-1 flex items-center justify-center">
            <MobileHeader />
            <Card className="max-w-sm mx-auto text-center">
              <p className="text-base font-semibold theme-text-primary">Access denied</p>
              <p className="text-sm mt-1 theme-text-secondary">Marketplace Profit is for accounting and operations managers.</p>
            </Card>
          </main>
        </div>
      </Protected>
    );
  }

  return (
    <Protected minTier={3}>
      <div className="flex h-dvh theme-bg">
        <Sidebar />
        <main className="flex min-h-0 flex-1 flex-col">
          <MobileHeader />
          <div className="flex min-h-0 flex-1 flex-col gap-3 px-3 pb-3 pt-2 sm:px-4">
            <header className="z-20 flex min-h-12 shrink-0 items-center gap-2 overflow-hidden rounded-2xl border theme-border-secondary bg-[var(--bg-secondary)] px-2 py-1.5 sm:gap-3 sm:px-3 lg:min-h-14 lg:py-0">
              <SidebarMenuButton />
              <div className="flex min-w-0 flex-wrap items-center gap-2 sm:gap-3">
                <h1 className="shrink-0 text-sm font-semibold theme-text-primary sm:text-base">Marketplace Profit</h1>
                <div className="flex gap-0.5 rounded-full bg-[var(--bg-tertiary)] p-0.5" role="tablist" aria-label="Marketplace Profit">
                  {TABS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={tab === item.id}
                      onClick={() => go(item.id)}
                      className={`h-8 shrink-0 rounded-full px-3 text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)] sm:h-7 ${
                        tab === item.id
                          ? "bg-[var(--bg-secondary)] text-[var(--text-primary)] shadow-[0_1px_2px_rgba(0,0,0,0.08)]"
                          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            </header>

            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              {tab === "profit" ? (
                <ProfitTimeline additions={added} />
              ) : tab === "sheet" ? (
                <ProfitSheet additions={added} />
              ) : (
                <DropDesk files={added} onChange={changeAdded} onOpenProfit={() => go("profit")} />
              )}
            </div>
          </div>
        </main>
      </div>
    </Protected>
  );
}
