import { attachListPanel, type PanelItem } from "./listPanel";

let idCounter = 0;

/** Overlay a walnut button + list on a <select>; the select stays the value source. */
export function enhanceSelect(select: HTMLSelectElement): void {
  if (select.dataset.themed !== undefined) return;
  select.dataset.themed = "";
  const uid = (idCounter += 1);

  const button = document.createElement("button");
  button.type = "button";
  button.className = "themed-select-button";
  button.id = `themed-select-${uid}`;
  const text = document.createElement("span");
  text.className = "themed-select-text";
  const caret = document.createElement("span");
  caret.className = "themed-select-caret";
  caret.setAttribute("aria-hidden", "true");
  button.append(text, caret);

  // Visually hidden but still in the DOM: it keeps value, form membership and `hidden`.
  select.classList.add("themed-select-native");
  select.tabIndex = -1;
  select.setAttribute("aria-hidden", "true");
  Object.assign(select.style, {
    position: "absolute", width: "1px", height: "1px", opacity: "0", pointerEvents: "none", overflow: "hidden",
  });
  select.after(button);

  // select.labels is empty while the select sits in a detached tree, so also take a wrapping label directly.
  const wrapper = select.closest("label");
  const labels = Array.from(select.labels ?? []);
  if (wrapper && !labels.includes(wrapper)) labels.push(wrapper);
  labels.forEach((label, i) => {
    if (!label.id) label.id = `themed-select-${uid}-label-${i}`;
    if (label.htmlFor === select.id && select.id) label.htmlFor = button.id;
    // Clicking a label focuses the button instead of toggling the list.
    label.addEventListener("click", (event) => {
      if (event.target instanceof Element && event.target.closest("button, a, input")) return;
      event.preventDefault();
      button.focus();
    });
  });
  // A label that wraps the button would read the value twice, so use its own text instead.
  const plain = labels.filter((l) => !l.contains(button));
  const wrapping = labels.filter((l) => l.contains(button));
  if (wrapping.length) {
    // A hidden span holds the label's own text so the name can be "label + current value" without reading the value twice.
    const name = document.createElement("span");
    name.hidden = true;
    name.id = `themed-select-${uid}-name`;
    name.textContent = wrapping.map((l) => {
      const copy = l.cloneNode(true) as HTMLElement;
      copy.querySelectorAll("button, select").forEach((el) => el.remove());
      return copy.textContent?.trim() ?? "";
    }).concat(plain.map((l) => l.textContent?.trim() ?? "")).filter(Boolean).join(" ");
    wrapping[0].append(name);
    button.setAttribute("aria-labelledby", `${name.id} ${button.id}`);
  } else if (plain.length) button.setAttribute("aria-labelledby", [...plain.map((l) => l.id), button.id].join(" "));
  else if (select.getAttribute("aria-label")) button.setAttribute("aria-label", select.getAttribute("aria-label")!);

  const panel = attachListPanel(button, (): PanelItem[] =>
    Array.from(select.options)
      .map((option, index) => ({ option, index }))
      .filter(({ option }) => !option.hidden)
      .map(({ option, index }) => ({
        label: option.textContent ?? "",
        selected: index === select.selectedIndex,
        disabled: option.disabled,
        onSelect: () => {
          if (index === select.selectedIndex) return; // native select fires nothing for a re-pick
          select.value = option.value; // wrapped below: also refreshes the button
          select.selectedIndex = index; // duplicate values: pick this exact option
          select.dispatchEvent(new Event("input", { bubbles: true }));
          select.dispatchEvent(new Event("change", { bubbles: true }));
        },
      })),
  );

  function sync(): void {
    text.textContent = select.selectedOptions[0]?.textContent ?? "";
    button.disabled = select.disabled;
    button.hidden = select.hidden;
    if (select.disabled || select.hidden) panel.close();
    else panel.refresh();
  }

  // Board.ts code assigns select.value / selectedIndex directly; mirror it silently.
  for (const prop of ["value", "selectedIndex"] as const) {
    const base = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, prop)!;
    Object.defineProperty(select, prop, {
      configurable: true,
      get() { return base.get!.call(this); },
      set(v) { base.set!.call(this, v); sync(); },
    });
  }

  new MutationObserver(sync).observe(select, {
    childList: true, subtree: true, characterData: true,
    attributes: true, attributeFilter: ["disabled", "hidden", "selected"],
  });
  select.form?.addEventListener("reset", () => setTimeout(sync));
  sync();
}

/** Overlay a row of pressed buttons on a short <select>; the select stays the value source. face() draws a button instead of its option text. */
export function enhanceSegmented(select: HTMLSelectElement, face?: (option: HTMLOptionElement) => string): void {
  select.dataset.themed = ""; // enhanceSelect skips it
  select.classList.add("themed-select-native");
  select.tabIndex = -1;
  select.setAttribute("aria-hidden", "true");
  const group = document.createElement("div");
  group.className = "mode-toggle";
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", select.getAttribute("aria-label") ?? "");
  const buttons = Array.from(select.options, (option) => {
    const button = document.createElement("button");
    button.type = "button";
    if (face) { button.innerHTML = face(option); button.title = option.text; button.setAttribute("aria-label", option.text); }
    else button.textContent = option.text;
    button.addEventListener("click", () => {
      if (select.value === option.value) return;
      select.value = option.value;
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    return button;
  });
  group.append(...buttons);
  select.after(group);
  const sync = () => buttons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === select.selectedIndex)));
  // Board.ts assigns select.value directly; mirror it like enhanceSelect does.
  const base = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!;
  Object.defineProperty(select, "value", { configurable: true, get() { return base.get!.call(this); }, set(v) { base.set!.call(this, v); sync(); } });
  sync();
}
