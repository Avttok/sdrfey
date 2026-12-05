import Link from "next/link";
import { orderNav, visibleNav } from "@/config/nav";
import { resolveAccent } from "@/config/theme";
import type { CurrentUser } from "@/modules/auth/guard";
import { AdminViewSwitch } from "./admin-view-switch";
import { Logo } from "./logo";
import { NavLinks } from "./nav-links";
import { MobileNav } from "./mobile-nav";
import { SideBar } from "./side-bar";
import { UserMenu } from "./user-menu";
import { NotificationBell } from "./notification-bell";
import { GlobalSearch } from "./global-search";

function navFor(user: CurrentUser, hideDial = false) {
  return orderNav(visibleNav(user.permissions, user.isAdmin).filter((i) => i.href !== "/conta" && !(hideDial && i.href.startsWith("/dial-burner"))), user.navOrder).map((i) => i.href);
}

/** Barra horizontal no topo. Com a barra lateral ativa, só aparece em telas pequenas. */
export function AppHeader({ user, badges = {}, groupNav = true, navAlign = 0, hideDial = false }: { hideDial?: boolean; user: CurrentUser; badges?: Record<string, number>; groupNav?: boolean; navAlign?: number }) {
  const accent = resolveAccent(user.accent, user.shownRoles);
  return (
    <header data-nav className={`sticky top-0 z-20 border-b border-line bg-panel ${user.navLayout === "side" ? "lg:hidden" : ""}`}>
      <div className="mx-auto flex w-full max-w-[92rem] items-center gap-x-3 px-3 py-2.5 sm:px-5 lg:px-6">
        <Link href="/painel" aria-label="SDR FEY, ir para o início" className="flex items-center transition hover:scale-[1.03]"><Logo /></Link>
        <MobileNav hrefs={navFor(user, hideDial)} badges={badges} grouped={groupNav} custom={user.navCustom} tree={user.navTree} />
        <div className="hidden min-w-0 flex-1 lg:block"><NavLinks align={navAlign} hrefs={navFor(user, hideDial)} badges={badges} grouped={groupNav} custom={user.navCustom} tree={user.navTree} /></div>
        <div className="ml-auto flex items-center gap-2 lg:ml-0">
        {user.isAdmin && <div className="hidden sm:block"><AdminViewSwitch mode={user.adminView} /></div>}
        <GlobalSearch />
        <NotificationBell />
        <UserMenu name={user.name} username={user.username} hex={accent.hex} onHex={accent.onAccent} accentKey={accent.key} roles={user.shownRoles} isAdmin={user.isAdmin} avatar={user.avatar} banner={user.banner} />
        </div>
      </div>
    </header>
  );
}

/** Barra vertical à esquerda (só em telas largas). */
export function SideBarFor({ user, badges = {}, groupNav = true, flip = false, hideDial = false }: { hideDial?: boolean; flip?: boolean; user: CurrentUser; badges?: Record<string, number>; groupNav?: boolean }) {
  const accent = resolveAccent(user.accent, user.shownRoles);
  return <SideBar flip={flip} hrefs={navFor(user, hideDial)} name={user.name} username={user.username} hex={accent.hex} onHex={accent.onAccent} accentKey={accent.key} roles={user.shownRoles} isAdmin={user.isAdmin} avatar={user.avatar} banner={user.banner} initialCollapsed={user.navCollapsed} badges={badges} grouped={groupNav} custom={user.navCustom} tree={user.navTree} />;
}
