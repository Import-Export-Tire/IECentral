function Node({
  title,
  detail,
  tone = "default",
}: {
  title: string;
  detail: string;
  tone?: "default" | "in" | "core" | "market" | "wholesale" | "retail";
}) {
  const toneClass =
    tone === "in"
      ? "border-[var(--border-secondary)] bg-[var(--surface-secondary)]"
      : tone === "core"
        ? "border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/10"
        : tone === "market"
          ? "border-cyan-500/40 bg-cyan-500/10"
          : tone === "wholesale"
            ? "border-amber-500/40 bg-amber-500/10"
            : tone === "retail"
              ? "border-emerald-500/40 bg-emerald-500/10"
              : "theme-card";
  return (
    <div className={`rounded-2xl border px-4 py-3 text-center min-w-[9.5rem] flex-1 ${toneClass}`}>
      <p className="text-sm font-semibold theme-text-primary">{title}</p>
      <p className="mt-1 text-xs theme-text-secondary leading-snug">{detail}</p>
    </div>
  );
}

function Arrow({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center py-1">
      <p className="text-[11px] font-medium uppercase tracking-[0.08em] theme-text-tertiary">{label}</p>
      <span className="text-lg leading-none theme-text-tertiary" aria-hidden>
        ↓
      </span>
    </div>
  );
}

export default function BusinessFlow() {
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap justify-center gap-3">
        <Node title="Manufacturers" detail="Hankook, Atturo, and other brands" tone="in" />
        <Node title="Distributors" detail="American Tire, TireHub, North Gateway" tone="in" />
      </div>
      <Arrow label="IET buys · stock arrives" />
      <div className="flex justify-center">
        <Node
          title="Import Export Tire"
          detail="Tires sit in our warehouses and stores. We own them until they leave through a sale."
          tone="core"
        />
      </div>
      <Arrow label="Same tire, three doors out" />
      <div className="grid gap-3 sm:grid-cols-3">
        <Node
          title="Marketplace"
          detail="Shopper buys on Amazon, Walmart, or eBay. We ship. They take a cut."
          tone="market"
        />
        <Node
          title="Wholesale"
          detail="Simple, Priority, Tire Agent buy from us and sell to their shopper."
          tone="wholesale"
        />
        <Node
          title="Retail"
          detail="Someone buys at an IET counter. The counter is one door, not a second company."
          tone="retail"
        />
      </div>
    </div>
  );
}
