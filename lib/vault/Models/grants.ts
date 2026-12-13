import {
  kindById,
  sectionForKind,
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
  opts?: { isAdmin: boolean; userId: string; grants: VaultGrant[] },
): VaultCatalogSection[] {
  if (opts?.isAdmin) return sections;
  return sections
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => !item.adminOnly),
    }))
    .filter((section) => section.items.length > 0);
}

export function canViewCatalogLogin(
  login: { kind?: string; site?: string },
  sections: VaultCatalogSection[],
  opts?: { isAdmin: boolean; userId: string; grants: VaultGrant[] },
): boolean {
  if (!login.kind) return false;
  if (!sectionForKind(login.kind, sections)) return false;
  const item = kindById(login.kind, sections);
  if (item?.adminOnly && !opts?.isAdmin) return false;
  return true;
}
