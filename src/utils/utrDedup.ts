import type { StoredDelegate } from '../types';

export function normalizeUtr(utr?: string | null): string {
  if (!utr) return '';
  const trimmed = utr.trim().toUpperCase();
  if (!trimmed || trimmed === 'N/A' || trimmed === 'NA' || trimmed === '-') return '';
  return trimmed;
}

/**
 * O(n) scan returning a Map of normalized UTR -> [delegateIds] for any UTR shared by >1 delegate.
 */
export function detectDuplicateUtrs(delegates: StoredDelegate[]): Map<string, string[]> {
  const byUtr = new Map<string, string[]>();
  for (const del of delegates) {
    const key = normalizeUtr(del.utrNumber);
    if (!key) continue;
    const list = byUtr.get(key);
    if (list) {
      list.push(del.delegateId);
    } else {
      byUtr.set(key, [del.delegateId]);
    }
  }

  const duplicates = new Map<string, string[]>();
  for (const [utr, ids] of byUtr.entries()) {
    if (ids.length > 1) {
      duplicates.set(utr, ids);
    }
  }
  return duplicates;
}
