import { ICONS } from "../ui/icons";
import type { MoveInfo } from "./reviewLabels";

/** One round class badge, shared by the game review and the practice board. Hidden from screen readers: the caller names the move. */
export function moveBadge(info: MoveInfo, cls = ""): HTMLElement {
  const badge = document.createElement("span");
  badge.className = `as-badge tone-${info.tone}${cls ? ` cls-${cls}` : ""}`;
  badge.setAttribute("aria-hidden", "true");
  if (info.icon) badge.innerHTML = ICONS[info.icon];
  else badge.innerHTML = `<span${info.glyph.length > 1 ? ' class="two"' : ""}>${info.glyph}</span>`; // its own box, so CSS can trim the line to the letters and centre them
  return badge;
}
