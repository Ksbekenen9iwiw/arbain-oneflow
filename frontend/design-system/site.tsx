import { useEffect, useState, type ReactNode } from "react";
import { IconMenu } from "@/icons";
import {
  Button,
  Icon,
  IconButton,
  NavItem,
  NavSection,
  Text,
  TextInput,
  VStack,
} from "@/kit";
import { cx } from "@/utils/cx";
import { BrandMark } from "../BrandMark";
import { ThemeSwitch } from "../ThemeSwitch";
import * as foundations from "./foundations";
import * as components from "./components";
import * as patterns from "./patterns";
import type { IconComponent } from "@/kit";
import {
  IconBox,
  IconChat,
  IconColumns,
  IconEye,
  IconFileText,
  IconFlag,
  IconHome,
  IconInbox,
  IconLayers,
  IconLibrary,
  IconPencil,
  IconSidebar,
  IconSliders,
  IconSparkles,
  IconTable,
  IconTarget,
  IconUsers,
} from "@/icons";

interface Entry {
  id: string;
  title: string;
  icon: IconComponent;
  page: () => ReactNode;
}

const GROUPS: { label: string; pages: Entry[] }[] = [
  {
    label: "Mulai",
    pages: [
      {
        id: "ringkasan",
        title: "Ringkasan",
        icon: IconHome,
        page: foundations.Overview,
      },
    ],
  },
  {
    label: "Dasar",
    pages: [
      { id: "logo", title: "Logo", icon: IconFlag, page: foundations.Logo },
      {
        id: "warna",
        title: "Warna",
        icon: IconLayers,
        page: foundations.Colors,
      },
      {
        id: "tipografi",
        title: "Tipografi",
        icon: IconFileText,
        page: foundations.Typography,
      },
      {
        id: "ukuran",
        title: "Jarak dan sudut",
        icon: IconSliders,
        page: foundations.Sizes,
      },
      {
        id: "ikon",
        title: "Ikon",
        icon: IconSparkles,
        page: foundations.Icons,
      },
    ],
  },
  {
    label: "Komponen",
    pages: [
      {
        id: "tombol",
        title: "Tombol",
        icon: IconTarget,
        page: components.Buttons,
      },
      {
        id: "isian",
        title: "Isian",
        icon: IconPencil,
        page: components.Fields,
      },
      {
        id: "pilihan",
        title: "Pilihan",
        icon: IconSliders,
        page: components.Choices,
      },
      {
        id: "status",
        title: "Status",
        icon: IconFlag,
        page: components.Statuses,
      },
      {
        id: "pemberitahuan",
        title: "Pemberitahuan dan toast",
        icon: IconChat,
        page: components.Feedback,
      },
      {
        id: "dialog",
        title: "Dialog",
        icon: IconColumns,
        page: components.Dialogs,
      },
      {
        id: "kosong",
        title: "Kosong dan memuat",
        icon: IconInbox,
        page: components.EmptyAndLoading,
      },
      {
        id: "kartu",
        title: "Kartu dan angka",
        icon: IconBox,
        page: components.Cards,
      },
      {
        id: "tabel",
        title: "Tabel dan daftar",
        icon: IconTable,
        page: components.Tables,
      },
      {
        id: "navigasi",
        title: "Navigasi",
        icon: IconSidebar,
        page: components.Navigation,
      },
      {
        id: "orang",
        title: "Avatar dan tooltip",
        icon: IconUsers,
        page: components.People,
      },
    ],
  },
  {
    label: "Pola",
    pages: [
      {
        id: "role",
        title: "Tata letak per role",
        icon: IconUsers,
        page: patterns.Roles,
      },
      {
        id: "bahasa",
        title: "Bahasa",
        icon: IconLibrary,
        page: patterns.Language,
      },
      {
        id: "aksesibilitas",
        title: "Aksesibilitas",
        icon: IconEye,
        page: patterns.Accessibility,
      },
    ],
  },
];
const PAGES = GROUPS.flatMap((group) => group.pages);

function useHashPage() {
  const read = () =>
    PAGES.find((page) => page.id === location.hash.slice(1)) ?? PAGES[0];
  const [page, setPage] = useState(read);
  useEffect(() => {
    const onChange = () => setPage(read());
    addEventListener("hashchange", onChange);
    return () => removeEventListener("hashchange", onChange);
  }, []);
  return page;
}

function Brand() {
  return (
    <a
      href="#ringkasan"
      aria-label="OneFlow Design System"
      className="flex items-center gap-2 rounded-2lg p-1 outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
    >
      <BrandMark className="size-7 shrink-0" />
      <span className="flex flex-col">
        <span className="font-display text-body-semibold text-text-primary">
          OneFlow
        </span>
        <span className="text-caption-1-regular text-text-secondary">
          Design System
        </span>
      </span>
    </a>
  );
}

export function Site() {
  const current = useHashPage();
  const [query, setQuery] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const index = PAGES.indexOf(current);
  const [previous, next] = [PAGES[index - 1], PAGES[index + 1]];
  const Body = current.page;

  useEffect(() => {
    document.title =
      index === 0
        ? "OneFlow Design System"
        : `${current.title} · OneFlow Design System`;
    setMenuOpen(false);
    document.getElementById("isi")?.scrollTo(0, 0);
  }, [current, index]);

  const needle = query.trim().toLowerCase();
  const groups = GROUPS.map((group) => ({
    ...group,
    pages: group.pages.filter((page) =>
      page.title.toLowerCase().includes(needle),
    ),
  })).filter((group) => group.pages.length);

  return (
    <div className="flex h-dvh min-h-0 w-full flex-col gap-2 bg-background-full md:flex-row md:p-2">
      <header className="flex shrink-0 items-center justify-between border-b border-separator-border bg-background-primary-default px-3 py-2 md:hidden">
        <Brand />
        <IconButton
          label={menuOpen ? "Tutup menu" : "Buka menu"}
          icon={<Icon icon={IconMenu} size="md" />}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(!menuOpen)}
        />
      </header>
      <aside
        className={cx(
          "min-h-0 shrink-0 flex-col gap-3 bg-background-secondary-default p-3 md:flex md:w-64 md:rounded-3xl md:border md:border-border-button-default",
          menuOpen ? "flex flex-1" : "hidden",
        )}
      >
        <div className="hidden md:block">
          <Brand />
        </div>
        <TextInput
          label="Cari halaman"
          isLabelHidden
          type="search"
          startIcon="search"
          placeholder="Cari halaman"
          value={query}
          onChange={setQuery}
        />
        <nav
          aria-label="Design system"
          className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto"
        >
          {groups.map((group) => (
            <div key={group.label} className="flex flex-col gap-0.5">
              <NavSection>{group.label}</NavSection>
              {group.pages.map((page) => (
                <NavItem
                  key={page.id}
                  label={page.title}
                  hint=""
                  icon={page.icon}
                  href={`#${page.id}`}
                  isSelected={page === current}
                />
              ))}
            </div>
          ))}
          {!groups.length && (
            <Text type="supporting">Tidak ada halaman yang cocok.</Text>
          )}
        </nav>
        <VStack gap={2}>
          <ThemeSwitch />
          <Button label="Buka OneFlow" href="/" width="100%" />
        </VStack>
      </aside>
      <main
        id="isi"
        className={cx(
          "min-h-0 min-w-0 flex-1 overflow-y-auto bg-background-primary-default md:rounded-3xl md:border md:border-border-button-default",
          menuOpen && "hidden md:block",
        )}
      >
        <div className="mx-auto flex max-w-4xl flex-col gap-10 p-4 md:p-10">
          <Body />
          <footer className="flex justify-between gap-3 border-t border-separator-border pt-6">
            {previous ? (
              <Button label={`← ${previous.title}`} href={`#${previous.id}`} />
            ) : (
              <span />
            )}
            {next ? (
              <Button label={`${next.title} →`} href={`#${next.id}`} />
            ) : (
              <span />
            )}
          </footer>
        </div>
      </main>
    </div>
  );
}
