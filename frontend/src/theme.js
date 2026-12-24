import { extendTheme, withDefaultColorScheme } from "@chakra-ui/react";

const theme = extendTheme(
  {
    config: { initialColorMode: "light", useSystemColorMode: false },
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
        body: { bg: "#f6f8fb", color: "navy.800" },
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

export default theme;
