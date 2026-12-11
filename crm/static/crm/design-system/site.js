// Situs design system: pindah halaman lewat hash, cari, mode gelap, salin.
(() => {
  const root = document.documentElement;
  const pages = [...document.querySelectorAll(".ds-page")];
  const links = [...document.querySelectorAll("[data-nav]")];
  const side = document.querySelector(".ds-side");
  const menu = document.querySelector("[data-menu]");
  const toast = document.querySelector(".ds-toast");
  const themeButton = document.querySelector("[data-theme]");
  const KEY = "oneflow-ds-theme";

  const setTheme = (dark) => {
    root.classList.toggle("dark", dark);
    themeButton.setAttribute("aria-pressed", String(dark));
    themeButton.textContent = dark ? "Mode terang" : "Mode gelap";
  };
  let saved = null;
  try {
    saved = localStorage.getItem(KEY);
  } catch (error) {}
  setTheme(saved ? saved === "dark" : matchMedia("(prefers-color-scheme: dark)").matches);
  themeButton.addEventListener("click", () => {
    const dark = !root.classList.contains("dark");
    setTheme(dark);
    try {
      localStorage.setItem(KEY, dark ? "dark" : "light");
    } catch (error) {}
  });

  const closeMenu = () => {
    side.classList.remove("is-open");
    menu.setAttribute("aria-expanded", "false");
  };
  menu.addEventListener("click", () => {
    const open = side.classList.toggle("is-open");
    menu.setAttribute("aria-expanded", String(open));
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeMenu();
  });

  const show = () => {
    const id = location.hash.slice(1);
    const current = pages.find((page) => page.id === id) || pages[0];
    pages.forEach((page) => (page.hidden = page !== current));
    links.forEach((link) => {
      if (link.hash === "#" + current.id) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
    document.title =
      current === pages[0] ? "OneFlow Design System" : current.dataset.title + " · OneFlow Design System";
    closeMenu();
    scrollTo(0, 0);
  };
  addEventListener("hashchange", show);
  show();

  const empty = document.querySelector("[data-empty]");
  document.querySelector("[data-search]").addEventListener("input", (event) => {
    const query = event.target.value.trim().toLowerCase();
    let found = 0;
    links.forEach((link) => {
      const page = document.getElementById(link.hash.slice(1));
      const match = !query || page.textContent.toLowerCase().includes(query);
      link.hidden = !match;
      if (match) found += 1;
    });
    document.querySelectorAll(".ds-group").forEach((group) => (group.hidden = Boolean(query)));
    empty.hidden = found > 0;
  });

  let timer;
  const say = (text, ms) => {
    toast.textContent = text;
    toast.classList.add("is-on");
    clearTimeout(timer);
    timer = setTimeout(() => toast.classList.remove("is-on"), ms);
  };
  const copy = (text, label) => {
    if (navigator.clipboard) navigator.clipboard.writeText(text).catch(() => {});
    say("Disalin: " + label, 1400);
  };
  document.addEventListener("click", (event) => {
    const open = event.target.closest("[data-open]");
    if (open) return document.getElementById(open.dataset.open).showModal();
    const close = event.target.closest("dialog [data-close]");
    if (close) return close.closest("dialog").close();
    const demo = event.target.closest("[data-toast]");
    if (demo) return say(demo.dataset.toast, 4000);
    const value = event.target.closest("[data-copy]");
    if (value) return copy(value.dataset.copy, value.dataset.copy);
    const code = event.target.closest("[data-copy-code]");
    if (code) copy(code.closest(".ds-ex").querySelector("pre").textContent, "kode contoh");
  });
})();
