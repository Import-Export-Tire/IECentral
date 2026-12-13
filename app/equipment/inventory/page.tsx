"use client";

import Protected from "../../protected";
import Sidebar, { SidebarMenuButton } from "@/components/Sidebar";
import { useUndockSidebar } from "@/app/sidebar-context";
import { usePermissions } from "@/lib/usePermissions";
import Callout from "@/components/ui/Callout";
import Coordinator from "@/components/asset-inventory/App/Coordinator";
import "@/components/asset-inventory/inventory.css";

export default function AssetInventoryPage() {
  const permissions = usePermissions();
  useUndockSidebar();

  if (!permissions.menu.equipment && !permissions.isLoading && permissions.tier < 2) {
    return (
      <Protected minTier={2}>
        <div className="flex h-dvh theme-bg-primary">
          <Sidebar />
          <main className="flex min-h-0 flex-1 flex-col">
            <div className="inv-ui">
              <header className="inv-chrome">
                <SidebarMenuButton />
                <h1 className="inv-title">Asset Inventory</h1>
              </header>
            </div>
            <div className="flex flex-1 items-center justify-center p-4">
              <Callout tone="warning" title="Access denied" className="max-w-sm">
                Asset Inventory is for managers.
              </Callout>
            </div>
          </main>
        </div>
      </Protected>
    );
  }

  return (
    <Protected minTier={2}>
      <div className="flex h-dvh theme-bg-primary">
        <Sidebar />
        <main className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <Coordinator />
        </main>
      </div>
    </Protected>
  );
}
