import type { Classification } from "../analysis/classifyMove";
import { ICONS } from "../ui/icons";
import { evaluationInfos, type MoveInfo } from "./reviewLabels";

/** One round class badge, shared by the game review and the move-evaluation panel. Hidden from screen readers unless the caller names it. */
export function moveBadge(info: MoveInfo, cls = ""): HTMLElement {
  const badge = document.createElement("span");
  badge.className = `as-badge tone-${info.tone}${cls ? ` cls-${cls}` : ""}`;
  badge.setAttribute("aria-hidden", "true");
  if (info.icon) badge.innerHTML = ICONS[info.icon];
  else badge.textContent = info.glyph;
  return badge;
}

/** The move-evaluation verdict as icon badges; each name is read by screen readers and shown on hover. */
export function evaluationBadges(c: Classification): HTMLElement[] {
  return evaluationInfos(c).map((info) => {
    const badge = moveBadge(info);
    badge.removeAttribute("aria-hidden");
    badge.setAttribute("role", "img");
    badge.setAttribute("aria-label", info.label);
    badge.title = info.label;
    return badge;
  });
}
