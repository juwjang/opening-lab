import { DRILL_GROUPS, type Drill } from "./drills";
import type { ProgressStatus } from "../progress/progress";

export interface DrillListItem { drill: Drill; status: ProgressStatus }

export function renderDrillList(container: HTMLElement, items: DrillListItem[], onPick: (drillId: string) => void): void {
  const nodes: HTMLElement[] = [];
  for (const [group, label] of Object.entries(DRILL_GROUPS)) {
    const heading = document.createElement("h3");
    heading.className = "endgame-group";
    heading.textContent = label;
    nodes.push(heading);
    for (const { drill, status } of items.filter((item) => item.drill.group === group)) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "secondary-button lesson-entry";
      button.textContent = `${drill.title} · 목표: ${drill.goal === "win" ? "승리" : "무승부"} · ${status}`;
      button.addEventListener("click", () => onPick(drill.id));
      nodes.push(button);
    }
  }
  container.replaceChildren(...nodes);
}
