/**
 * Tabular counts for Tag: pad digits so "here" / "kinds" line up.
 * Caps at 4 characters (9,999).
 */

export type QtyLayout = {
  qtyCh: number;
  slackCh: number;
};

type CountedKind = {
  hereBySite: Record<string, number>;
  countTotal: number;
};

export function qtyLayoutFor(
  groups: Array<{ items: CountedKind[] }>,
  siteId: string,
): QtyLayout {
  let max = 1;
  let minRight = Infinity;
  for (const group of groups) {
    let here = 0;
    minRight = Math.min(minRight, group.items.length);
    for (const item of group.items) {
      const atSite = item.hereBySite[siteId] ?? 0;
      here += atSite;
      max = Math.max(max, atSite, item.countTotal);
      minRight = Math.min(minRight, item.countTotal);
    }
    max = Math.max(max, here, group.items.length);
  }
  const qtyCh = Math.min(4, String(Math.trunc(max)).length);
  const minRightDigits = Number.isFinite(minRight)
    ? String(Math.trunc(Math.max(0, minRight))).length
    : 1;
  return { qtyCh, slackCh: Math.max(0, qtyCh - minRightDigits) };
}
