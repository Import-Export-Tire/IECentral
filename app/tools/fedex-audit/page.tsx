"use client";

import { ReactNode, useEffect, useRef, useState } from "react";
import Protected from "../../protected";
import Sidebar, { SidebarMenuButton } from "@/components/Sidebar";
import HelpTip from "@/components/ui/HelpTip";
import Card from "@/components/ui/Card";
import { useUndockSidebar } from "@/app/sidebar-context";
import { usePermissions } from "@/lib/usePermissions";
import { useTheme } from "@/app/theme-context";
import { useAppearance } from "@/app/appearance-context";

const HOST = "iecentral";

function FedexTitleMark() {
  return (
    <span
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px]"
      style={{
        background: "color-mix(in srgb, var(--accent-primary) 14%, transparent)",
        color: "var(--accent-primary)",
      }}
      aria-hidden
    >
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden>
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"
        />
      </svg>
    </span>
  );
}

function FedexAuditShell({
  tools,
  children,
}: {
  tools?: ReactNode;
  children: ReactNode;
}) {
  useUndockSidebar();
  return (
    <div className="flex h-screen theme-bg-primary">
      <Sidebar />
      <main className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="mx-auto flex min-h-0 w-full max-w-[56rem] flex-1 flex-col px-4 pb-4 pt-4 sm:px-6 sm:pb-5 sm:pt-5 lg:px-8">
          <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
            <header
              className="ie-tool-header z-20 flex flex-wrap items-center gap-x-2 gap-y-2 rounded-[16px] bg-[var(--bg-secondary)] px-3 py-3 sm:flex-nowrap sm:gap-3 sm:px-4 sm:py-3.5"
              style={{ boxShadow: "var(--shadow-ios)" }}
            >
              <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
                <SidebarMenuButton />
                <h1 className="min-w-0 truncate text-xl font-bold theme-text-primary sm:text-2xl">
                  FedEx Audit
                </h1>
                <FedexTitleMark />
                <HelpTip label="About FedEx Audit" title="FedEx Audit">
                  Drop a FedEx billing CSV. It flags oversize and additional handling we can dispute. You still file those in FedEx.
                </HelpTip>
              </div>
              {tools ? (
                <div className="ml-auto flex min-w-0 items-center justify-end gap-2">{tools}</div>
              ) : null}
            </header>
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}

export default function FedexAuditPage() {
  const permissions = usePermissions();
  const { theme } = useTheme();
  const { appearance } = useAppearance();
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const catalogRef = useRef<unknown>(null);
  const [auditOpen, setAuditOpen] = useState(false);

  function targetWindow(win?: Window | null) {
    return win || iframeRef.current?.contentWindow || null;
  }

  function postTheme(win?: Window | null) {
    const target = targetWindow(win);
    if (!target) return;
    target.postMessage(
      { source: HOST, type: "theme", theme, appearance },
      window.location.origin
    );
  }

  function postCatalog(win?: Window | null) {
    const target = targetWindow(win);
    if (!target || catalogRef.current == null) return;
    target.postMessage(
      { source: HOST, type: "catalog", payload: catalogRef.current },
      window.location.origin
    );
  }

  function postCommand(action: string) {
    const target = targetWindow();
    if (!target) return;
    target.postMessage({ source: HOST, type: "command", action }, window.location.origin);
  }

  useEffect(() => {
    postTheme();
  }, [theme, appearance]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/fedex-audit/catalog")
      .then(function (response) {
        if (!response.ok) throw new Error("catalog " + response.status);
        return response.json();
      })
      .then(function (payload) {
        if (cancelled) return;
        catalogRef.current = payload;
        postCatalog();
      })
      .catch(function () {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return;
      const data = event.data;
      if (!data || data.source !== "fedex-audit") return;
      if (data.type === "theme-request") postTheme(event.source as Window);
      if (data.type === "catalog-request") postCatalog(event.source as Window);
      if (data.type === "audit-open") setAuditOpen(!!data.open);
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [theme, appearance]);

  if (!permissions.isLoading && !permissions.menu.fedexAudit) {
    return (
      <Protected>
        <FedexAuditShell>
          <Card className="mx-auto max-w-sm text-center">
            <p className="text-base font-semibold theme-text-primary">Access denied</p>
            <p className="mt-1 text-sm theme-text-secondary">You do not have access to FedEx Audit.</p>
          </Card>
        </FedexAuditShell>
      </Protected>
    );
  }

  return (
    <Protected>
      <FedexAuditShell
        tools={
          <>
            {auditOpen ? (
              <button
                type="button"
                className="ie-tool-action ie-tool-action-icon"
                aria-label="Start over"
                title="Start over"
                onClick={() => postCommand("start-over")}
              >
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
                  <path
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.85"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 16V5m0 0l-4 4m4-4l4 4M5 19h14"
                  />
                </svg>
              </button>
            ) : null}
            <button type="button" className="ie-tool-action" onClick={() => postCommand("flags")}>
              Flags
            </button>
            <button type="button" className="ie-tool-action" onClick={() => postCommand("file")}>
              File
            </button>
          </>
        }
      >
        <iframe
          ref={iframeRef}
          title="FedEx Invoice Audit"
          src="/fedex-audit/index.html"
          className="min-h-0 w-full flex-1 overflow-hidden border-0 bg-[var(--bg-primary)]"
          onLoad={() => {
            postTheme();
            postCatalog();
          }}
        />
      </FedexAuditShell>
    </Protected>
  );
}
