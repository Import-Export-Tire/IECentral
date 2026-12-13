"use client";

import { Component, type ReactNode } from "react";
import { SidebarMenuButton } from "@/components/Sidebar";
import Button from "@/components/ui/Button";
import Callout from "@/components/ui/Callout";

function inventoryErrorMessage(error: Error) {
  const text = error.message || String(error);
  if (/Could not find public function|assetInventory/i.test(text)) {
    return "Asset Inventory isn't on the live backend yet. Publish it, then try again.";
  }
  return text;
}

export class InventoryQueryBoundary extends Component<
  { children: ReactNode },
  { error: Error | null }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="inv-ui">
          <header className="inv-chrome">
            <SidebarMenuButton />
            <h1 className="inv-title">Asset Inventory</h1>
          </header>
          <div className="inv-body">
            <Callout tone="warning" title="Could not load inventory">
              <p>{inventoryErrorMessage(this.state.error)}</p>
              <Button type="button" variant="secondary" size="sm" className="mt-3" onClick={() => this.setState({ error: null })}>
                Try again
              </Button>
            </Callout>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
