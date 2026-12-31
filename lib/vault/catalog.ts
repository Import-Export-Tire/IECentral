import { LOCATION_LABELS } from "../locationLabels";

export type VaultPlacement = "card" | "repeatable" | "site";

export type VaultCatalogItem = {
  kind: string;
  label: string;
  url?: string;
  placement: VaultPlacement;
  /** If set, only these site codes get a cell. */
  sites?: string[];
};

export type VaultCatalogSection = {
  id: string;
  /** Stable id for grants. seedKey when saved, otherwise id. */
  key?: string;
  title: string;
  hint: string;
  items: VaultCatalogItem[];
};

export type VaultSite = {
  code: string;
  label: string;
};

export type VaultSlot = {
  kind: string;
  label: string;
  title: string;
  url?: string;
  site?: string;
  siteLabel?: string;
  repeatable?: boolean;
  placement: VaultPlacement;
};

export const VAULT_SITES: VaultSite[] = [
  { code: "HQ", label: "HQ" },
  { code: "W07", label: LOCATION_LABELS.W07 },
  { code: "W08", label: LOCATION_LABELS.W08 },
  { code: "W09", label: LOCATION_LABELS.W09 },
  { code: "R10", label: LOCATION_LABELS.R10 },
  { code: "R20", label: LOCATION_LABELS.R20 },
  { code: "R25", label: LOCATION_LABELS.R25 },
  { code: "R30", label: LOCATION_LABELS.R30 },
  { code: "R35", label: LOCATION_LABELS.R35 },
];

const portal = (kind: string, label: string, url?: string): VaultCatalogItem => ({
  kind,
  label,
  url,
  placement: "card",
});

const company = (kind: string, label: string, extra?: Partial<VaultCatalogItem>): VaultCatalogItem => ({
  kind,
  label,
  placement: extra?.placement ?? "card",
  url: extra?.url,
  sites: extra?.sites,
});

const site = (kind: string, label: string, sites?: string[]): VaultCatalogItem => ({
  kind,
  label,
  placement: "site",
  sites,
});

export const DEFAULT_SECTIONS: VaultCatalogSection[] = [
  {
    id: "portals",
    title: "Portals",
    hint: "Company seller and office logins. Empty means nobody has saved it yet.",
    items: [
      portal("walmart", "Walmart supplier", "https://seller.walmart.com"),
      portal("amazon", "Amazon seller", "https://sellercentral.amazon.com"),
      portal("ebay", "eBay seller", "https://www.ebay.com/sh/landing"),
      portal("simple-tire", "Simple Tire"),
      portal("atd", "ATD / dealer"),
      portal("fedex-billing", "FedEx Billing Online", "https://www.fedex.com/billingonline"),
      portal("quickbooks", "QuickBooks"),
      portal("adp", "ADP / payroll"),
      portal("tiretrack", "TireTrack Admin", "https://tiretrack-admin.vercel.app"),
      portal("ie-price", "IE Price System", "http://34.228.222.11/classic"),
      portal("microsoft365", "Microsoft 365 / Outlook", "https://outlook.office.com"),
      portal("comcast", "Comcast business", "https://business.comcast.com"),
      portal("unifi", "UniFi console"),
      portal("indeed", "Indeed / hiring"),
    ],
  },
  {
    id: "company",
    title: "Company systems",
    hint: "Shared IT accounts. Printers stay on Scanner Fleet, not here.",
    items: [
      company("scanner-mdm", "Scanner / MDM admin"),
      company("jmk", "JMK / ZTerm"),
      company("godaddy", "GoDaddy / DNS"),
      company("github", "GitHub"),
      company("netlify", "Netlify"),
      company("vercel", "Vercel"),
      company("convex", "Convex"),
      company("aws", "AWS"),
      company("mailbox", "Shared mailbox", { placement: "repeatable" }),
      company("vendor", "Vendor support", { placement: "repeatable" }),
    ],
  },
  {
    id: "sites",
    title: "Sites",
    hint: "",
    items: [
      site("computer", "Site computer"),
      site("computer-it", "IT PC", ["HQ"]),
      site("wifi", "Wi-Fi"),
      site("door", "Door / alarm / gate"),
      site("camera", "Camera / NVR"),
    ],
  },
];

export function catalogOf(sections?: VaultCatalogSection[] | null): VaultCatalogSection[] {
  const rows = sections && sections.length > 0 ? sections : DEFAULT_SECTIONS;
  return rows.map((section) => ({ ...section, key: section.key || section.id }));
}

export function sectionKey(section: Pick<VaultCatalogSection, "id" | "key">): string {
  return section.key || section.id;
}

export function isSitesSection(section: VaultCatalogSection): boolean {
  return section.items.some((item) => item.placement === "site");
}

export function sectionForKind(
  kind: string,
  sections: VaultCatalogSection[] = DEFAULT_SECTIONS,
): VaultCatalogSection | undefined {
  return sections.find((section) => section.items.some((item) => item.kind === kind));
}

export function allItems(sections: VaultCatalogSection[] = DEFAULT_SECTIONS): VaultCatalogItem[] {
  return sections.flatMap((section) => section.items);
}

export function slotKey(kind: string, site?: string): string {
  return `${kind}|${site || ""}`;
}

export function kindSlug(label: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  const base = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "item";
  let kind = base;
  let n = 2;
  while (used.has(kind)) {
    kind = `${base}-${n++}`;
  }
  return kind;
}

function siteTitle(item: VaultCatalogItem, site: VaultSite): { title: string; label: string } {
  const hqOffice = item.kind === "computer" && site.code === "HQ";
  if (hqOffice) return { title: "HQ · Front office PC", label: "Front office PC" };
  const title =
    site.label === site.code ? `${site.code} · ${item.label}` : `${site.code} ${site.label} · ${item.label}`;
  return { title, label: item.label };
}

export function itemSlots(item: VaultCatalogItem): VaultSlot[] {
  if (item.placement !== "site") {
    return [
      {
        kind: item.kind,
        label: item.label,
        title: item.label,
        url: item.url,
        repeatable: item.placement === "repeatable",
        placement: item.placement,
      },
    ];
  }
  const sites = item.sites ? VAULT_SITES.filter((site) => item.sites?.includes(site.code)) : VAULT_SITES;
  return sites.map((site) => {
    const named = siteTitle(item, site);
    return {
      kind: item.kind,
      label: named.label,
      title: named.title,
      url: item.url,
      site: site.code,
      siteLabel: site.label,
      placement: "site" as const,
    };
  });
}

export function companySlots(sections: VaultCatalogSection[] = DEFAULT_SECTIONS): VaultSlot[] {
  return allItems(sections)
    .filter((item) => item.placement !== "site")
    .flatMap(itemSlots);
}

export function siteKinds(sections: VaultCatalogSection[] = DEFAULT_SECTIONS): VaultCatalogItem[] {
  return allItems(sections).filter((item) => item.placement === "site");
}

export function siteSlots(sections: VaultCatalogSection[] = DEFAULT_SECTIONS): VaultSlot[] {
  return siteKinds(sections).flatMap(itemSlots);
}

export function slotsForSite(items: VaultCatalogItem[], siteCode: string): VaultSlot[] {
  return items.flatMap(itemSlots).filter((slot) => slot.site === siteCode);
}

export function siteHeading(site: VaultSite): string {
  return site.label === site.code ? site.code : `${site.code} · ${site.label}`;
}

export function allSlots(sections: VaultCatalogSection[] = DEFAULT_SECTIONS): VaultSlot[] {
  return allItems(sections).flatMap(itemSlots);
}

export function kindById(
  kind: string,
  sections: VaultCatalogSection[] = DEFAULT_SECTIONS,
): VaultCatalogItem | undefined {
  return allItems(sections).find((row) => row.kind === kind);
}

type CatalogLogin = {
  kind?: string;
  site?: string;
};

export function matchSlot<T extends CatalogLogin>(slot: VaultSlot, logins: T[]): T | undefined {
  if (slot.repeatable) return undefined;
  const key = slotKey(slot.kind, slot.site);
  return logins.find((login) => login.kind && slotKey(login.kind, login.site) === key);
}

export function matchRepeatable<T extends CatalogLogin>(kind: string, logins: T[]): T[] {
  return logins.filter((login) => login.kind === kind);
}

export function unmatchedLogins<T extends CatalogLogin>(
  logins: T[],
  sections: VaultCatalogSection[] = DEFAULT_SECTIONS,
): T[] {
  const keys = new Set(allSlots(sections).filter((slot) => !slot.repeatable).map((slot) => slotKey(slot.kind, slot.site)));
  const repeatable = new Set(allItems(sections).filter((item) => item.placement === "repeatable").map((item) => item.kind));
  return logins.filter((login) => {
    if (!login.kind) return true;
    if (repeatable.has(login.kind)) return false;
    return !keys.has(slotKey(login.kind, login.site));
  });
}
