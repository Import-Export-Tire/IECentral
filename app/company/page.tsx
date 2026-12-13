"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Protected from "../protected";
import Sidebar, { MobileHeader } from "@/components/Sidebar";
import Card from "@/components/ui/Card";
import BusinessFlow from "@/components/company/BusinessFlow";
import { LOCATION_LABELS } from "@/lib/locationLabels";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "doors", label: "Three doors" },
  { id: "marketplace", label: "Marketplace" },
  { id: "warehouse", label: "Warehouse" },
  { id: "partners", label: "Partners" },
] as const;

type TabId = (typeof TABS)[number]["id"];

function isTab(value: string): value is TabId {
  return TABS.some((tab) => tab.id === value);
}

export default function CompanyPage() {
  const [tab, setTab] = useState<TabId>("overview");

  useEffect(() => {
    const fromHash = window.location.hash.replace("#", "");
    if (isTab(fromHash)) setTab(fromHash);
  }, []);

  function go(id: TabId) {
    setTab(id);
    window.history.replaceState(null, "", `#${id}`);
  }

  return (
    <Protected>
      <div className="flex h-screen theme-bg">
        <Sidebar />
        <main className="flex-1 overflow-y-auto">
          <MobileHeader />
          <header className="sticky top-0 z-10 backdrop-blur-sm border-b theme-border-secondary px-4 sm:px-8 py-3 sm:py-4 bg-[var(--surface-primary)]/80">
            <h1 className="text-xl sm:text-2xl font-bold theme-text-primary">Company</h1>
            <p className="text-xs sm:text-sm mt-0.5 theme-text-tertiary">
              How Import Export Tire makes money. One business: buy tires, sell tires.
            </p>
            <div className="mt-3 flex gap-1 overflow-x-auto pb-1">
              {TABS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => go(item.id)}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
                    tab === item.id
                      ? "bg-[var(--accent-primary)] text-white"
                      : "theme-text-secondary hover:bg-[var(--surface-secondary)]"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </header>

          <div className="px-4 sm:px-6 lg:px-8 py-6 space-y-5 max-w-4xl">
            {tab === "overview" ? <Overview go={go} /> : null}
            {tab === "doors" ? <Doors go={go} /> : null}
            {tab === "marketplace" ? <Marketplace /> : null}
            {tab === "warehouse" ? <Warehouse /> : null}
            {tab === "partners" ? <Partners /> : null}
          </div>
        </main>
      </div>
    </Protected>
  );
}

function Overview({ go }: { go: (id: TabId) => void }) {
  return (
    <>
      <Card>
        <p className="text-sm theme-text-secondary leading-relaxed">
          Import Export Tire is a tire company. We buy product, park it in our buildings, and sell it.
          The counter, Amazon, and Simple Tire are not separate businesses. They are different doors
          the same tire can leave through.
        </p>
      </Card>
      <Card>
        <h2 className="text-[17px] font-semibold theme-text-primary">The flow</h2>
        <p className="text-sm theme-text-secondary mt-1 mb-4">
          Buy on the left. Our shelves in the middle. Three ways out.
        </p>
        <BusinessFlow />
      </Card>
      <div className="grid gap-3 sm:grid-cols-3">
        <button type="button" onClick={() => go("doors")} className="text-left">
          <Card>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] theme-text-tertiary">Next</p>
            <p className="mt-1 font-semibold theme-text-primary">Three doors</p>
            <p className="mt-1 text-sm theme-text-secondary">Marketplace, wholesale, retail — what actually differs.</p>
          </Card>
        </button>
        <button type="button" onClick={() => go("warehouse")} className="text-left">
          <Card>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] theme-text-tertiary">Ops</p>
            <p className="mt-1 font-semibold theme-text-primary">Warehouse</p>
            <p className="mt-1 text-sm theme-text-secondary">Receives and transfers are stock moving, not sales.</p>
          </Card>
        </button>
        <button type="button" onClick={() => go("partners")} className="text-left">
          <Card>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] theme-text-tertiary">Names</p>
            <p className="mt-1 font-semibold theme-text-primary">Partners</p>
            <p className="mt-1 text-sm theme-text-secondary">Redrum, AOT, North Gateway — who those people are.</p>
          </Card>
        </button>
      </div>
    </>
  );
}

function Doors({ go }: { go: (id: TabId) => void }) {
  return (
    <>
      <Card>
        <h2 className="text-[17px] font-semibold theme-text-primary">Who we sold to</h2>
        <p className="text-sm theme-text-secondary mt-2 leading-relaxed">
          Every sale is still “IET sold a tire.” The invoice name tells you which door.
        </p>
        <div className="mt-4 overflow-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-[0.06em] theme-text-tertiary">
                <th className="py-2 pr-3">Door</th>
                <th className="py-2 pr-3">Who paid IET</th>
                <th className="py-2">Who puts it on a car</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-t theme-border-secondary">
                <td className="py-2 pr-3 font-medium">Marketplace</td>
                <td className="py-2 pr-3">Amazon, Walmart, or eBay (they already took a fee)</td>
                <td className="py-2">The shopper on that website</td>
              </tr>
              <tr className="border-t theme-border-secondary">
                <td className="py-2 pr-3 font-medium">Wholesale</td>
                <td className="py-2 pr-3">Simple, Priority, Tire Agent, a shop like Berlin</td>
                <td className="py-2">Their customer, not ours</td>
              </tr>
              <tr className="border-t theme-border-secondary">
                <td className="py-2 pr-3 font-medium">Retail</td>
                <td className="py-2 pr-3">The person at the counter</td>
                <td className="py-2">That same person</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Card>
      <Card>
        <p className="text-sm theme-text-secondary leading-relaxed">
          Buying from Hankook or American Tire is not a fourth door. That is how the shelf gets filled.
          Who runs a counter is operations. The sale is still retail.
        </p>
        <button
          type="button"
          onClick={() => go("marketplace")}
          className="mt-3 text-sm font-medium text-[var(--accent-primary)]"
        >
          Marketplace is what Marketplace Profit tracks →
        </button>
      </Card>
    </>
  );
}

function Marketplace() {
  return (
    <>
      <Card>
        <h2 className="text-[17px] font-semibold theme-text-primary">We are the seller. They are the mall.</h2>
        <p className="text-sm theme-text-secondary mt-2 leading-relaxed">
          IET lists a tire on Amazon, Walmart, or eBay. The site shows it. A shopper pays them. They
          keep a cut (about 10–12%) and deposit the rest. We pick from our own warehouse and ship FedEx
          to the shopper’s house. We never invoice that person — JMK’s customer is Amazon, Walmart, or eBay.
        </p>
      </Card>
      <Card>
        <h2 className="text-[17px] font-semibold theme-text-primary">The three accounts</h2>
        <ul className="mt-3 space-y-2 text-sm theme-text-secondary">
          <li>
            <span className="font-medium theme-text-primary">Amazon 3168</span> — Accounting recs the seller
            settlement. Biggest of the three.
          </li>
          <li>
            <span className="font-medium theme-text-primary">Walmart 3671</span> — same process, smaller
            file. Commission is about 10% of the JMK invoice.
          </li>
          <li>
            <span className="font-medium theme-text-primary">eBay 1119</span> — Philippines usually recs it.
            Listing fees on top of the order cut. Those fees still land in Accounting’s rec files. Low volume.
          </li>
        </ul>
        <p className="mt-3 text-sm theme-text-secondary">
          Simple Tire, Priority, and Tire Agent are also online. They are wholesale, not marketplace.
          We sell to them. They sell to the shopper. No Amazon-style fee file.
        </p>
      </Card>
      <Card>
        <p className="text-sm theme-text-secondary leading-relaxed">
          Marketplace Profit joins the JMK sale (sell and cost), FedEx shipping, Accounting’s fee rec, and paid
          FedEx claims. That is only this door.
        </p>
        <Link href="/tools/tire-profit" className="mt-3 inline-block text-sm font-medium text-[var(--accent-primary)]">
          Open Marketplace Profit →
        </Link>
      </Card>
    </>
  );
}

function Warehouse() {
  const locations = Object.entries(LOCATION_LABELS);
  return (
    <>
      <Card>
        <h2 className="text-[17px] font-semibold theme-text-primary">Stock moving is not a sale</h2>
        <p className="text-sm theme-text-secondary mt-2 leading-relaxed">
          JMK writes a row whenever a tire moves. Most of those rows are not “we sold this.” They are
          the warehouse doing its job.
        </p>
        <div className="mt-4 overflow-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-[0.06em] theme-text-tertiary">
                <th className="py-2 pr-3">Code</th>
                <th className="py-2">What happened</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-t theme-border-secondary">
                <td className="py-2 pr-3 font-mono">Sld</td>
                <td className="py-2">Sold. A customer (any door) bought it.</td>
              </tr>
              <tr className="border-t theme-border-secondary">
                <td className="py-2 pr-3 font-mono">Adj/RS</td>
                <td className="py-2">Return or adjustment of a sale. Still attached to that customer.</td>
              </tr>
              <tr className="border-t theme-border-secondary">
                <td className="py-2 pr-3 font-mono">ReS</td>
                <td className="py-2">Receive. Stock showed up from a vendor or partner. Sell price is $0.</td>
              </tr>
              <tr className="border-t theme-border-secondary">
                <td className="py-2 pr-3 font-mono">TrO / TrI</td>
                <td className="py-2">Transfer out / in. We moved our own tires between buildings.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Card>
      <Card>
        <h2 className="text-[17px] font-semibold theme-text-primary">Buildings</h2>
        <p className="text-sm theme-text-secondary mt-1 mb-3">JMK location codes.</p>
        <ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2 text-sm">
          {locations.map(([code, name]) => (
            <li key={code} className="flex justify-between gap-3 border-b theme-border-secondary py-1">
              <span className="font-mono theme-text-primary">{code}</span>
              <span className="theme-text-secondary">{name}</span>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}

function Partners() {
  return (
    <>
      <Card>
        <p className="text-sm theme-text-secondary leading-relaxed">
          These names show up on warehouse rows. They are companies IET trades stock with, not
          marketplaces and not shoppers.
        </p>
      </Card>
      <Card>
        <h2 className="text-[17px] font-semibold theme-text-primary">Redrum</h2>
        <p className="text-sm theme-text-secondary mt-2 leading-relaxed">
          A wholesale / consignment partner. Tires move both ways: they send us a lot of stock (JMK
          books that as a receive, which can look like a “return”), and they also buy from us in large
          invoices. Trading partner, not Amazon.
        </p>
      </Card>
      <Card>
        <h2 className="text-[17px] font-semibold theme-text-primary">AOT</h2>
        <p className="text-sm theme-text-secondary mt-2 leading-relaxed">
          House / partner tied to Everson (R10). People in IECentral are even coded as R10 – AOT.
          Inbound from them is stock, not a customer bringing a tire back.
        </p>
      </Card>
      <Card>
        <h2 className="text-[17px] font-semibold theme-text-primary">North Gateway</h2>
        <p className="text-sm theme-text-secondary mt-2 leading-relaxed">
          A supplier/partner. The report often chops the name to NORTH GATEWA. Same idea as American
          Tire Distributors or TireHub: when their tires arrive, that is a receive, not a sale.
        </p>
      </Card>
    </>
  );
}
