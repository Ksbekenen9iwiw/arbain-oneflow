import { useEffect, useRef, useState, type ReactNode } from "react";
import { IconBox, IconChart, IconChevronsUpDown, IconCloudOff, IconDashboard, IconFlag, IconHelp, IconLibrary, IconLock, IconLogout, IconMenu, IconMoon, IconOrders, IconPlus, IconSample, IconSearch, IconShield, IconSidebar, IconSparkles, IconSun, IconUsers } from "@/icons";
import { BrandMark } from "../BrandMark";
import { useContentMotion } from "../motion";
import { RequestFeedback, usePendingFeedback } from "../RequestFeedback";
import {
  Avatar,
  Banner,
  Icon,
  IconButton,
  NavItem,
  NavSection,
  ProgressBar,
  Tooltip,
  VisuallyHidden,
  useToast,
  type IconComponent,
} from "@/kit";
import { Drawer } from "@/components/base/drawer/drawer";
import { SyncDot, SyncPanel, syncSummary, useSync } from "../SyncCenter";
import { dateLabel } from "../ui";
import Assistant from "./assistant/Assistant";
import {
  CommandPalette,
  CommandPaletteItem,
  CommandPaletteSection,
} from "@/components/base/command-palette/command-palette";
import {
  Dropdown,
  DropdownDivider,
  DropdownItem,
  DropdownPopover,
  DropdownTrigger,
} from "@/components/base/dropdown/dropdown";
import { MENU_ITEM, MENU_ITEM_INTERACTIVE } from "@/components/base/dropdown/menu-styles";
import { Kbd } from "@/components/base/kbd/kbd";
import { cx } from "@/utils/cx";
import { useResponsive } from "../ui";
import { useApp } from "../router";
import { useReturnHighlight } from "../continuity";
import Walkthrough, { canStartTour } from "../Walkthrough";
import { useThemeMode } from "../ThemeSwitch";

const MENU_ICON = "size-4 shrink-0 text-foreground-icon-secondary";

interface NavEntry {
  id: string;
  label: string;
  hint: string;
  icon: IconComponent;
  href: string;
  isSelected: boolean;
  tourId?: string;
  /** "admin" rows are set apart and dimmed: needed rarely, not part of the daily work. */
  group?: "work" | "admin";
  count?: number;
}

export default function Shell({ children }: { children: ReactNode }) {
  const { page, revision, busy, issue, requestKind, refreshing, leaveAndSubmit, navigate } =
    useApp();
  useReturnHighlight(page.url);
  const { isMobile } = useResponsive();
  const { isDark, toggleMode } = useThemeMode();
  const [tourRequest, setTourRequest] = useState(0);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isAssistantOpen, setIsAssistantOpen] = useState(false);
  const canAsk = (page.data.assistant_suggestions || []).length > 0;
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  const [isAccountOpen, setIsAccountOpen] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const toast = useToast();
  const syncState = useSync();
  const [isSyncOpen, setIsSyncOpen] = useState(false);
  useEffect(() => {
    const open = () => setIsSyncOpen(true);
    window.addEventListener("oneflow:queued", open);
    return () => window.removeEventListener("oneflow:queued", open);
  }, []);

  // Successful saves confirm themselves in a toast and never push content down.
  useEffect(() => {
    for (const message of page.messages)
      if (message.type === "success")
        toast({ body: message.text, status: "success" });
  }, [revision]);

  const path = page.url.split("?")[0];
  useContentMotion(contentRef, `${page.screen}:${path}`, "page");
  useEffect(() => setIsDrawerOpen(false), [page.url]);

  const pendingStage = usePendingFeedback(busy);
  const pendingLabel =
    requestKind === "write" ? "Menyimpan perubahan" : "Memuat halaman";
  const slowLabel =
    requestKind === "write"
      ? "Masih menunggu konfirmasi. Jangan kirim ulang atau tutup halaman."
      : "Memuat lebih lama dari biasanya.";

  const accountName = page.user?.name || "Pengguna";
  const role = page.role;
  const roleLabel =
    role === "MANAGER"
      ? "Manajer"
      : role === "WAREHOUSE"
        ? "Tim gudang"
        : "Tim sales";
  const canTour = canStartTour(page.screen);

  const nav: NavEntry[] = [
    {
      id: "/",
      label: "Dashboard",
      hint: "Ringkasan kerja harian, prioritas & pantauan apotek",
      icon: IconDashboard,
      href: "/",
      isSelected: path === "/",
      tourId: "nav-dashboard",
    },
    ...(role === "MANAGER"
      ? [
          {
            id: "/attention/",
            label: "Perlu perhatian",
            hint: "Produk dan outlet titip jual yang melambat, serta peluang",
            icon: IconFlag,
            href: "/attention/",
            isSelected: path === "/attention/",
            count: Number(page.data.attention_count) || 0,
          },
        ]
      : []),
    ...(role !== "WAREHOUSE"
      ? [
          {
            id: "/customers/",
      group: "work" as const,
            label: "Pelanggan",
            hint: "Daftar apotek & mitra, aktivitas, serta stok titipan",
            icon: IconUsers,
            href: "/customers/",
            isSelected:
              path.startsWith("/customers") || path.startsWith("/activities"),
            tourId: "nav-customers",
          },
        ]
      : []),
    {
      id: "/orders/",
      group: "work" as const,
      label: "Pesanan",
      hint: "Daftar pesanan, konfirmasi, dan status pengiriman",
      icon: IconOrders,
      href: "/orders/",
      isSelected: path.startsWith("/orders"),
      tourId: "nav-orders",
    },
    {
      id: "/samples/",
      group: "work" as const,
      label: "Pengajuan sampel",
      hint: "Pengajuan, pengiriman & hasil evaluasi sampel",
      icon: IconSample,
      href: "/samples/",
      isSelected: path.startsWith("/samples"),
      tourId: "nav-samples",
    },
    {
      id: "/stock/",
      group: "work" as const,
      label: "Produk & stok",
      hint: "Stok produk gudang, pengadaan & riwayat mutasi",
      icon: IconBox,
      href: "/stock/",
      isSelected: path.startsWith("/stock") || path.startsWith("/products"),
      tourId: "nav-stock",
    },
    ...(page.data.can_view_company_archive
      ? [
          {
            id: "/company-data/",
            label: "Data perusahaan",
            hint: "Laporan dan dokumen asli CV Arba’in",
            icon: IconLibrary,
            href: "/company-data/",
            isSelected: path === "/company-data/",
            group: "admin" as const,
          },
        ]
      : []),
    ...(role === "MANAGER"
      ? [
          {
            id: "/team/",
            label: "Pengguna",
            hint: "Tambah pengguna, buat ulang password, unduh cadangan data",
            icon: IconShield,
            href: "/team/",
            isSelected: path.startsWith("/team/"),
            group: "admin" as const,
          },
          {
            id: "/assistant/usage/",
            label: "Pemakaian AI",
            hint: "Jumlah pertanyaan Tanya OneFlow, batas, dan perkiraan biaya",
            icon: IconChart,
            href: "/assistant/usage/",
            isSelected: path.startsWith("/assistant/"),
            group: "admin" as const,
          },
        ]
      : []),
  ];

  // Shortcuts to the "create" flows each role actually owns.
  const actions =
    role === "WAREHOUSE"
      ? []
      : [
          { id: "/orders/new/", label: "Buat pesanan baru" },
          { id: "/customers/new/", label: "Tambah pelanggan" },
          { id: "/samples/new/", label: "Ajukan sampel" },
        ];

  const startTour = () => {
    setIsCollapsed(false);
    setIsDrawerOpen(false);
    setTourRequest((value) => value + 1);
  };
  const logout = () => {
    const data = new FormData();
    data.set("csrfmiddlewaretoken", page.csrf);
    void leaveAndSubmit("/logout/", data);
  };

  const sync = syncSummary(syncState);
  const syncNeedsYou = !syncState.online || syncState.rejected.length > 0;
  const showRole = accountName.trim().toLowerCase() !== roleLabel.toLowerCase();
  const closeDrawer = () => setIsDrawerOpen(false);

  const sidebar = (collapsed: boolean, inDrawer: boolean) => (
    <div className="flex h-full min-h-0 flex-col justify-between gap-3">
      <div className="flex min-h-0 flex-col gap-3">
        <div
          className={cx(
            "flex items-center gap-2",
            collapsed ? "flex-col" : "justify-between",
          )}
        >
          <a
            href="/"
            aria-label="OneFlow, ke Dashboard"
            className="flex h-8 min-w-0 items-center gap-2.5 rounded-2lg px-2 outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
          >
            <BrandMark className="size-5 shrink-0" />
            {!collapsed && (
              <span className="font-display text-headline-semibold text-text-primary">
                OneFlow
              </span>
            )}
          </a>
          {!inDrawer && (
            <IconButton
              label={collapsed ? "Buka sidebar" : "Ringkas sidebar"}
              tooltip={collapsed ? "Buka sidebar" : "Ringkas sidebar"}
              size="sm"
              variant="ghost"
              icon={<Icon icon={IconSidebar} />}
              aria-expanded={!collapsed}
              aria-controls="workspace-navigation"
              onClick={() => setIsCollapsed(!collapsed)}
            />
          )}
        </div>
        <div className="flex flex-col gap-0.5">
          <NavItem
            label="Cari atau lompat"
            hint="Cari halaman atau tindakan"
            icon={IconSearch}
            collapsed={collapsed}
            trailing={<Kbd>Ctrl K</Kbd>}
            onClick={() => {
              closeDrawer();
              setIsPaletteOpen(true);
            }}
          />
          {canAsk && (
            <NavItem
              label="Tanya OneFlow"
              hint="Tanya soal data OneFlow dengan bahasa sehari-hari"
              icon={IconSparkles}
              collapsed={collapsed}
              onClick={() => {
                closeDrawer();
                setIsAssistantOpen(true);
              }}
            />
          )}
        </div>
        <nav
          aria-label="Workspace"
          className="flex min-h-0 flex-col gap-0.5 overflow-y-auto"
        >
          {nav
            .filter((item) => !item.group)
            .map(({ group, ...item }) => (
              <NavItem key={item.id} {...item} collapsed={collapsed} />
            ))}
          <NavSection collapsed={collapsed}>Operasional</NavSection>
          {nav
            .filter((item) => item.group === "work")
            .map(({ group, ...item }) => (
              <NavItem key={item.id} {...item} collapsed={collapsed} />
            ))}
          {nav.some((item) => item.group === "admin") && (
            <>
              <NavSection collapsed={collapsed}>Admin</NavSection>
              {nav
                .filter((item) => item.group === "admin")
                .map(({ group, ...item }) => (
                  <NavItem key={item.id} {...item} collapsed={collapsed} quiet />
                ))}
            </>
          )}
        </nav>
      </div>
      <div className="flex flex-col gap-1">
        <button
          type="button"
          aria-label={`Antrean sinkron: ${sync.label}`}
          onClick={() => {
            closeDrawer();
            setIsSyncOpen(true);
          }}
          className={cx(
            "flex shrink-0 cursor-pointer items-center gap-3 overflow-hidden rounded-2lg px-2.5 text-start outline-none",
            "transition-colors focus-visible:ring-2 focus-visible:ring-border-focus-ring",
            collapsed ? "w-9" : "w-full",
            syncNeedsYou
              ? cx(
                  "h-8 text-body-medium",
                  syncState.online
                    ? "bg-status-rose-background text-status-rose-text"
                    : "bg-status-orange-background text-status-orange-text",
                )
              : "h-6 text-caption-1-regular text-text-tertiary hover:text-text-secondary",
          )}
        >
          {syncNeedsYou ? (
            <IconCloudOff aria-hidden className="size-4 shrink-0" />
          ) : (
            <span className="flex size-4 shrink-0 items-center justify-center">
              <SyncDot state={syncState} className="size-1.5" />
            </span>
          )}
          {!collapsed && <span className="truncate">{sync.label}</span>}
        </button>
        <Dropdown isOpen={isAccountOpen} onOpenChange={setIsAccountOpen}>
          <DropdownTrigger
            data-tour="help"
            aria-label={`Menu akun ${accountName}`}
            className={cx(
              "flex h-10 shrink-0 items-center gap-2 overflow-hidden rounded-2lg px-1.5 text-start transition-colors hover:bg-background-secondary-default",
              collapsed ? "w-9" : "w-full",
              isAccountOpen && "bg-background-secondary-default",
            )}
          >
            <Avatar name={accountName} size="sm" tooltip={false} />
            {!collapsed && (
              <>
                <span className="flex min-w-0 flex-1 items-baseline gap-2">
                  <span className="truncate text-body-medium text-text-primary">
                    {accountName}
                  </span>
                  {showRole && (
                    <span className="shrink-0 text-caption-1-regular text-text-tertiary">
                      {roleLabel}
                    </span>
                  )}
                </span>
                <IconChevronsUpDown
                  aria-hidden
                  className="me-1 size-4 shrink-0 text-foreground-icon-tertiary"
                />
              </>
            )}
          </DropdownTrigger>
          <DropdownPopover
            aria-label="Menu akun"
            placement="top start"
            className="w-56"
          >
            <a
              href="/account/password/"
              onClick={() => setIsAccountOpen(false)}
              className={cx(
                MENU_ITEM,
                MENU_ITEM_INTERACTIVE,
                "gap-3 text-body-medium focus-visible:ring-2 focus-visible:ring-border-focus-ring",
              )}
            >
              <IconLock aria-hidden className={MENU_ICON} />
              Ganti password
            </a>
            <DropdownItem
              className={cx(
                "gap-3 text-body-medium",
                !canTour && "cursor-not-allowed opacity-45",
              )}
              onSelect={() => {
                if (!canTour) return;
                setIsAccountOpen(false);
                startTour();
              }}
            >
              <IconHelp aria-hidden className={MENU_ICON} />
              <span className="flex min-w-0 flex-col">
                Panduan aplikasi
                {!canTour && (
                  <span className="text-caption-1-regular text-text-tertiary">
                    Tersedia di Dashboard, Pelanggan, Pesanan, Sampel & Stok
                  </span>
                )}
              </span>
            </DropdownItem>
            <DropdownItem
              className="gap-3 text-body-medium"
              onSelect={toggleMode}
            >
              {isDark ? (
                <IconSun aria-hidden className={MENU_ICON} />
              ) : (
                <IconMoon aria-hidden className={MENU_ICON} />
              )}
              {isDark ? "Tema terang" : "Tema gelap"}
            </DropdownItem>
            <DropdownDivider />
            <DropdownItem
              className="gap-3 text-body-medium"
              onSelect={() => {
                setIsAccountOpen(false);
                logout();
              }}
            >
              <IconLogout aria-hidden className={MENU_ICON} />
              Keluar
            </DropdownItem>
          </DropdownPopover>
        </Dropdown>
      </div>
    </div>
  );

  const collapsed = !isMobile && isCollapsed;
  return (
    <div className="flex h-dvh min-h-0 w-full gap-2 bg-background-full p-0 md:p-2">
      {!isMobile && (
        <aside
          id="workspace-navigation"
          className={cx(
            "oneflow-nav flex h-full shrink-0 flex-col overflow-hidden px-1 pt-2 pb-1",
            "transition-[width] duration-300 ease-in-out",
            collapsed ? "w-11" : "w-60",
          )}
        >
          {sidebar(collapsed, false)}
        </aside>
      )}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {isMobile && (
          <header className="oneflow-nav flex shrink-0 items-center justify-between gap-2 border-b border-separator-border bg-background-primary-default px-3 py-2">
            <IconButton
              label="Buka menu"
              variant="ghost"
              icon={<Icon icon={IconMenu} />}
              onClick={() => setIsDrawerOpen(true)}
            />
            <a
              href="/"
              className="flex items-center gap-2 font-display text-headline-semibold text-text-primary"
            >
              <BrandMark className="size-6" />
              OneFlow
            </a>
            <div className="flex items-center">
              <button
                type="button"
                aria-label={`Antrean sinkron: ${syncSummary(syncState).label}`}
                onClick={() => setIsSyncOpen(true)}
                className="flex size-9 cursor-pointer items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
              >
                <SyncDot state={syncState} className="size-2.5" />
              </button>
              {canAsk && (
                <IconButton
                  label="Tanya OneFlow"
                  variant="ghost"
                  icon={<Icon icon={IconSparkles} />}
                  onClick={() => setIsAssistantOpen(true)}
                />
              )}
              <IconButton
                label="Cari atau lompat ke halaman"
                variant="ghost"
                icon={<Icon icon={IconSearch} />}
                onClick={() => setIsPaletteOpen(true)}
              />
            </div>
          </header>
        )}
        {(!syncState.online || page.savedAt) && (
          <div role="status" className="oneflow-enter shrink-0 pb-2">
            <Banner
              container="section"
              status="warning"
              title={`${syncState.online ? "Salinan perangkat" : "Tanpa koneksi"}. Data per ${dateLabel(page.savedAt || page.now, true)}, bisa sudah berubah.`}
              description={syncState.online
                ? "Muat ulang untuk mengambil data terbaru. Stok dan status diputuskan server."
                : "Yang kamu isi disimpan di perangkat dan dikirim saat tersambung. Stok dan status diputuskan server."}
            />
          </div>
        )}
        {issue ? (
          <div className="shrink-0 pb-2">
            <RequestFeedback container="section" />
          </div>
        ) : pendingStage === "slow" ? (
          <div role="status" className="oneflow-enter shrink-0 pb-2">
            <Banner
              container="section"
              status="info"
              title={pendingLabel}
              description={slowLabel}
            />
          </div>
        ) : null}
        <main
          ref={contentRef}
          aria-busy={busy}
          className="oneflow-page relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background-primary-default md:rounded-3xl md:border md:border-border-button-default md:shadow-xs"
        >
          {/* Moving to another view shows its skeleton instead; the bar is for saving and for refreshing the same view. */}
          {pendingStage !== "idle" && (requestKind === "write" || refreshing) && (
            <div className="pointer-events-none absolute inset-x-0 top-0 z-10">
              <ProgressBar label={pendingLabel} isLabelHidden isIndeterminate />
            </div>
          )}
          {page.messages.some((m) => m.type !== "success") && (
            <div className="flex shrink-0 flex-col gap-2 p-3 pb-0">
              {page.messages.map((m, i) =>
                m.type === "success" ? null : (
                  <Banner
                    key={`${revision}:${i}`}
                    status={
                      m.type === "error"
                        ? "error"
                        : m.type === "warning"
                          ? "warning"
                          : "info"
                    }
                    title={m.text}
                    role={m.type === "error" ? "alert" : "status"}
                  />
                ),
              )}
            </div>
          )}
          {children}
        </main>
      </div>
      <SyncPanel state={syncState} isOpen={isSyncOpen} onOpenChange={setIsSyncOpen} />
      {isMobile && (
        <Drawer
          placement="start"
          size="sm"
          aria-label="Menu OneFlow"
          isOpen={isDrawerOpen}
          onOpenChange={setIsDrawerOpen}
          className="p-2"
        >
          {sidebar(false, true)}
        </Drawer>
      )}
      {canAsk && (
        <Assistant isOpen={isAssistantOpen} onOpenChange={setIsAssistantOpen} />
      )}
      <CommandPalette
        isOpen={isPaletteOpen}
        onOpenChange={setIsPaletteOpen}
        aria-label="Cari atau lompat"
        placeholder="Ketik nama halaman atau tindakan…"
        emptyState="Tidak ada hasil"
        footer={false}
        onAction={(key) => {
          const id = String(key);
          if (id === "theme") toggleMode();
          else if (id === "tour") startTour();
          else if (id === "logout") logout();
          else void navigate(id);
        }}
      >
        <CommandPaletteSection title="Buka halaman">
          {nav.map((item) => (
            <CommandPaletteItem key={item.id} id={item.id} icon={item.icon}>
              {item.label}
            </CommandPaletteItem>
          ))}
        </CommandPaletteSection>
        {actions.length > 0 && (
          <CommandPaletteSection title="Tindakan cepat">
            {actions.map((item) => (
              <CommandPaletteItem key={item.id} id={item.id} icon={IconPlus}>
                {item.label}
              </CommandPaletteItem>
            ))}
          </CommandPaletteSection>
        )}
        <CommandPaletteSection title="Lainnya">
          <CommandPaletteItem id="theme" icon={IconMoon}>
            Ganti tema terang/gelap
          </CommandPaletteItem>
          {canTour && (
            <CommandPaletteItem id="tour" icon={IconHelp}>
              Panduan halaman ini
            </CommandPaletteItem>
          )}
          <CommandPaletteItem id="logout" icon={IconLogout}>
            Keluar dari akun
          </CommandPaletteItem>
        </CommandPaletteSection>
      </CommandPalette>
      <VisuallyHidden role="status">
        {pendingStage === "loading" ? pendingLabel : ""}
      </VisuallyHidden>
      <Walkthrough
        key={`${page.user?.id}:${page.role}`}
        request={tourRequest}
      />
    </div>
  );
}
