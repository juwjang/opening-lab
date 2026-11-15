import { nextIndex, placement, typeAheadIndex } from "./listNav";

export interface PanelItem {
  label: string;
  detail?: string;
  selected?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

export interface ListPanel {
  open(): void;
  close(): void;
  isOpen(): boolean;
  refresh(): void;
}

let openPanel: ListPanel | null = null;
let idCounter = 0;

export function attachListPanel(
  button: HTMLElement,
  getItems: () => PanelItem[],
  opts: { maxHeight?: number } = {},
): ListPanel {
  const maxHeight = opts.maxHeight ?? 320;
  const listId = `themed-list-${(idCounter += 1)}`;
  let list: HTMLElement | null = null;
  let items: PanelItem[] = [];
  let options: HTMLElement[] = [];
  let active = -1;
  let swallowSpaceUp = false;
  let typed = "";
  let typedTimer = 0;

  button.setAttribute("role", "combobox"); // select-only combobox: honours aria-activedescendant
  button.setAttribute("aria-haspopup", "listbox");
  button.setAttribute("aria-expanded", "false");

  const enabled = (i: number) => i >= 0 && i < items.length && !items[i].disabled;

  function setActive(index: number): void {
    active = index;
    options.forEach((el, i) => el.classList.toggle("is-active", i === index));
    if (index >= 0 && options[index]) {
      button.setAttribute("aria-activedescendant", options[index].id);
      options[index].scrollIntoView({ block: "nearest" });
    } else {
      button.removeAttribute("aria-activedescendant");
    }
  }

  function build(): void {
    if (!list) return;
    items = getItems();
    options = items.map((item, i) => {
      const el = document.createElement("div");
      el.id = `${listId}-o${i}`;
      el.className = "themed-option";
      el.setAttribute("role", "option");
      el.setAttribute("aria-selected", String(Boolean(item.selected)));
      if (item.selected) el.classList.add("is-selected");
      if (item.disabled) {
        el.classList.add("is-disabled");
        el.setAttribute("aria-disabled", "true");
      }
      const label = document.createElement("span");
      label.className = "themed-option-label";
      label.textContent = item.label;
      el.append(label);
      if (item.detail) {
        const detail = document.createElement("span");
        detail.className = "themed-option-detail";
        detail.textContent = item.detail;
        el.append(detail);
      }
      el.addEventListener("click", () => choose(i));
      // keep focus on the button
      el.addEventListener("mousedown", (event) => event.preventDefault());
      el.addEventListener("pointermove", () => {
        if (enabled(i) && active !== i) setActive(i);
      });
      return el;
    });
    list.replaceChildren(...options);
  }

  function position(): void {
    if (!list) return;
    const rect = button.getBoundingClientRect();
    list.style.maxHeight = "none";
    const natural = list.offsetHeight;
    const { above, maxHeight: room } = placement(rect, window.innerHeight, Math.min(maxHeight, natural));
    const height = Math.min(natural, room);
    list.style.maxHeight = `${room}px`;
    list.style.minWidth = `${rect.width}px`;
    const w = list.offsetWidth;
    list.style.left = `${Math.max(16, Math.min(rect.left, window.innerWidth - 16 - w))}px`;
    list.style.top = `${above ? rect.top - 4 - height : rect.bottom + 4}px`;
    list.dataset.placement = above ? "above" : "below";
  }

  function choose(index: number): void {
    if (!enabled(index)) return;
    const { onSelect } = items[index];
    close();
    onSelect();
  }

  function move(key: "ArrowDown" | "ArrowUp" | "Home" | "End"): void {
    let i = nextIndex(items.length, active, key);
    const step = key === "ArrowUp" || key === "End" ? "ArrowUp" : "ArrowDown";
    while (i >= 0 && !enabled(i)) {
      const n = nextIndex(items.length, i, step);
      if (n === i) {
        i = -1;
        break;
      }
      i = n;
    }
    if (i >= 0) setActive(i);
  }

  function onKeydown(event: KeyboardEvent): void {
    const { key } = event;
    if (!list) {
      if (key === "ArrowDown" || key === "ArrowUp") {
        event.preventDefault();
        open();
      } else if (key.length === 1 && key !== " " && !event.ctrlKey && !event.metaKey && !event.altKey) {
        open();
        onKeydown(event);
      }
      return;
    }
    if (key === "ArrowDown" || key === "ArrowUp" || key === "Home" || key === "End") {
      event.preventDefault();
      move(key);
    } else if (key === "Enter" || key === " ") {
      event.preventDefault(); // also suppresses the native click toggle
      if (key === " ") swallowSpaceUp = true;
      if (active >= 0) choose(active);
      else close();
    } else if (key === "Tab") {
      close();
    } else if (key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      typed += key;
      window.clearTimeout(typedTimer);
      typedTimer = window.setTimeout(() => (typed = ""), 700);
      const hit = typeAheadIndex(items.map((item) => (item.disabled ? "" : item.label)), active, typed);
      if (hit >= 0) setActive(hit);
    }
  }

  // Capture so Esc closes only the list, never an enclosing <dialog>.
  const onEscape = (event: KeyboardEvent): void => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    close();
    button.focus();
  };
  const onPointerDown = (event: PointerEvent): void => {
    const target = event.target as Node;
    if (!button.contains(target) && !list?.contains(target)) close();
  };
  const onScroll = (event: Event): void => {
    if (!(event.target instanceof Node && list?.contains(event.target))) close();
  };
  const onResize = (): void => close();

  function open(): void {
    if (list) return;
    openPanel?.close();
    list = document.createElement("div");
    list.id = listId;
    list.className = "themed-list";
    list.setAttribute("role", "listbox");
    if (button.id) list.setAttribute("aria-labelledby", button.id);
    list.style.position = "fixed";
    build();
    button.after(list);
    position();
    button.setAttribute("aria-expanded", "true");
    button.setAttribute("aria-controls", listId);
    setActive(items.findIndex((item) => item.selected && !item.disabled));
    if (active < 0) move("Home");
    document.addEventListener("keydown", onEscape, true);
    document.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    openPanel = panel;
  }

  function close(): void {
    if (!list) return;
    list.remove();
    list = null;
    items = [];
    options = [];
    active = -1;
    button.setAttribute("aria-expanded", "false");
    button.removeAttribute("aria-controls");
    button.removeAttribute("aria-activedescendant");
    document.removeEventListener("keydown", onEscape, true);
    document.removeEventListener("pointerdown", onPointerDown, true);
    window.removeEventListener("scroll", onScroll, true);
    window.removeEventListener("resize", onResize);
    if (openPanel === panel) openPanel = null;
  }

  function refresh(): void {
    if (!list) return;
    const keep = active;
    build();
    position();
    setActive(enabled(keep) ? keep : -1);
  }

  const panel: ListPanel = { open, close, isOpen: () => list !== null, refresh };
  button.addEventListener("click", () => (list ? close() : open()));
  button.addEventListener("keydown", onKeydown);
  // Firefox fires click on Space keyup; swallow it only when keydown already used Space on an open list.
  button.addEventListener("keyup", (event) => { if (event.key === " " && swallowSpaceUp) { swallowSpaceUp = false; event.preventDefault(); } });
  button.addEventListener("blur", () => { swallowSpaceUp = false; });
  return panel;
}
