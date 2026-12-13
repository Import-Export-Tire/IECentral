import { catalogKind } from "./siteDesks";

export type VaultAudience = "basic" | "admin" | "retired";

export type VaultJustification = {
  kind: string;
  label: string;
  section: string;
  audience: VaultAudience;
  whyInGeneral: string;
  whyAudience: string;
};

/**
 * Why each General slot exists, and who may see it.
 * Basic = everyone with Password Vault except None.
 * Admin = Connor, Cassady, Terry, or anyone a Vault admin sets to Admin.
 */
export const VAULT_JUSTIFICATIONS: VaultJustification[] = [
  {
    kind: "walmart",
    label: "Walmart supplier",
    section: "Selling & office",
    audience: "basic",
    whyInGeneral:
      "This is the company Seller Center, not one person's account. Warehouse and office people use it in the normal selling day.",
    whyAudience:
      "It is a storefront login, not cloud root or payroll. Keeping it Basic avoids a bottleneck every time someone needs to check an order.",
  },
  {
    kind: "amazon",
    label: "Amazon seller",
    section: "Selling & office",
    audience: "basic",
    whyInGeneral: "Same as Walmart: the company Seller Central, used across shipping and sales.",
    whyAudience: "Operational marketplace access. Blast radius is listings and orders, not AWS or bank wires.",
  },
  {
    kind: "ebay",
    label: "eBay seller",
    section: "Selling & office",
    audience: "basic",
    whyInGeneral: "Company eBay seller login for listings and orders.",
    whyAudience: "Same class as the other marketplaces. Basic is enough.",
  },
  {
    kind: "simple-tire",
    label: "Simple Tire",
    section: "Selling & office",
    audience: "basic",
    whyInGeneral: "B2B tire selling portal used in the office and warehouses.",
    whyAudience: "Sales operations, not infrastructure. Basic.",
  },
  {
    kind: "fedex-billing",
    label: "FedEx Billing Online",
    section: "Selling & office",
    audience: "basic",
    whyInGeneral: "Company freight billing. People who ship need invoices and pickup tools.",
    whyAudience:
      "This is a carrier portal, not the company bank. Office and warehouse staff already handle freight. Basic.",
  },
  {
    kind: "scanner-mdm",
    label: "Scanner / MDM admin",
    section: "IT & hosting",
    audience: "admin",
    whyInGeneral: "There is one company MDM for the gun fleet. It belongs on General, not in someone's Personal tab.",
    whyAudience:
      "This console can lock or wipe scanners. That is Admin-only even though the guns themselves are a warehouse tool.",
  },
  {
    kind: "jmk",
    label: "JMK / ZTerm",
    section: "IT & hosting",
    audience: "basic",
    whyInGeneral: "Warehouse terminal used on the floor. The password is a shared plant login.",
    whyAudience: "People running the warehouse need it during a shift. Not cloud admin. Basic.",
  },
  {
    kind: "godaddy",
    label: "GoDaddy / DNS",
    section: "IT & hosting",
    audience: "admin",
    whyInGeneral: "Company domains live here. One record, not a personal registrar account.",
    whyAudience: "DNS takeover takes email and websites down. Admin-only.",
  },
  {
    kind: "unifi",
    label: "UniFi console",
    section: "IT & hosting",
    audience: "admin",
    whyInGeneral: "Company network controller for the sites. Not a home Wi-Fi app.",
    whyAudience:
      "The console can change every switch and access point. Site Wi-Fi keys stay Basic; the controller is Admin-only.",
  },
  {
    kind: "comcast",
    label: "Comcast business",
    section: "IT & hosting",
    audience: "basic",
    whyInGeneral: "Business ISP account for outages and billing at the buildings.",
    whyAudience:
      "Office managers already call Comcast when the circuit dies. This is not the UniFi controller. Basic.",
  },
  {
    kind: "github",
    label: "GitHub",
    section: "IT & hosting",
    audience: "admin",
    whyInGeneral: "Company source and deploy keys. One org, not a personal hobby account.",
    whyAudience: "Source plus secrets. Admin-only.",
  },
  {
    kind: "netlify",
    label: "Netlify",
    section: "IT & hosting",
    audience: "admin",
    whyInGeneral: "Company hosting for some public sites.",
    whyAudience: "A deploy can replace a live site. Admin-only.",
  },
  {
    kind: "vercel",
    label: "Vercel",
    section: "IT & hosting",
    audience: "admin",
    whyInGeneral: "IECentral production hosting.",
    whyAudience: "A deploy replaces the live app. Admin-only.",
  },
  {
    kind: "convex",
    label: "Convex",
    section: "IT & hosting",
    audience: "admin",
    whyInGeneral: "IECentral live database and backend.",
    whyAudience: "This is production data. Admin-only.",
  },
  {
    kind: "aws",
    label: "AWS",
    section: "IT & hosting",
    audience: "admin",
    whyInGeneral: "Company cloud. The keys are not anyone's personal Amazon shopping login.",
    whyAudience:
      "Root-style cloud access. Everyone-Basic would mean any Vault user could open AWS. Admin-only.",
  },
  {
    kind: "mailbox",
    label: "Shared mailbox",
    section: "IT & hosting",
    audience: "basic",
    whyInGeneral: "Shared inboxes (info@, sales@, and the like) are company mail, not one person's Gmail.",
    whyAudience: "Office people already work those inboxes. Repeatable slots, Basic.",
  },
  {
    kind: "vendor",
    label: "Vendor support",
    section: "IT & hosting",
    audience: "basic",
    whyInGeneral: "Vendor portals the company shares. Repeatable because vendors come and go.",
    whyAudience: "Support tickets, not payroll or cloud. Basic.",
  },
  {
    kind: "computer",
    label: "Site computer",
    section: "Locations",
    audience: "basic",
    whyInGeneral:
      "Windows logins for the desks at each warehouse and store. Empty slots stay so a new PC has a place.",
    whyAudience:
      "Whoever sits at that desk needs the password. That is the point of General. Basic, per location.",
  },
  {
    kind: "computer-it",
    label: "IT PC",
    section: "Locations",
    audience: "admin",
    whyInGeneral: "The HQ IT workstation is still a company PC, so it lives on General under HQ.",
    whyAudience: "That box holds admin tools. Not a counter PC. Admin-only.",
  },
  {
    kind: "wifi",
    label: "Wi-Fi",
    section: "Locations",
    audience: "basic",
    whyInGeneral: "Each building has a network key people need on day one.",
    whyAudience:
      "Wi-Fi is company-wide on purpose. The UniFi console stays Admin; the SSID password stays Basic.",
  },
  {
    kind: "door",
    label: "Door / alarm / gate",
    section: "Locations",
    audience: "basic",
    whyInGeneral: "Staff have to open the building. PINs are per location, not personal.",
    whyAudience: "Warehouse and store people need the door. Alarm notes stay on that login. Basic.",
  },
  {
    kind: "camera",
    label: "Camera / NVR",
    section: "Locations",
    audience: "basic",
    whyInGeneral: "Each site's cameras are a company system. Managers look at the floor from that login.",
    whyAudience:
      "Site operations, not a national CCTV backbone. Basic for Vault users. Hide a person with None if they should not see cameras.",
  },
  {
    kind: "adp",
    label: "ADP",
    section: "Not in General",
    audience: "retired",
    whyInGeneral: "Payroll is not a General catalog slot.",
    whyAudience: "If ADP comes back it would be Admin-only. It is not in the catalog today.",
  },
  {
    kind: "quickbooks",
    label: "QuickBooks",
    section: "Not in General",
    audience: "retired",
    whyInGeneral: "Accounting is not on the General tab.",
    whyAudience: "Bank-adjacent. Left out of the catalog on purpose.",
  },
  {
    kind: "microsoft365",
    label: "Microsoft 365",
    section: "Not in General",
    audience: "retired",
    whyInGeneral: "Tenant admin is not a shared warehouse login.",
    whyAudience: "Left out of General. Too broad for everyone-Basic.",
  },
  {
    kind: "indeed",
    label: "Indeed",
    section: "Not in General",
    audience: "retired",
    whyInGeneral: "Hiring is not a floor password.",
    whyAudience: "Left out of the catalog.",
  },
  {
    kind: "atd",
    label: "ATD",
    section: "Not in General",
    audience: "retired",
    whyInGeneral: "Removed from the live catalog.",
    whyAudience: "Not shown in General.",
  },
  {
    kind: "tiretrack",
    label: "TireTrack",
    section: "Not in General",
    audience: "retired",
    whyInGeneral: "Removed from the live catalog.",
    whyAudience: "Not shown in General.",
  },
  {
    kind: "ie-price",
    label: "IE Price",
    section: "Not in General",
    audience: "retired",
    whyInGeneral: "Removed from the live catalog.",
    whyAudience: "Not shown in General.",
  },
];

const BY_KIND = new Map(VAULT_JUSTIFICATIONS.map((row) => [row.kind, row]));

export function justificationFor(kind?: string): VaultJustification | undefined {
  if (!kind) return undefined;
  return BY_KIND.get(kind) || BY_KIND.get(catalogKind(kind));
}
