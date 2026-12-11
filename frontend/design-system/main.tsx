import { createRoot } from "react-dom/client";
import "../styles/globals.css";
import { I18nProvider } from "react-aria-components";
import { Toaster } from "@/components/base/toast/toast";
import { ThemeModeProvider } from "../ThemeSwitch";
import { Site } from "./site";

createRoot(document.getElementById("design-system-root")!).render(
  <I18nProvider locale="id-ID">
    <ThemeModeProvider>
      <Site />
      <Toaster aria-label="Pemberitahuan" closeLabel="Tutup" />
    </ThemeModeProvider>
  </I18nProvider>,
);
