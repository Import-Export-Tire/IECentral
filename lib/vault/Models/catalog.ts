import { LOCATION_LABELS } from "../../locationLabels";
import {
  SITE_DESK_COUNTS,
  catalogKind,
  computerKind,
  deskCountForSite,
  deskSlotTitle,
  isDeskKind,
  maxFilledDesk,
} from "./siteDesks";

export type VaultPlacement = "card" | "repeatable" | "site";

export type VaultCatalogItem = {
  kind: string;
  label: string;
  url?: string;
  placement: VaultPlacement;
  /** If set, only these site codes get a cell. */
  sites?: string[];
  /** Basic users do not see this slot. Vault admins do. */
  adminOnly?: boolean;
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
  ...(extra?.adminOnly ? { adminOnly: true } : {}),
});

const site = (
  kind: string,
  label: string,
  sites?: string[],
  extra?: Partial<VaultCatalogItem>,
): VaultCatalogItem => ({
  kind,
  label,
  placement: "site",
  sites,
  ...(extra?.adminOnly ? { adminOnly: true } : {}),
});

export const DEFAULT_SECTIONS: VaultCatalogSection[] = [
  {
    id: "portals",
    title: "Selling & office",
    hint: "Marketplaces, shipping, and office websites.",
    items: [
      portal("walmart", "Walmart supplier", "https://seller.walmart.com"),
      portal("amazon", "Amazon seller", "https://sellercentral.amazon.com"),
      portal("ebay", "eBay seller", "https://www.ebay.com/sh/landing"),
      portal("simple-tire", "Simple Tire"),
      portal("fedex-billing", "FedEx Billing Online", "https://www.fedex.com/billingonline"),
    ],
  },
  {
    id: "company",
    title: "IT & hosting",
    hint: "Portals, API keys, and developer accounts.",
    items: [
      company("scanner-mdm", "Scanner / MDM admin", { adminOnly: true }),
      company("jmk", "JMK / ZTerm"),
      company("godaddy", "GoDaddy / DNS", { adminOnly: true }),
      company("unifi", "UniFi console", { adminOnly: true }),
      company("comcast", "Comcast business", { url: "https://business.comcast.com" }),
      company("github", "GitHub", { adminOnly: true }),
      company("netlify", "Netlify", { adminOnly: true }),
      company("vercel", "Vercel", { adminOnly: true }),
      company("convex", "Convex", { adminOnly: true }),
      company("aws", "AWS", { adminOnly: true }),
      company("mailbox", "Shared mailbox", { placement: "repeatable" }),
      company("vendor", "Vendor support", { placement: "repeatable" }),
    ],
  },
  {
    id: "sites",
    title: "Locations",
    hint: "Wi-Fi, doors, cameras, and computers at each location.",
    items: [
      site("computer", "Site computer"),
      site("computer-it", "IT PC", ["HQ"], { adminOnly: true }),
      site("wifi", "Wi-Fi"),
      site("door", "Door / alarm / gate"),
      site("camera", "Camera / NVR"),
    ],
  },
];

const SECTION_COPY: Record<string, Pick<VaultCatalogSection, "title" | "hint">> = Object.fromEntries(
  DEFAULT_SECTIONS.map((section) => [section.id, { title: section.title, hint: section.hint }]),
);

const RETIRED_CATALOG_KINDS = new Set([
  "atd",
  "quickbooks",
  "adp",
  "microsoft365",
  "indeed",
  "tiretrack",
  "ie-price",
]);

function defaultSectionForKind(): Map<string, string> {
  const home = new Map<string, string>();
  for (const section of DEFAULT_SECTIONS) {
    for (const item of section.items) home.set(item.kind, section.id);
  }
  return home;
}

function alignDefaultItems(sections: VaultCatalogSection[]): VaultCatalogSection[] {
  const home = defaultSectionForKind();
  const moved: VaultCatalogItem[] = [];
  const trimmed = sections.map((section) => {
    const key = section.key || section.id;
    return {
      ...section,
      items: section.items.filter((item) => {
        const want = home.get(item.kind);
        if (want && want !== key && want !== section.id) {
          moved.push(item);
          return false;
        }
        return true;
      }),
    };
  });
  if (moved.length === 0) return trimmed;
  return trimmed.map((section) => {
    const key = section.key || section.id;
    const incoming = moved.filter((item) => home.get(item.kind) === key || home.get(item.kind) === section.id);
    if (incoming.length === 0) return section;
    const order = DEFAULT_SECTIONS.find((row) => row.id === key || row.id === section.id)?.items ?? [];
    const items = [...section.items];
    for (const extra of incoming) {
      if (items.some((row) => row.kind === extra.kind)) continue;
      const wantIndex = order.findIndex((row) => row.kind === extra.kind);
      let insertAt = items.length;
      if (wantIndex >= 0) {
        for (let i = 0; i < items.length; i++) {
          const here = order.findIndex((row) => row.kind === items[i].kind);
          if (here > wantIndex) {
            insertAt = i;
            break;
          }
        }
      }
      items.splice(insertAt, 0, extra);
    }
    return { ...section, items };
  });
}

const ADMIN_ONLY_KINDS = new Set(
  DEFAULT_SECTIONS.flatMap((section) => section.items.filter((item) => item.adminOnly).map((item) => item.kind)),
);

export function catalogOf(sections?: VaultCatalogSection[] | null): VaultCatalogSection[] {
  const rows = sections && sections.length > 0 ? sections : DEFAULT_SECTIONS;
  return alignDefaultItems(rows).map((section) => {
    const key = section.key || section.id;
    const copy = SECTION_COPY[key] || SECTION_COPY[section.id];
    return {
      ...section,
      key,
      ...(copy ? { title: copy.title, hint: copy.hint } : {}),
      items: (section.items ?? [])
        .filter((item) => !RETIRED_CATALOG_KINDS.has(item.kind))
        .map((item) => (ADMIN_ONLY_KINDS.has(item.kind) ? { ...item, adminOnly: true } : item)),
    };
  });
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
  const want = catalogKind(kind);
  return sections.find((section) => section.items.some((item) => item.kind === kind || item.kind === want));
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
  const title =
    site.label === site.code ? `${site.code} · ${item.label}` : `${site.code} ${site.label} · ${item.label}`;
  return { title, label: item.label };
}

function deskSlotsForItem(item: VaultCatalogItem, site: VaultSite, count: number): VaultSlot[] {
  const n = Math.max(1, count);
  return Array.from({ length: n }, (_, offset) => {
    const index = offset + 1;
    const named = deskSlotTitle(site, index);
    return {
      kind: computerKind(index),
      label: named.label,
      title: named.title,
      url: item.url,
      site: site.code,
      siteLabel: site.label,
      placement: "site" as const,
    };
  });
}

export function itemSlots(item: VaultCatalogItem, desks?: Record<string, number>): VaultSlot[] {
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
  if (item.kind === "computer") {
    return sites.flatMap((site) =>
      deskSlotsForItem(item, site, desks?.[site.code] ?? SITE_DESK_COUNTS[site.code] ?? 4),
    );
  }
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
    .flatMap((item) => itemSlots(item));
}

export function siteKinds(sections: VaultCatalogSection[] = DEFAULT_SECTIONS): VaultCatalogItem[] {
  return allItems(sections).filter((item) => item.placement === "site");
}

export function siteSlots(sections: VaultCatalogSection[] = DEFAULT_SECTIONS): VaultSlot[] {
  return siteKinds(sections).flatMap((item) => itemSlots(item));
}

export function slotsForSite(items: VaultCatalogItem[], siteCode: string, deskCount?: number): VaultSlot[] {
  const desks = deskCount != null ? { [siteCode]: deskCount } : undefined;
  return items.flatMap((item) => itemSlots(item, desks)).filter((slot) => slot.site === siteCode);
}

export function siteHeading(site: VaultSite): string {
  return site.label === site.code ? site.code : `${site.code} · ${site.label}`;
}

export function allSlots(sections: VaultCatalogSection[] = DEFAULT_SECTIONS): VaultSlot[] {
  return allItems(sections).flatMap((item) => itemSlots(item));
}

export function kindById(
  kind: string,
  sections: VaultCatalogSection[] = DEFAULT_SECTIONS,
): VaultCatalogItem | undefined {
  const want = catalogKind(kind);
  return allItems(sections).find((row) => row.kind === kind || row.kind === want);
}

export function slotHint(kind?: string, sections?: VaultCatalogSection[]): string {
  if (isDeskKind(kind) || kind === "computer-it") return "Windows login for that site computer.";
  const def = kind ? kindById(kind, sections) : undefined;
  if (!def) return "";
  if (def.kind === "door" || /door|alarm|gate/i.test(def.label)) {
    return "Password is the door PIN. Put alarm and gate codes in notes.";
  }
  if (def.kind === "wifi" || /wi-?fi/i.test(def.label)) {
    return "Username can be the network name. Password is the Wi-Fi key.";
  }
  if (def.kind === "computer" || def.kind === "computer-it" || /pc|computer/i.test(def.label)) {
    return "Windows login for that site computer.";
  }
  return "";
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

export function matchesCatalogQuery(hay: string, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return hay.toLowerCase().includes(needle);
}

export function slotMatchesQuery(
  slot: VaultSlot,
  login: { title?: string; username?: string; url?: string } | undefined,
  query: string,
): boolean {
  return matchesCatalogQuery(
    [slot.label, slot.title, slot.kind, slot.site, slot.siteLabel, login?.title, login?.url]
      .filter(Boolean)
      .join(" "),
    query,
  );
}

export function siteMatchesQuery<T extends CatalogLogin & { title?: string; username?: string; url?: string }>(
  site: VaultSite,
  items: VaultCatalogItem[],
  logins: T[],
  query: string,
  desks?: Record<string, number>,
): boolean {
  if (matchesCatalogQuery(`${site.code} ${site.label}`, query)) return true;
  const count = desks?.[site.code] ?? deskCountForSite(site.code, { filled: maxFilledDesk(logins, site.code) });
  return slotsForSite(items, site.code, count).some((slot) => slotMatchesQuery(slot, matchSlot(slot, logins), query));
}

export function sectionMatchesQuery<T extends CatalogLogin & { title?: string; username?: string; url?: string }>(
  section: VaultCatalogSection,
  logins: T[],
  sites: VaultSite[],
  query: string,
  desks?: Record<string, number>,
): boolean {
  if (matchesCatalogQuery(`${section.title} ${section.hint}`, query)) return true;
  return section.items.some((item) => {
    if (item.placement === "repeatable") {
      if (matchesCatalogQuery(item.label, query)) return true;
      return matchRepeatable(item.kind, logins).some((login) =>
        slotMatchesQuery(itemSlots(item)[0], login, query),
      );
    }
    if (item.placement === "site") {
      return sites.some((site) => siteMatchesQuery(site, section.items, logins, query, desks));
    }
    const slot = itemSlots(item)[0];
    return slotMatchesQuery(slot, matchSlot(slot, logins), query);
  });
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
    if (keys.has(slotKey(login.kind, login.site))) return false;
    if (isDeskKind(login.kind) && login.site && VAULT_SITES.some((site) => site.code === login.site)) return false;
    return true;
  });
}
