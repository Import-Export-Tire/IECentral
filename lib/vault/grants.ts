import {
  isSitesSection,
  sectionForKind,
  sectionKey,
  type VaultCatalogSection,
} from "./catalog";

export type VaultGrant = {
  sectionKey: string;
  site?: string;
  userId: string;
  name: string;
  email: string;
};

export function wholeSectionKeys(grants: VaultGrant[], userId: string): Set<string> {
  return new Set(
    grants.filter((row) => row.userId === userId && !row.site).map((row) => row.sectionKey),
  );
}

export function grantedSiteCodes(grants: VaultGrant[], userId: string, sitesKey: string): Set<string> {
  return new Set(
    grants
      .filter((row) => row.userId === userId && row.sectionKey === sitesKey && row.site)
      .map((row) => row.site as string),
  );
}

export function peopleForSection(grants: VaultGrant[], key: string): VaultGrant[] {
  return grants
    .filter((row) => row.sectionKey === key && !row.site)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function peopleForSite(grants: VaultGrant[], key: string, site: string): VaultGrant[] {
  return grants
    .filter((row) => row.sectionKey === key && row.site === site)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function filterSectionsForViewer(
  sections: VaultCatalogSection[],
  opts: { isAdmin: boolean; userId: string; grants: VaultGrant[] },
): VaultCatalogSection[] {
  if (opts.isAdmin) return sections;
  const whole = wholeSectionKeys(opts.grants, opts.userId);
  const sitesSection = sections.find(isSitesSection);
  const sitesKey = sitesSection ? sectionKey(sitesSection) : "";
  const sites = grantedSiteCodes(opts.grants, opts.userId, sitesKey);
  return sections.filter((section) => {
    if (isSitesSection(section)) return sites.size > 0;
    return whole.has(sectionKey(section));
  });
}

export function canViewCatalogLogin(
  login: { kind?: string; site?: string },
  sections: VaultCatalogSection[],
  opts: { isAdmin: boolean; userId: string; grants: VaultGrant[] },
): boolean {
  if (!login.kind) return false;
  const section = sectionForKind(login.kind, sections);
  if (!section) return false;
  if (opts.isAdmin) return true;
  if (isSitesSection(section)) {
    if (!login.site) return false;
    return grantedSiteCodes(opts.grants, opts.userId, sectionKey(section)).has(login.site);
  }
  return wholeSectionKeys(opts.grants, opts.userId).has(sectionKey(section));
}
