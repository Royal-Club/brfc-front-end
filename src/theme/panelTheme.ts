import { theme } from "antd";
import type { ThemeConfig } from "antd";
import { club } from "./clubTheme";

/**
 * The panel is navy in both app themes, so its fields use the dark palette whatever the app is set
 * to. Every token and component token the app's own ConfigProvider sets for light mode is restated,
 * or a light-mode value leaks in: black Typography, a navy primary button, a pale Segmented track.
 */
export const PANEL_THEME: ThemeConfig = {
    algorithm: theme.darkAlgorithm,
    token: {
        colorBgLayout: club.navyDeep,
        colorPrimary: club.gold,
        colorTextLightSolid: club.navyDeep,
        colorLink: club.goldSoft,
        colorLinkHover: club.gold,
        colorBgContainer: "#111C35",
        colorBgElevated: club.navySoft,
        colorBorder: "rgba(255, 255, 255, 0.16)",
        colorBorderSecondary: "rgba(255, 255, 255, 0.08)",
        colorText: club.textPrimary,
        colorTextSecondary: "rgba(245, 247, 250, 0.65)",
        colorTextDescription: "rgba(245, 247, 250, 0.62)",
        colorTextPlaceholder: "rgba(245, 247, 250, 0.38)",
        colorFillSecondary: "rgba(255, 255, 255, 0.08)",
        colorFillTertiary: "rgba(255, 255, 255, 0.06)",
        colorFillQuaternary: "rgba(255, 255, 255, 0.04)",
    },
    components: {
        Input: { colorBgContainer: "#111C35", colorBorder: "rgba(255, 255, 255, 0.16)", colorText: club.textPrimary },
        Select: { optionSelectedBg: "rgba(198, 161, 91, 0.2)" },
        Typography: {
            colorText: club.textPrimary,
            colorTextHeading: club.textPrimary,
            colorTextSecondary: "rgba(245, 247, 250, 0.65)",
        },
        Button: { colorPrimary: club.gold, colorPrimaryHover: club.goldSoft, colorPrimaryActive: club.gold },
    },
};
