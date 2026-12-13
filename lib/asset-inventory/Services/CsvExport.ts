import { siteLabel, type Asset } from "../Models/Register";

const COLUMNS = ["type", "status", "site", "manufacturer", "model", "serial", "description", "notes"] as const;

function csvCell(value: unknown): string {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

export function inventoryCsv(rows: Array<Asset & { notes?: string }>): string {
  const lines = [COLUMNS.join(",")];
  for (const asset of rows) {
    lines.push([
      asset.assetType,
      asset.status,
      siteLabel(asset.locationId),
      asset.manufacturer ?? "",
      asset.model ?? "",
      asset.serialNumber ?? "",
      asset.description ?? "",
      asset.notes ?? "",
    ].map(csvCell).join(","));
  }
  return lines.join("\n");
}

export function downloadUtf8File(filename: string, body: string, mime: string): void {
  const blob = new Blob([body], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function downloadInventoryCsv(rows: Array<Asset & { notes?: string }>): void {
  downloadUtf8File("iet-asset-inventory.csv", inventoryCsv(rows), "text/csv;charset=utf-8");
}
