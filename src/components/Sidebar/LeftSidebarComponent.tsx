import {
    BookOutlined,
    CrownOutlined,
    DashboardOutlined,
    EnvironmentOutlined,
    FireOutlined,
    LogoutOutlined,
    MenuFoldOutlined,
    MenuUnfoldOutlined,
    PlayCircleOutlined,
    RiseOutlined,
    ReadOutlined,
    SafetyCertificateOutlined,
    TeamOutlined,
    TrophyOutlined,
    WalletOutlined,
} from "@ant-design/icons";
import type { MenuProps } from "antd";
import { Avatar, Button, Layout, Menu, Modal, Tooltip } from "antd";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuthHook } from "../../hooks/useAuthHook";
import { setActiveMainTab } from "../../state/features/tournaments/tournamentUISlice";
import { selectLoginInfo, selectUserImage } from "../../state/slices/loginInfoSlice";
import { canConductMatches } from "../../utils/roleUtils";
import { initialsOf } from "../Tournaments/squadUtils";
import companyLogo from "./../../assets/logo.png";
import {
  buildTournamentFixtureItems,
  fixtureRouteKey,
  parseTournamentPageKey,
  tournamentSubmenuKey,
} from "./tournamentFixtureMenu";
import { useManagedTournamentFixtures } from "./useManagedTournamentFixtures";
// Styles: theme/sidebar.css, loaded once in index.tsx.

const { Sider } = Layout;
type MenuItem = Required<MenuProps>["items"][number];
function getItem(
  label: React.ReactNode,
  key: React.Key,
  icon?: React.ReactNode,
  children?: MenuItem[],
  type?: "group",
  disabled?: boolean
): MenuItem {
  return {
    key,
    icon,
    children,
    label,
    type,
    disabled,
  } as MenuItem;
}

/** A labelled section of the menu. Collapsed, the label becomes a thin divider. */
const group = (key: string, label: string, children: MenuItem[]): MenuItem =>
  ({ type: "group", key, label, children } as MenuItem);

/**
 * Maps a leaf route path to the submenu key(s) that must be open for that
 * route to be visible in the inline menu. Nested routes list every ancestor
 * (outermost first) so the whole branch expands on a deep link.
 */
const ROUTE_ANCESTORS: Record<string, string[]> = {
  "/player": ["setupSubMenu"],
  "/players": ["setupSubMenu"],
  "/player-statistics": ["setupSubMenu"],
  "/player-comparison": ["setupSubMenu"],
  "/player-attendance": ["setupSubMenu"],
  "/ac/voucher-types": ["financeSubMenu", "ConfigurationSubMenu"],
  "/ac/natures": ["financeSubMenu", "ConfigurationSubMenu"],
  "/ac/charts": ["financeSubMenu", "ConfigurationSubMenu"],
  "/ac/cost-types": ["financeSubMenu", "ConfigurationSubMenu"],
  "/ac/collections": ["financeSubMenu"],
  "/ac/bill-payments": ["financeSubMenu"],
  "/ac/vouchers": ["financeSubMenu", "VoucherSubMenu"],
  "/ac/transaction-logs": ["financeSubMenu"],
  "/ac/reports/financial-health": ["financeSubMenu", "acReportsSubMenu"],
  "/ac/reports/my-cash-in-hand": ["financeSubMenu", "acReportsSubMenu"],
  "/ac/reports/accounts-summary": ["financeSubMenu", "acReportsSubMenu"],
  "/ac/reports/balance-summary": ["financeSubMenu", "acReportsSubMenu"],
  "/ac/reports/balance-sheet": ["financeSubMenu", "acReportsSubMenu"],
  "/ac/reports/contributions": ["financeSubMenu", "acReportsSubMenu"],
  "/ac/reports/bill-payments": ["financeSubMenu", "acReportsSubMenu"],
};

/** The rankings page's views, each a link of its own: the page reads its view from the query. */
const RANKINGS_LINKS: Array<[string, string]> = [
  ["Overview", "/rankings"],
  ["Monthly ranking", "/rankings?board=month"],
  ["Player of the Month", "/rankings?tab=potm"],
  ["MOTM leaderboard", "/rankings?tab=motm"],
  ["Top goal scorers", "/rankings?tab=goals"],
  ["Top assist providers", "/rankings?tab=assists"],
  ["Best goalkeepers", "/rankings?tab=keepers"],
  ["Fair play ranking", "/rankings?tab=fairplay"],
];
RANKINGS_LINKS.forEach(([, key]) => {
  ROUTE_ANCESTORS[key] = ["rankingsSubMenu"];
});

/** The rankings link for where the page is: its tab, else its monthly board, else the overview. */
const rankingsKey = (search: string): string => {
  const params = new URLSearchParams(search);
  const tab = params.get("tab");
  if (tab && RANKINGS_LINKS.some(([, key]) => key === `/rankings?tab=${tab}`)) return `/rankings?tab=${tab}`;
  if (params.get("board") === "month") return "/rankings?board=month";
  return "/rankings";
};

const getAncestorKeys = (pathname: string): string[] => ROUTE_ANCESTORS[pathname] ?? [];

/** Sections whose detail pages keep the section's own entry highlighted. */
const SECTION_ROOTS = ["/resources", "/tournaments"];

/** Highest role first, for the one chip the profile card has room for. */
const ROLE_ORDER = ["SUPERADMIN", "ADMIN", "COORDINATOR", "ACCOUNTANT", "PLAYER"];
const ROLE_LABEL: Record<string, string> = { SUPERADMIN: "Super admin" };
const roleLabel = (role: string) =>
  ROLE_LABEL[role] ?? role.charAt(0) + role.slice(1).toLowerCase().replace(/_/g, " ");
const roleRank = (role: string) => {
  const i = ROLE_ORDER.indexOf(role);
  return i < 0 ? ROLE_ORDER.length : i;
};

interface LeftSidebarComponentProps {
  collapsed: boolean;
  onToggleCollapse: (value: boolean) => void;
  isDarkMode: boolean;
}

const LeftSidebarComponent: React.FC<LeftSidebarComponentProps> = ({
  collapsed,
  onToggleCollapse,
  isDarkMode,
}) => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const location = useLocation();
  const loginInfo = useSelector(selectLoginInfo);
  const userImage = useSelector(selectUserImage);
  const { logout } = useAuthHook();

  // Root path renders the Dashboard, so highlight the Dashboard item there.
  const currentPath =
    location.pathname === "/" ? "/dashboard" : location.pathname;
  // A detail page (a resource, a tournament's RSVP or team building) keeps its section highlighted.
  const selectedKey =
    currentPath === "/rankings"
      ? rankingsKey(location.search)
      : currentPath.startsWith("/rankings/")
        ? "/rankings"
        : SECTION_ROOTS.find((root) => currentPath.startsWith(`${root}/`)) ?? currentPath;
  const [isMobile, setIsMobile] = useState(false);
  const [openKeys, setOpenKeys] = useState<string[]>(() =>
    getAncestorKeys(selectedKey)
  );

  const isUserAdmin =
    loginInfo.roles.includes("ADMIN") || loginInfo.roles.includes("SUPERADMIN");

  // The people who might hold club cash, and so have a balance of their own to look at.
  const holdsClubCash = isUserAdmin || loginInfo.roles.includes("ACCOUNTANT");

  // Cost types are the categories spending is filed under, so the accountant keeps them alongside
  // the admins. Mirrored by @PreAuthorize on CostTypeController.
  const canManageCostTypes = isUserAdmin || loginInfo.roles.includes("ACCOUNTANT");

  // The people who start, score and complete matches (admins, super admins, coordinators) get the
  // upcoming and ongoing tournaments' matches right here, one click from each match's page.
  const canRunMatches = canConductMatches(loginInfo.roles);
  const managedTournaments = useManagedTournamentFixtures(canRunMatches);

  const items: MenuProps["items"] = [
    group("grp-matchday", "Matchday", [
      getItem("Dashboard", "/dashboard", <DashboardOutlined />),
      getItem("Match Center", "/tournament-viewer", <PlayCircleOutlined />),
      // Each used to be a submenu holding a single link of the same name.
      getItem("Tournaments", "/tournaments", <TrophyOutlined />),
      getItem("Venues", "/venues", <EnvironmentOutlined />),
    ]),
    ...(canRunMatches && managedTournaments.length > 0
      ? [group("grp-run-matches", "Manage Matches", buildTournamentFixtureItems(managedTournaments))]
      : []),
    group("grp-squad", "Squad", [
      getItem("Players", "setupSubMenu", <TeamOutlined />, [
        getItem(
          "Player Registration",
          "/player",
          null,
          undefined,
          undefined,
          !isUserAdmin
        ),
        getItem("Player List", "/players"),
        getItem("Player Statistics", "/player-statistics"),
        getItem("Compare Players", "/player-comparison"),
        getItem("Attendance", "/player-attendance"),
      ]),
      getItem(
        "Rankings",
        "rankingsSubMenu",
        <RiseOutlined />,
        RANKINGS_LINKS.map(([label, key]) => getItem(label, key))
      ),
      getItem("Hall of Fame", "/hall-of-fame", <CrownOutlined />),
      getItem("Auction", "/auction", <FireOutlined />),
    ]),
    group("grp-club", "Club", [
      getItem("Finance", "financeSubMenu", <WalletOutlined />, [
        getItem("Configuration", "ConfigurationSubMenu", null, [
          getItem("Voucher Types", "/ac/voucher-types", null, undefined, undefined, !isUserAdmin),
          getItem("AC Natures", "/ac/natures", null, undefined, undefined, !isUserAdmin),
          getItem("Chart of Account", "/ac/charts", null, undefined, undefined, !isUserAdmin),
          getItem("Cost Types", "/ac/cost-types", null, undefined, undefined, !canManageCostTypes),
        ]),
        getItem("Collections (+)", "/ac/collections"),
        getItem("Bill Payment (-)", "/ac/bill-payments"),
        getItem("Voucher", "VoucherSubMenu", null, [
          getItem("Voucher Register", "/ac/vouchers"),
        ]),
        getItem("Transaction Log", "/ac/transaction-logs"),
        getItem("Accounts Reports", "acReportsSubMenu", null, [
          // Open to every member: the club publishes its position, spending and who is behind on
          // dues to the whole squad rather than to admins alone.
          getItem("Financial Health", "/ac/reports/financial-health"),
          // Only for members who might be holding money. Everyone else has no balance of their own,
          // and sees the club-wide split on Financial Health instead.
          getItem("My Cash in Hand", "/ac/reports/my-cash-in-hand", null, undefined, undefined, !holdsClubCash),
          getItem("Accounts Report", "/ac/reports/accounts-summary"),
          getItem("Balances Summary", "/ac/reports/balance-summary"),
          getItem("Balances Sheet", "/ac/reports/balance-sheet"),
          getItem("Contribution Report", "/ac/reports/contributions"),
          getItem("Bill Payment Report", "/ac/reports/bill-payments"),
        ]),
      ]),
      getItem("Club Rules", "/club-rules", <BookOutlined />),
      getItem("Resources", "/resources", <ReadOutlined />),
      getItem("Role Management", "/role-management", <SafetyCertificateOutlined />),
    ]),
  ];

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 768);
    };

    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  // Reveal the active branch on navigation without collapsing anything the
  // user opened manually.
  useEffect(() => {
    const ancestors = getAncestorKeys(selectedKey);
    if (ancestors.length === 0) return;
    setOpenKeys((prev) =>
      Array.from(new Set([...prev, ...ancestors]))
    );
  }, [selectedKey]);

  // A tournament being played starts out open, once each; after that it is the user's call.
  const autoOpenedTournaments = useRef(new Set<string>());
  useEffect(() => {
    const fresh = managedTournaments
      .filter((m) => m.inPlay)
      .map((m) => tournamentSubmenuKey(m.tournament.id))
      .filter((key) => !autoOpenedTournaments.current.has(key));
    if (fresh.length === 0) return;
    fresh.forEach((key) => autoOpenedTournaments.current.add(key));
    setOpenKeys((prev) => Array.from(new Set([...prev, ...fresh])));
  }, [managedTournaments]);

  // On a match's page, its tournament opens so the match shows as selected.
  const currentMatchTournamentKey = useMemo(() => {
    const owner = managedTournaments.find((m) =>
      m.fixtures?.some((f) => fixtureRouteKey(f.id) === selectedKey)
    );
    return owner ? tournamentSubmenuKey(owner.tournament.id) : null;
  }, [managedTournaments, selectedKey]);

  useEffect(() => {
    if (!currentMatchTournamentKey) return;
    setOpenKeys((prev) =>
      prev.includes(currentMatchTournamentKey) ? prev : [...prev, currentMatchTournamentKey]
    );
  }, [currentMatchTournamentKey]);

  const onClick: MenuProps["onClick"] = (e) => {
    const tournamentPage = parseTournamentPageKey(e.key);
    if (tournamentPage) {
      // The tournament page keeps its tab in the store; choose it before going there.
      dispatch(setActiveMainTab(tournamentPage.tab));
      navigate(`/tournaments/team-building/${tournamentPage.tournamentId}`);
    } else {
      navigate(e.key);
    }
    // Close sidebar on mobile after navigation
    if (isMobile) {
      onToggleCollapse(true);
    }
  };

  const onOpenChange: MenuProps["onOpenChange"] = (keys) => {
    setOpenKeys(keys as string[]);
  };

  // One chip for the highest role; the full list is in the tooltip.
  const roles = useMemo(
    () => [...(loginInfo?.roles ?? [])].filter(Boolean).sort((a, b) => roleRank(a) - roleRank(b)),
    [loginInfo?.roles]
  );
  const primaryRole = roles[0];
  const allRoles = roles.map(roleLabel).join(", ") || "Member";
  const userName = loginInfo?.username || "User";

  // No hover tooltips in the phone drawer: a tap opens one, and when the drawer then slides away
  // the tooltip is left floating on the page. Every button there has an aria-label instead.
  const hint = (text: string) => (isMobile ? undefined : text);

  const goToProfile = () => {
    navigate("/profile");
    if (isMobile) onToggleCollapse(true);
  };

  const confirmLogout = () => {
    Modal.confirm({
      title: "Confirm Logout",
      content: "Are you sure you want to logout?",
      okText: "Yes",
      cancelText: "No",
      onOk: () => {
        logout();
      },
    });
  };

  const siderClass = [
    "brfc-side",
    isDarkMode ? "brfc-side--dark" : "brfc-side--light",
    collapsed ? "is-collapsed" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <>
      {/* Mobile overlay */}
      {isMobile && !collapsed && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.5)',
            zIndex: 999,
          }}
          onClick={() => onToggleCollapse(true)}
        />
      )}

      <Sider
        width={260}
        className={siderClass}
        theme={isDarkMode ? "dark" : "light"}
        breakpoint="lg"
        onBreakpoint={(broken: any) => {
          // Auto collapse on mobile
          if (broken && !collapsed) {
            onToggleCollapse(true);
          }
        }}
        onCollapse={(collapsed: any, type: any) => {
          onToggleCollapse(collapsed);
        }}
        // Height lives in theme/sidebar.css: 100dvh where supported, so on a phone the account card
        // is not hidden behind the browser's address bar.
        style={{
          position: isMobile ? 'fixed' : 'relative',
          left: isMobile && collapsed ? '-260px' : '0',
          zIndex: isMobile ? 1000 : 'auto',
          transition: isMobile ? 'left 0.2s ease-in-out' : 'all 0.2s ease-in-out',
        }}
        trigger={null}
        collapsible
        collapsed={collapsed}
      >
        <div className="brfc-side__inner">
          {/* Brand and menu toggle — 64px expanded, to line up with the header row. Collapsed,
              the toggle drops under the crest. */}
          <div className="brfc-side__top">
            <div
              className="brfc-side__brand"
              onClick={() => navigate("/")}
              role="link"
              tabIndex={0}
              aria-label="BRFC, BJIT Royal Football Club: home"
              onKeyDown={(e) => {
                if (e.key === "Enter") navigate("/");
              }}
            >
              {/* On a light badge: the crest's navy outline vanishes against the navy panel. */}
              <span className="brfc-side__crest">
                <img src={companyLogo} alt="" />
              </span>
              {!collapsed && (
                <span className="brfc-side__wordmark">
                  <span className="brfc-side__name">BRFC</span>
                  <span className="brfc-side__tag">Royal Football Club</span>
                </span>
              )}
            </div>

            {/* The only collapse button on wider screens: the top bar's menu button is phones-only,
                where it opens this drawer. On a phone this one closes it. */}
            <Tooltip title={hint(collapsed ? "Expand menu" : "Collapse menu")} placement="right">
              <button
                type="button"
                className="brfc-side__toggle"
                onClick={() => onToggleCollapse(!collapsed)}
                aria-label={isMobile ? "Close menu" : collapsed ? "Expand menu" : "Collapse menu"}
                aria-expanded={!collapsed}
              >
                {collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
              </button>
            </Tooltip>
          </div>

          {/* Navigation */}
          <Menu
            onClick={onClick}
            selectedKeys={[selectedKey]}
            openKeys={collapsed ? [] : openKeys}
            onOpenChange={onOpenChange}
            items={items}
            mode="inline"
            className="brfc-side__menu sidebarScroll"
            theme={isDarkMode ? "dark" : "light"}
          />

          {/* Account card */}
          <div className="brfc-side__foot">
            <Tooltip title={hint(collapsed ? `${userName} · ${allRoles}` : allRoles)} placement={collapsed ? "right" : "top"}>
              <button type="button" className="brfc-side__me" onClick={goToProfile} aria-label={`${userName}, open profile`}>
                <Avatar
                  className="brfc-side__avatar"
                  src={userImage || undefined}
                  alt=""
                  size={collapsed ? 32 : 36}
                >
                  {initialsOf(userName)}
                </Avatar>
                {!collapsed && (
                  <span className="brfc-side__me-text">
                    <span className="brfc-side__me-name">{userName}</span>
                    <span className="brfc-side__me-role">
                      <span className="brfc-side__role">{primaryRole ? roleLabel(primaryRole) : "Member"}</span>
                      {roles.length > 1 && <span className="brfc-side__role-more">+{roles.length - 1}</span>}
                    </span>
                  </span>
                )}
              </button>
            </Tooltip>

            <Tooltip title={hint("Logout")} placement={collapsed ? "right" : "top"}>
              <Button
                type="text"
                className="brfc-side__logout"
                icon={<LogoutOutlined />}
                onClick={confirmLogout}
                aria-label="Logout"
              />
            </Tooltip>
          </div>
        </div>
      </Sider>
    </>
  );
};

export default LeftSidebarComponent;
