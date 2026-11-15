import { normalizeSearchText, openingPopularityScore, stageOrder } from "./ranking";
import type { Opening, OpeningLine } from "./catalog";
import { familyKey } from "../lessons/tree";

export interface OpeningContinuation {
  opening: Opening;
  line: OpeningLine;
  commonPrefixLength: number;
  extendsCompletedLine: boolean;
  sameOpeningName: boolean;
  laterEco: boolean;
}

function commonPrefixLength(first: string[], second: string[]): number {
  let index = 0;
  while (index < first.length && index < second.length && first[index] === second[index]) index += 1;
  return index;
}

function compareEco(first: string, second: string): number {
  const firstCode = /^([A-E])(\d{2})$/u.exec(first);
  const secondCode = /^([A-E])(\d{2})$/u.exec(second);
  if (!firstCode || !secondCode) return first.localeCompare(second);
  return firstCode[1].localeCompare(secondCode[1]) || Number(firstCode[2]) - Number(secondCode[2]);
}


export function findNextOpeningLine(
  openings: Opening[],
  currentOpeningId: string,
  currentLine: OpeningLine,
): OpeningContinuation | null {
  const currentOpening = openings.find((opening) => opening.openingId === currentOpeningId);
  if (!currentOpening) return null;
  const currentFamily = familyKey(currentOpening.name);
  const currentName = normalizeSearchText(currentOpening.name);
  const candidates: OpeningContinuation[] = [];

  for (const opening of openings) {
    const sameOpening = opening.openingId === currentOpeningId;
    const sameFamily = sameOpening || familyKey(opening.name) === currentFamily;
    const sameOpeningName = normalizeSearchText(opening.name) === currentName;
    const laterEco = compareEco(opening.eco, currentOpening.eco) > 0;
    for (const line of opening.lines) {
      if (opening.openingId === currentOpeningId && line.lineId === currentLine.lineId) continue;
      const common = commonPrefixLength(currentLine.moves, line.moves);
      const extendsCompletedLine = line.moves.length > currentLine.moves.length && common === currentLine.moves.length;
      const sameDevelopmentBranch = sameFamily
        && common >= 2
        && common < currentLine.moves.length
        && common < line.moves.length;
      if (!extendsCompletedLine && !sameDevelopmentBranch) continue;
      if (common === currentLine.moves.length && line.moves.length === currentLine.moves.length) continue;
      candidates.push({ opening, line, commonPrefixLength: common, extendsCompletedLine, sameOpeningName, laterEco });
    }
  }

  candidates.sort((first, second) => {
    const firstEcoStep = first.sameOpeningName && first.laterEco && first.extendsCompletedLine;
    const secondEcoStep = second.sameOpeningName && second.laterEco && second.extendsCompletedLine;
    if (firstEcoStep !== secondEcoStep) return firstEcoStep ? -1 : 1;
    if (firstEcoStep && secondEcoStep) {
      const ecoOrder = compareEco(first.opening.eco, second.opening.eco);
      if (ecoOrder) return ecoOrder;
    }
    if (first.sameOpeningName !== second.sameOpeningName) return first.sameOpeningName ? -1 : 1;
    if (first.extendsCompletedLine !== second.extendsCompletedLine) return first.extendsCompletedLine ? -1 : 1;
    if (first.extendsCompletedLine) {
      const firstExtraPlies = first.line.moves.length - first.commonPrefixLength;
      const secondExtraPlies = second.line.moves.length - second.commonPrefixLength;
      if (firstExtraPlies !== secondExtraPlies) return firstExtraPlies - secondExtraPlies;
    } else if (first.commonPrefixLength !== second.commonPrefixLength) {
      return second.commonPrefixLength - first.commonPrefixLength;
    }
    const sameOpeningOrder = Number(second.opening.openingId === currentOpeningId) - Number(first.opening.openingId === currentOpeningId);
    if (sameOpeningOrder) return sameOpeningOrder;
    const sameNameEcoOrder = compareEco(first.opening.eco, second.opening.eco);
    if (sameNameEcoOrder && first.sameOpeningName && second.sameOpeningName) return sameNameEcoOrder;
    const popularity = openingPopularityScore(second.opening) - openingPopularityScore(first.opening);
    if (popularity) return popularity;
    return stageOrder[first.opening.stage] - stageOrder[second.opening.stage]
      || first.opening.eco.localeCompare(second.opening.eco)
      || first.opening.name.localeCompare(second.opening.name)
      || first.line.title.localeCompare(second.line.title);
  });

  return candidates[0] ?? null;
}
