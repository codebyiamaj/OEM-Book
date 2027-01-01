import { contactMatchesProductGroup, extractProductGroups } from './products';
import type { OemContact } from './validation';

export type SearchScope = 'all' | 'company' | 'product' | 'name';

export interface IndexedOemContact {
  contact: OemContact;
  nameLower: string;
  nameCompact: string;
  productLower: string;
  productCompact: string;
  companyLower: string;
  companyCompact: string;
  phoneLower: string;
  phoneDigits: string;
  notesLower: string;
  nameTokens: string[];
  productTokens: string[];
  companyTokens: string[];
  notesTokens: string[];
}

export interface SearchMatch {
  contact: OemContact;
  score: number;
  matchedFields: Set<'name' | 'product' | 'company' | 'phone' | 'notes'>;
}

function tokenize(value: string): string[] {
  return value
    .split(/[^a-z0-9]+/i)
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
}

function compact(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function buildSearchIndex(contacts: OemContact[]): IndexedOemContact[] {
  return contacts.map((contact) => {
    const canonicalProducts = extractProductGroups(contact.product).join(' ');
    const combinedProductText = [contact.product, canonicalProducts]
      .filter(Boolean)
      .join(' ');

    const nameLower = contact.name.toLowerCase();
    const productLower = combinedProductText.toLowerCase();
    const companyLower = contact.company.toLowerCase();
    const phoneLower = contact.phone.toLowerCase();
    const phoneDigits = contact.phone.replace(/\D/g, '');
    const notesLower = contact.notes.toLowerCase();

    return {
      contact,
      nameLower,
      nameCompact: compact(nameLower),
      productLower,
      productCompact: compact(productLower),
      companyLower,
      companyCompact: compact(companyLower),
      phoneLower,
      phoneDigits,
      notesLower,
      nameTokens: tokenize(nameLower),
      productTokens: tokenize(productLower),
      companyTokens: tokenize(companyLower),
      notesTokens: tokenize(notesLower),
    };
  });
}

/**
 * Bounded edit-distance check (early exit once distance exceeds maxDist).
 */
function withinEditDistance(a: string, b: string, maxDist: number): boolean {
  if (Math.abs(a.length - b.length) > maxDist) return false;
  if (a === b) return true;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);

  for (let j = 0; j <= b.length; j++) prev[j] = j;

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    let rowMin = curr[0];

    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const val = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + cost,
      );
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }

    if (rowMin > maxDist) return false;
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }

  return prev[b.length] <= maxDist;
}

function scoreFieldToken(
  term: string,
  termCompact: string,
  fullText: string,
  fullCompact: string,
  tokens: string[],
): number {
  if (!fullText) return 0;

  // Exact full phrase or token match
  if (fullText === term || (termCompact.length >= 2 && fullCompact === termCompact)) return 100;
  for (const tok of tokens) {
    if (tok === term) return 75;
  }

  // Starts-with match (instant typeahead)
  if (fullText.startsWith(term) || (termCompact.length >= 2 && fullCompact.startsWith(termCompact))) {
    return 55;
  }
  for (const tok of tokens) {
    if (tok.startsWith(term)) return 48;
  }

  // Substring match (including space/hyphen-insensitive match like "arrowpc" -> "Arrow PC", "cpplus" -> "cp-plus")
  if (fullText.includes(term) || (termCompact.length >= 3 && fullCompact.includes(termCompact))) {
    return 32;
  }

  // Typo-tolerant fuzzy match for terms of length >= 4
  if (term.length >= 4) {
    const maxDist = term.length >= 7 ? 2 : 1;
    for (const tok of tokens) {
      if (tok.length >= 3 && withinEditDistance(term, tok, maxDist)) {
        return 16;
      }
    }
  }

  return 0;
}

export function searchIndexedContacts(
  index: IndexedOemContact[],
  rawQuery: string,
  scope: SearchScope,
  companyFilter: string,
  productFilter: string,
): SearchMatch[] {
  const queryLower = rawQuery.trim().toLowerCase();
  const queryCompact = compact(queryLower);
  const terms = tokenize(queryLower);
  const queryDigits = rawQuery.replace(/\D/g, '');
  const results: SearchMatch[] = [];

  for (const entry of index) {
    if (companyFilter && entry.contact.company !== companyFilter) continue;
    if (productFilter && !contactMatchesProductGroup(entry.contact, productFilter)) continue;

    if (!queryLower) {
      results.push({
        contact: entry.contact,
        score: 0,
        matchedFields: new Set(),
      });
      continue;
    }

    let totalScore = 0;
    let allTermsMatched = true;
    const matchedFields = new Set<'name' | 'product' | 'company' | 'phone' | 'notes'>();

    // Phrase bonuses when the full query appears verbatim or compactly
    if (scope === 'all' || scope === 'company') {
      if (entry.companyLower === queryLower || (queryCompact.length >= 2 && entry.companyCompact === queryCompact)) {
        totalScore += 145;
        matchedFields.add('company');
      } else if (entry.companyLower.includes(queryLower) || (queryCompact.length >= 3 && entry.companyCompact.includes(queryCompact))) {
        totalScore += 65;
        matchedFields.add('company');
      }
    }
    if (scope === 'all' || scope === 'name') {
      if (entry.nameLower === queryLower || (queryCompact.length >= 2 && entry.nameCompact === queryCompact)) {
        totalScore += 140;
        matchedFields.add('name');
      } else if (entry.nameLower.includes(queryLower) || (queryCompact.length >= 3 && entry.nameCompact.includes(queryCompact))) {
        totalScore += 65;
        matchedFields.add('name');
      }
    }
    if (scope === 'all' || scope === 'product') {
      if (entry.productLower === queryLower || (queryCompact.length >= 2 && entry.productCompact === queryCompact)) {
        totalScore += 140;
        matchedFields.add('product');
      } else if (entry.productLower.includes(queryLower) || (queryCompact.length >= 3 && entry.productCompact.includes(queryCompact))) {
        totalScore += 60;
        matchedFields.add('product');
      }
    }

    const effectiveTerms = terms.length > 0 ? terms : [queryLower];

    for (const term of effectiveTerms) {
      const termCompact = compact(term);
      let bestTermScore = 0;

      if (scope === 'all' || scope === 'company') {
        const s = scoreFieldToken(
          term,
          termCompact,
          entry.companyLower,
          entry.companyCompact,
          entry.companyTokens,
        );
        if (s > 0) {
          matchedFields.add('company');
          bestTermScore = Math.max(bestTermScore, s * 1.25);
        }
      }

      if (scope === 'all' || scope === 'name') {
        const s = scoreFieldToken(
          term,
          termCompact,
          entry.nameLower,
          entry.nameCompact,
          entry.nameTokens,
        );
        if (s > 0) {
          matchedFields.add('name');
          bestTermScore = Math.max(bestTermScore, s * 1.25);
        }
      }

      if (scope === 'all' || scope === 'product') {
        const s = scoreFieldToken(
          term,
          termCompact,
          entry.productLower,
          entry.productCompact,
          entry.productTokens,
        );
        if (s > 0) {
          matchedFields.add('product');
          bestTermScore = Math.max(bestTermScore, s * 1.2);
        }
      }

      if (scope === 'all') {
        const termDigits = term.replace(/\D/g, '');
        if (
          entry.phoneLower.includes(term) ||
          (termDigits.length >= 3 && entry.phoneDigits.includes(termDigits))
        ) {
          matchedFields.add('phone');
          bestTermScore = Math.max(bestTermScore, 42);
        }

        const notesScore = scoreFieldToken(
          term,
          termCompact,
          entry.notesLower,
          compact(entry.notesLower),
          entry.notesTokens,
        );
        if (notesScore > 0) {
          matchedFields.add('notes');
          bestTermScore = Math.max(bestTermScore, notesScore * 0.7);
        }
      }

      if (bestTermScore === 0) {
        if (
          scope === 'all' &&
          queryDigits.length >= 4 &&
          entry.phoneDigits.includes(queryDigits)
        ) {
          matchedFields.add('phone');
          totalScore += 45;
          continue;
        }
        allTermsMatched = false;
        break;
      }

      totalScore += bestTermScore;
    }

    if (allTermsMatched) {
      results.push({
        contact: entry.contact,
        score: totalScore,
        matchedFields,
      });
    }
  }

  return results;
}

export interface SearchSuggestion {
  value: string;
  kind: 'company' | 'product' | 'name';
}

export function getSearchSuggestions(
  contacts: OemContact[],
  rawQuery: string,
  scope: SearchScope,
  maxItems = 8,
): SearchSuggestion[] {
  const q = rawQuery.trim().toLowerCase();
  const qCompact = compact(q);
  if (!q) return [];

  const seen = new Set<string>();
  const prefixMatches: SearchSuggestion[] = [];
  const subMatches: SearchSuggestion[] = [];

  const pushCandidate = (value: string, kind: 'company' | 'product' | 'name') => {
    const trimmed = value.trim();
    if (!trimmed) return;
    const lower = trimmed.toLowerCase();
    const key = `${kind}:${lower}`;
    if (seen.has(key)) return;
    const valCompact = compact(lower);

    if (lower.startsWith(q) || (qCompact.length >= 2 && valCompact.startsWith(qCompact))) {
      seen.add(key);
      prefixMatches.push({ value: trimmed, kind });
    } else if (lower.includes(q) || (qCompact.length >= 3 && valCompact.includes(qCompact))) {
      seen.add(key);
      subMatches.push({ value: trimmed, kind });
    }
  };

  for (const c of contacts) {
    if (scope === 'all' || scope === 'company') pushCandidate(c.company, 'company');
    if (scope === 'all' || scope === 'product') {
      for (const groupName of extractProductGroups(c.product)) {
        pushCandidate(groupName, 'product');
      }
    }
    if (scope === 'all' || scope === 'name') pushCandidate(c.name, 'name');
  }

  return [...prefixMatches, ...subMatches].slice(0, maxItems);
}
