import "./styles/type.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/guide.css";
import { mark, menuGlyph } from "./icons";
import { bindMenu } from "./menu";

for (const slot of document.querySelectorAll("[data-mark]")) slot.outerHTML = mark(slot.closest("header") ? 26 : 23);
document.querySelector("[data-menu]")!.outerHTML = menuGlyph;
bindMenu(document);

// The static guide and contents links work without JavaScript.
const items = Array.from(document.querySelectorAll<HTMLAnchorElement>(".toc a"), link => ({
  link, section: document.querySelector<HTMLElement>(link.hash)!,
}));
const heading = document.querySelector<HTMLElement>(".nav")!;
let active: HTMLAnchorElement | undefined;
function updateLocation() {
  const limit = heading.getBoundingClientRect().bottom + 60;
  const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
  const next = atEnd ? items[items.length - 1] : items.filter(({ section }) => section.getBoundingClientRect().top < limit).at(-1);
  if (active === next?.link) return;
  active?.removeAttribute("aria-current");
  active = next?.link;
  active?.setAttribute("aria-current", "location");
}
updateLocation();
window.addEventListener("scroll", updateLocation, { passive: true });
window.addEventListener("resize", updateLocation);
