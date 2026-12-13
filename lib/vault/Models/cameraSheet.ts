import { itemSlots, kindById } from "./catalog";

type CameraSheetSite = {
  siteCode: string;
  place: string;
  system: string;
  ip: string;
  username: string;
  password: string;
  notes: string;
};

/** Eight-site meeting sheet from iet-camera-systems.netlify.app. HQ and FL-08 stay out. */
const SHEET: CameraSheetSite[] = [
  {
    siteCode: "W07",
    place: "Warehouse",
    system: "",
    ip: "",
    username: "",
    password: "",
    notes: "Not mentioned in Cass’s notes. Do not guess the system.",
  },
  {
    siteCode: "W08",
    place: "Warehouse",
    system: "Hikvision / Guarding Vision",
    ip: "",
    username: "admin",
    password: "Import400",
    notes: "Uses Hikvision / Guarding Vision. Login is different from retail.",
  },
  {
    siteCode: "W09",
    place: "Warehouse",
    system: "Hikvision / Guarding Vision",
    ip: "",
    username: "",
    password: "",
    notes: "Hikvision / Guarding Vision. Direct connection; information is separate. From Terry’s QR code.",
  },
  {
    siteCode: "R10",
    place: "Warehouse",
    system: "Hikvision / Guarding Vision",
    ip: "",
    username: "",
    password: "",
    notes: "Hikvision / Guarding Vision. Direct connection; information is separate. From Terry’s QR code. R10 is the Everson warehouse.",
  },
  {
    siteCode: "R20",
    place: "Belle Vernon · retail",
    system: "",
    ip: "",
    username: "admin",
    password: "citizens1",
    notes: "Cass: Esseys is a different camera setup. Retail logins are normally the same as the other stores.",
  },
  {
    siteCode: "R25",
    place: "Export · retail",
    system: "",
    ip: "",
    username: "admin",
    password: "citizens1",
    notes: "Export is being upgraded. Retail logins are normally the same as the other stores.",
  },
  {
    siteCode: "R30",
    place: "Jeannette · retail",
    system: "Hikvision / Guarding Vision",
    ip: "",
    username: "admin",
    password: "citizens1",
    notes: "Hikvision / Guarding Vision. Kicked off, then came back during Cass’s meeting; reason unknown.",
  },
  {
    siteCode: "R35",
    place: "Mt Pleasant · retail",
    system: "",
    ip: "",
    username: "admin",
    password: "citizens1",
    notes: "Tried Guarding Vision; it was not connected. Retail logins are normally the same as the other stores.",
  },
];

export type CameraVaultRow = {
  title: string;
  username: string;
  url: string;
  password: string;
  notes: string;
  system: string;
  kind: "camera";
  site: string;
};

function notesOf(site: CameraSheetSite): string {
  return [
    site.place.trim(),
    site.system.trim() ? `System: ${site.system.trim()}` : "",
    site.notes.trim(),
  ]
    .filter(Boolean)
    .join("\n");
}

function toRow(
  site: CameraSheetSite,
  slot: { title: string; site?: string },
): CameraVaultRow {
  return {
    title: slot.title,
    username: site.username.trim(),
    url: site.ip.trim() ? `http://${site.ip.trim()}` : "",
    password: site.password.trim(),
    notes: notesOf(site),
    system: site.system.trim(),
    kind: "camera",
    site: site.siteCode,
  };
}

function cameraSlots() {
  const item = kindById("camera");
  return item ? itemSlots(item) : [];
}

/** Every camera-sheet site that has a Camera / NVR slot, including ones with no password yet. */
export function cameraSheetRows(): CameraVaultRow[] {
  const slots = cameraSlots();
  const rows: CameraVaultRow[] = [];
  for (const site of SHEET) {
    const slot = slots.find((row) => row.site === site.siteCode);
    if (!slot) continue;
    rows.push(toRow(site, slot));
  }
  return rows;
}

export function cameraRowForSite(siteCode: string): CameraVaultRow | undefined {
  return cameraSheetRows().find((row) => row.site === siteCode);
}

/** Rows that `vault.create` can save today (password required on production). */
export function cameraVaultRows(): CameraVaultRow[] {
  return cameraSheetRows().filter((row) => row.password.length > 0);
}

export function cameraRowsToSeed(existing: { kind?: string; site?: string }[]): CameraVaultRow[] {
  const have = new Set(
    existing.filter((row) => row.kind === "camera" && row.site).map((row) => row.site as string),
  );
  return cameraVaultRows().filter((row) => !have.has(row.site));
}
