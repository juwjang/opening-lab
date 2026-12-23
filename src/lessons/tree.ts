import type { Opening } from "../openings/catalog";
import { normalizeSearchText } from "../openings/ranking";

/** curated: the line comes from an app-curated opening of a Lichess family. */
export interface FamilyLine { name: string; moves: string[]; curated?: boolean }
/** preferred: at least one curated line passes through this node. own: a line ends here, so `name` is this position's own name and not a longer line's. */
export interface TreeNode { move: string | null; count: number; name: string; children: TreeNode[]; preferred?: boolean; own?: boolean }
export interface Catalogs { curated: Opening[]; lichess: Opening[]; saved: Opening[] }

export function familyKey(name: string): string {
  return normalizeSearchText(name.split(/[:;,]/u, 1)[0]);
}

function prefixLen(a: string[], b: string[]): number {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i += 1;
  return i;
}

interface CatalogIndex {
  lichess: Opening[]; curated: Opening[]; lichessLen: number; curatedLen: number;
  keys: string[]; lichessIds: Set<string>; sizes: Map<string, number>; curatedKeys: Map<Opening, string>;
}
const indexes = new WeakMap<Catalogs, CatalogIndex>();

// Normalising ~3,900 Lichess names is the expensive part, so do it once per Catalogs (and again if its arrays change).
function indexOf(catalogs: Catalogs): CatalogIndex {
  const { lichess, curated } = catalogs;
  const hit = indexes.get(catalogs);
  if (hit && hit.lichess === lichess && hit.curated === curated && hit.lichessLen === lichess.length && hit.curatedLen === curated.length) return hit;
  const keys = lichess.map((o) => familyKey(o.name));
  const sizes = new Map<string, number>();
  lichess.forEach((o, i) => sizes.set(keys[i], (sizes.get(keys[i]) ?? 0) + o.lines.length));
  const index = { lichess, curated, lichessLen: lichess.length, curatedLen: curated.length, keys, lichessIds: new Set(lichess.map((o) => o.openingId)), sizes, curatedKeys: new Map() };
  indexes.set(catalogs, index);
  return index;
}

export function familyKeyOf(opening: Opening, catalogs: Catalogs): string {
  const id = opening.openingId;
  const index = indexOf(catalogs);
  if (index.lichessIds.has(id)) return familyKey(opening.name);
  if (!catalogs.curated.some((o) => o.openingId === id)) return `pgn:${id}`;
  const cached = index.curatedKeys.get(opening);
  if (cached !== undefined) return cached;
  const first = opening.lines[0]?.moves ?? [];
  const { sizes } = index;
  let best = ""; let bestLen = 0;
  for (let i = 0; i < catalogs.lichess.length; i += 1) {
    const o = catalogs.lichess[i];
    const key = index.keys[i];
    for (const line of o.lines) {
      const len = prefixLen(first, line.moves);
      if (len > bestLen || (len === bestLen && len > 0 && (sizes.get(key) ?? 0) > (sizes.get(best) ?? 0))) { best = key; bestLen = len; }
    }
  }
  const result = bestLen > 0 ? best : `curated:${id}`;
  index.curatedKeys.set(opening, result);
  return result;
}

/** stub: a one-opening family whose line only continues in other families, e.g. "Queen's Gambit" (1.d4 d5 2.c4) before Accepted and Declined. */
export interface Family { key: string; label: string; opening: Opening; size: number; stub?: boolean }

/** One entry per lesson family, since every variation of a family shares one course. The first opening of a family names it; pass them in display order. A curated opening wins over Lichess ones. */
export function groupFamilies(openings: Opening[], catalogs: Catalogs): Map<string, Family> {
  const curated = new Set(catalogs.curated.map((o) => o.openingId));
  const families = new Map<string, Family>();
  for (const opening of [...openings.filter((o) => curated.has(o.openingId)), ...openings.filter((o) => !curated.has(o.openingId))]) {
    const key = familyKeyOf(opening, catalogs);
    const family = families.get(key);
    if (family) family.size += 1;
    // Lichess names are "Family: Variation, ..."; a saved game keeps its own name whole.
    else families.set(key, { key, label: key.startsWith("pgn:") ? opening.name : opening.name.split(/[:;,]/u, 1)[0].trim(), opening, size: 1 });
  }
  const lines = catalogs.lichess.map((o) => o.lines[0].moves.join(" "));
  for (const family of families.values()) {
    if (family.size > 1 || family.key.includes(":")) continue; // "pgn:" and "curated:" keys are not Lichess families
    const start = `${family.opening.lines[0].moves.join(" ")} `;
    family.stub = lines.some((line) => line.startsWith(start));
  }
  return families;
}

export function familyLines(key: string, catalogs: Catalogs): FamilyLine[] {
  const toLines = (o: Opening) => o.lines.map((l) => ({ name: o.name, moves: l.moves }));
  if (key.startsWith("pgn:") || key.startsWith("curated:")) {
    const id = key.slice(key.indexOf(":") + 1);
    return [...catalogs.curated, ...catalogs.saved].filter((o) => o.openingId === id).flatMap(toLines);
  }
  const { keys } = indexOf(catalogs);
  return [
    ...catalogs.lichess.filter((_, i) => keys[i] === key).flatMap(toLines),
    ...catalogs.curated.filter((o) => familyKeyOf(o, catalogs) === key).flatMap((o) => toLines(o).map((l) => ({ ...l, curated: true }))),
  ];
}

export function buildTree(lines: FamilyLine[]): TreeNode {
  const root: TreeNode = { move: null, count: lines.length, name: "", children: [] };
  const endNames = new Map<TreeNode, string[]>();
  for (const line of lines) {
    let node = root;
    for (const move of line.moves) {
      let child = node.children.find((c) => c.move === move);
      if (!child) { child = { move, count: 0, name: "", children: [] }; node.children.push(child); }
      child.count += 1;
      if (line.curated) child.preferred = true;
      node = child;
    }
    endNames.set(node, [...(endNames.get(node) ?? []), line.name]);
  }
  const finish = (node: TreeNode): void => {
    node.children.sort((x, y) => y.count - x.count || (x.move! < y.move! ? -1 : 1));
    node.children.forEach(finish);
    const ends = endNames.get(node);
    node.name = ends ? [...ends].sort()[0] : node.children[0]?.name ?? "";
    if (ends) node.own = true;
  };
  finish(root);
  return root;
}

export function nodeAt(root: TreeNode, path: string[]): TreeNode | undefined {
  let node: TreeNode | undefined = root;
  for (const move of path) node = node?.children.find((c) => c.move === move);
  return node;
}
