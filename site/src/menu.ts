export function bindMenu(parent: ParentNode) {
  const menu = parent.querySelector<HTMLElement>("#primary-nav")!;
  const button = parent.querySelector<HTMLButtonElement>(".menu-toggle")!;
  function toggle(open: boolean) {
    menu.classList.toggle("is-open", open);
    button.setAttribute("aria-expanded", String(open));
    button.setAttribute("aria-label", open ? "Close navigation" : "Open navigation");
    if (open) menu.querySelector("a")?.focus();
  }
  button.addEventListener("click", () => toggle(!menu.classList.contains("is-open")));
  menu.addEventListener("click", () => toggle(false));
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && menu.classList.contains("is-open")) {
      toggle(false);
      button.focus();
    }
  });
  function closeOutside(event: Event) {
    if (event.target instanceof Element && !event.target.closest(".nav") && menu.classList.contains("is-open")) toggle(false);
  }
  document.addEventListener("pointerdown", closeOutside);
  document.addEventListener("focusin", closeOutside);
  matchMedia("(max-width: 880px)").addEventListener("change", () => toggle(false));
}
