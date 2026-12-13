"use client";

import { useEffect, useRef } from "react";
import Protected from "../../protected";
import Sidebar, { MobileHeader } from "@/components/Sidebar";
import { usePermissions } from "@/lib/usePermissions";
import { useTheme } from "@/app/theme-context";
import { useAppearance } from "@/app/appearance-context";
import Card from "@/components/ui/Card";

const HOST = "iecentral";

export default function FedexAuditPage() {
  const permissions = usePermissions();
  const { theme } = useTheme();
  const { appearance } = useAppearance();
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const catalogRef = useRef<unknown>(null);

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
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [theme, appearance]);

  if (!permissions.isLoading && !permissions.menu.fedexAudit) {
    return (
      <Protected>
        <div className="flex h-screen theme-bg">
          <Sidebar />
          <main className="flex-1 flex items-center justify-center">
            <MobileHeader />
            <Card className="max-w-sm mx-auto text-center">
              <p className="text-base font-semibold theme-text-primary">Access denied</p>
              <p className="text-sm mt-1 theme-text-secondary">You do not have access to FedEx Audit.</p>
            </Card>
          </main>
        </div>
      </Protected>
    );
  }

  return (
    <Protected>
      <div className="flex h-screen theme-bg">
        <Sidebar />
        <main className="flex-1 min-w-0 flex flex-col">
          <MobileHeader />
          <iframe
            ref={iframeRef}
            title="FedEx Invoice Audit"
            src="/fedex-audit/index.html"
            className="flex-1 w-full border-0 bg-[var(--bg-primary)]"
            onLoad={() => {
              postTheme();
              postCatalog();
            }}
          />
        </main>
      </div>
    </Protected>
  );
}
