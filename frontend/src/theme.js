import { extendTheme, withDefaultColorScheme } from "@chakra-ui/react";

// In dark mode the same names point to other shades: low numbers are dark surfaces, high numbers are light text.
const DARK = {
  navy: { 50: "#182a42", 100: "#263b57", 200: "#34507a", 300: "#6f8bad", 400: "#8ba6c5", 500: "#a3b8d0", 600: "#bccbdd", 700: "#d3deea", 800: "#e6edf6", 900: "#f5f8fc" },
  brand: { 50: "#0f3336", 500: "#24a99c", 600: "#52c5b9", 700: "#8edbd2" },
  green: { 100: "#173a2c", 700: "#9ae6b4" },
  orange: { 50: "#33261a", 100: "#4a3012", 700: "#fbd38d", 900: "#ffe3bf" },
  red: { 100: "#4a1f22", 600: "#feb2b2", 700: "#feb2b2" },
  gray: { 700: "#15253c", 800: "#0a1728" },
};
const variables = (colors) => Object.fromEntries(Object.entries(colors).flatMap(([name, shades]) => Object.entries(shades).map(([shade, value]) => [`--chakra-colors-${name}-${shade}`, value])));

const theme = extendTheme(
  {
    config: { initialColorMode: "light", useSystemColorMode: false },
    semanticTokens: { colors: { page: { default: "#f6f8fb", _dark: "#0b1524" }, surface: { default: "#ffffff", _dark: "#122036" } } },
    fonts: {
      heading: "'Manrope Variable', system-ui, sans-serif",
      body: "'Manrope Variable', system-ui, sans-serif",
    },
    colors: {
      navy: {
        50: "#eef3f9", 100: "#d5dfec", 200: "#a9bdd6", 300: "#7a98bc", 400: "#4d739f",
        500: "#2f5480", 600: "#214067", 700: "#17304f", 800: "#0f2239", 900: "#0a1728",
      },
      brand: {
        50: "#e6f7f5", 100: "#c2ebe6", 200: "#8edbd2", 300: "#52c5b9", 400: "#24a99c",
        500: "#0f8579", 600: "#0b6f65", 700: "#095951", 800: "#07453f", 900: "#04302c",
      },
    },
    styles: {
      global: {
        body: { bg: "page", color: "navy.800" },
        "*::placeholder": { color: "navy.300" },
        "@media (prefers-reduced-motion: reduce)": {
          "*, *::before, *::after": { animationDuration: "0.01ms !important", animationIterationCount: "1 !important", transitionDuration: "0.01ms !important" },
        },
      },
    },
    components: {
      Heading: { baseStyle: { letterSpacing: "-0.02em", color: "inherit" } },
      // Small buttons are taller on phones, so a thumb hits them
      Button: { baseStyle: { fontWeight: 700, borderRadius: "10px" }, sizes: { sm: { h: { base: 10, md: 8 }, minW: { base: 10, md: 8 } }, xs: { h: { base: 8, md: 6 } } } },
      FormLabel: { baseStyle: { fontSize: "sm", fontWeight: 700 } },
    },
  },
  withDefaultColorScheme({ colorScheme: "brand", components: ["Button", "Checkbox", "Switch", "Tabs", "Progress"] })
);

// Headers, picture banners and result screens are dark in both modes. Inside "ink" every name keeps its normal shade.
const normal = Object.fromEntries(Object.entries(DARK).map(([name, shades]) => [name, Object.fromEntries(Object.keys(shades).map((shade) => [shade, theme.colors[name][shade]]))]));
theme.styles.global[".chakra-ui-dark"] = variables(DARK);
theme.styles.global[".chakra-ui-dark .ink"] = variables(normal);

const KEY = "chainpass-mode";
/** Remembers the choice in this browser. "cookie" makes Chakra read it before the first paint instead of after it. */
export const modeManager = {
  type: "cookie",
  get: (initial) => { try { return localStorage.getItem(KEY) || initial; } catch (_) { return initial; } },
  set: (mode) => { try { localStorage.setItem(KEY, mode); } catch (_) { /* Private window: the choice lasts until reload */ } },
};

export default theme;
