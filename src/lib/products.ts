import type { OemContact } from './validation';

const CANONICAL_PRODUCT_MAP: Record<string, string> = {
  rack: 'Rack',
  racks: 'Rack',
  switch: 'Switch',
  switches: 'Switch',
  server: 'Servers',
  servers: 'Servers',
  storage: 'Storage Server',
  'storage server': 'Storage Server',
  'storage servers': 'Storage Server',
  workstation: 'Workstation',
  workstations: 'Workstation',
  ups: 'UPS',
  display: 'Display',
  displays: 'Display',
  camera: 'Camera',
  cameras: 'Camera',
  'cyber security': 'Cyber Security',
  cybersecurity: 'Cyber Security',
  'vms & va software': 'VMS & VA Software',
  'nms software': 'NMS Software',
  ac: 'AC',
  'ofc + cat6': 'OFC + Cat6',
  'ofc+cat6': 'OFC + Cat6',
  'hdpe duct': 'HDPE Duct',
  ccc: 'CCC',
  'access management': 'Access Management',
  firesafety: 'Fire Safety',
  'fire safety': 'Fire Safety',
};

function toTitleFallback(raw: string): string {
  return raw
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

/**
 * Normalizes a raw product string into one or more canonical product names so
 * matching products are gathered together (case-insensitive, singular/plural,
 * and compound "+" entries like "Workstation+Storage+servers").
 */
export function extractProductGroups(rawProduct: string): string[] {
  const cleaned = rawProduct.trim().replace(/\s+/g, ' ');
  if (!cleaned) return [];

  const fullKey = cleaned.toLowerCase();
  if (CANONICAL_PRODUCT_MAP[fullKey]) {
    return [CANONICAL_PRODUCT_MAP[fullKey]];
  }

  // Split compound lists separated by +, comma, semicolon, or slash.
  // Keep "&" intact so labels like "VMS & VA Software" stay together.
  const parts = cleaned
    .split(/[+,;/]/)
    .map((p) => p.trim().replace(/\s+/g, ' '))
    .filter(Boolean);

  const seen = new Set<string>();
  const results: string[] = [];

  for (const part of parts) {
    const key = part.toLowerCase();
    const canonical = CANONICAL_PRODUCT_MAP[key] ?? toTitleFallback(part);
    const dedupeKey = canonical.toLowerCase();
    if (!seen.has(dedupeKey)) {
      seen.add(dedupeKey);
      results.push(canonical);
    }
  }

  return results;
}

export function contactMatchesProductGroup(
  contact: OemContact,
  selectedGroup: string,
): boolean {
  if (!selectedGroup) return true;
  const target = selectedGroup.trim().toLowerCase();
  const groups = extractProductGroups(contact.product);
  return groups.some((g) => g.toLowerCase() === target);
}

export interface ProductGroup {
  name: string;
  contacts: OemContact[];
  companies: string[];
}

function contactUniqueInGroupKey(contact: OemContact): string {
  const phoneDigits = contact.phone.replace(/\D/g, '');
  const normName = contact.name.trim().toLowerCase();
  const normCompany = contact.company.replace(/\s+/g, '').toLowerCase();
  if (phoneDigits) return `p:${phoneDigits}::${normCompany}`;
  return `n:${normName}::${normCompany}`;
}

export function buildProductGroups(contacts: OemContact[]): ProductGroup[] {
  const buckets = new Map<string, { displayName: string; seen: Set<string>; items: OemContact[] }>();

  for (const contact of contacts) {
    const groupNames = extractProductGroups(contact.product);
    for (const groupName of groupNames) {
      const key = groupName.toLowerCase();
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = { displayName: groupName, seen: new Set<string>(), items: [] };
        buckets.set(key, bucket);
      }

      // Avoid listing the exact same contact twice inside the same product group
      // (e.g. if a rep appears once as "Servers" and once as "Workstation+Storage+servers").
      const itemKey = contactUniqueInGroupKey(contact);
      if (!bucket.seen.has(itemKey)) {
        bucket.seen.add(itemKey);
        bucket.items.push(contact);
      }
    }
  }

  return Array.from(buckets.values())
    .map((bucket) => ({
      name: bucket.displayName,
      contacts: [...bucket.items].sort(
        (a, b) =>
          a.company.localeCompare(b.company) || a.name.localeCompare(b.name),
      ),
      companies: Array.from(
        new Set(bucket.items.map((c) => c.company.trim()).filter(Boolean)),
      ).sort(),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
