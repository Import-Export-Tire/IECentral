"use client";

import { useEffect, useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useAuth } from "@/app/auth-context";
import { usePermissions } from "@/lib/usePermissions";
import { SidebarMenuButton } from "@/components/Sidebar";
import ScrollArea from "@/components/ui/ScrollArea";
import { isSiteId } from "@/lib/asset-inventory/Models/Register";
import { InventoryQueryBoundary } from "./Views/QueryBoundary";
import TagScreen from "./TagScreen";
import InventoryScreen from "./InventoryScreen";
import "../inventory.css";

const TAB_OUT_MS = 160;
const SITE_KEY = "iet-asset-inventory-site";
const TABS = [
  { id: "add", label: "Tag" },
  { id: "database", label: "Inventory" },
] as const;

type TabId = (typeof TABS)[number]["id"];

function isTab(value: string): value is TabId {
  return TABS.some((tab) => tab.id === value);
}

// MARK: - Session

function useInventorySession() {
  const [tab, setTab] = useState<TabId>("database");
  const [shownTab, setShownTab] = useState<TabId>("database");
  const [leaving, setLeaving] = useState(false);
  const [siteId, setSiteId] = useState("loc-w08");

  useEffect(() => {
    const stored = window.localStorage.getItem(SITE_KEY);
    if (stored && isSiteId(stored)) setSiteId(stored);
  }, []);

  useEffect(() => {
    function sync() {
      const fromHash = window.location.hash.replace("#", "");
      if (isTab(fromHash)) setTab(fromHash);
    }
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);

  useEffect(() => {
    if (tab === shownTab) {
      setLeaving(false);
      return;
    }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setShownTab(tab);
      setLeaving(false);
      return;
    }
    setLeaving(true);
    const timer = window.setTimeout(() => {
      setShownTab(tab);
      setLeaving(false);
    }, TAB_OUT_MS);
    return () => window.clearTimeout(timer);
  }, [tab, shownTab]);

  const setSite = (id: string) => {
    setSiteId(id);
    window.localStorage.setItem(SITE_KEY, id);
  };

  const go = (id: TabId) => {
    setTab(id);
    window.history.replaceState(null, "", `#${id}`);
  };

  return { tab, shownTab, leaving, siteId, setSite, go };
}

// MARK: - Shell

function InventoryShell() {
  const { user } = useAuth();
  const permissions = usePermissions();
  const canCreate = permissions.equipment.create;
  const canEdit = permissions.equipment.edit;
  const session = useInventorySession();

  const assets = useQuery(
    api.assetInventory.list,
    user ? { requestingUserId: user._id } : "skip",
  );
  const catalog = useQuery(
    api.assetInventory.listCatalog,
    user && session.shownTab === "add" ? { requestingUserId: user._id } : "skip",
  );

  if (!user) return null;

  return (
    <div className="inv-ui">
      <header className="inv-chrome">
        <SidebarMenuButton />
        <h1 className="inv-title">Asset Inventory</h1>
        <div className="inv-tabs" role="tablist" aria-label="Asset Inventory">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={session.tab === item.id}
              className={`inv-tab${session.tab === item.id ? " is-on" : ""}`}
              onClick={() => session.go(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>
      <div className="inv-body inv-body-fill">
        {session.shownTab === "add" ? (
          <ScrollArea className="inv-page-scroll">
            <div className={`inv-tab-stage${session.leaving ? " is-leaving" : ""}`}>
              <TagScreen
                userId={user._id}
                siteId={session.siteId}
                onSiteId={session.setSite}
                canCreate={canCreate}
                catalog={catalog}
              />
            </div>
          </ScrollArea>
        ) : (
          <div className={`inv-tab-stage${session.leaving ? " is-leaving" : ""}`}>
            <InventoryScreen
              userId={user._id}
              siteId={session.siteId}
              onSiteId={session.setSite}
              canEdit={canEdit}
              assets={assets}
            />
          </div>
        )}
      </div>
    </div>
  );
}

export default function Coordinator() {
  return (
    <InventoryQueryBoundary>
      <InventoryShell />
    </InventoryQueryBoundary>
  );
}
