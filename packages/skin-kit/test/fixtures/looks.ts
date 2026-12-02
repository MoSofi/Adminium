// SPDX-License-Identifier: MIT
/**
 * Four built-in looks of a shop app, as data: each theme's grounds, text and
 * edge tokens, its accent pair, and the faces it allows; and the faces the
 * app knows. The owner-theme tests hold every colour over each of them.
 */
import type { HoldLook } from "../../src/hold.js";

export const FACES = {
  manrope: { stack: '"Manrope", "Noto Sans Arabic", system-ui, sans-serif', name: "Manrope", script: false },
  system: { stack: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', name: null, script: false },
  serif: { stack: 'ui-serif, "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, Cambria, "Times New Roman", serif', name: null, script: false },
  rounded: { stack: 'ui-rounded, "Hiragino Maru Gothic ProN", Quicksand, Comfortaa, Manjari, "Arial Rounded MT", "Arial Rounded MT Bold", Calibri, sans-serif', name: null, script: false },
  nunito: { stack: '"Nunito", "Baloo Bhaijaan 2", ui-rounded, sans-serif', name: "Nunito", script: false },
  pacifico: { stack: '"Pacifico", "Baloo Bhaijaan 2", ui-rounded, cursive', name: "Pacifico", script: true },
  fraunces: { stack: '"Fraunces", "Markazi Text", Georgia, serif', name: "Fraunces", script: false },
  "libre-franklin": { stack: '"Libre Franklin", "Markazi Text", system-ui, sans-serif', name: "Libre Franklin", script: false },
  bricolage: { stack: '"Bricolage Grotesque", "Changa", system-ui, sans-serif', name: "Bricolage Grotesque", script: false },
  "dm-sans": { stack: '"DM Sans", "Changa", system-ui, sans-serif', name: "DM Sans", script: false },
};

const SHARED_FACES = ["manrope", "system", "serif", "rounded"] as const;

type LookTheme = HoldLook & { faces: { heading: readonly string[]; text: readonly string[] } };

const WORKSHOP: LookTheme = {
  tokens: {
    light: { "--accent-fg": "#ffffff", "--bg": "#f6f6f8", "--surface": "#ffffff", "--surface-2": "#fafafa", "--surface-3": "#f1f1f4", "--fg": "#191920", "--fg-muted": "#4a4a54", "--fg-subtle": "#5a5a65", "--pos": "#0b7956", "--warn": "#a45500", "--danger": "#c8263a", "--info": "#1c59e0", "--border-control": "#84848f", "--accent-2": "#0f766e", "--accent-2-fg": "#ffffff" },
    dark: { "--accent-fg": "#0f0f14", "--bg": "#0a0a0d", "--surface": "#141419", "--surface-2": "#1a1a20", "--surface-3": "#24242c", "--fg": "#f4f4f6", "--fg-muted": "#b7b7c3", "--fg-subtle": "#a1a1ad", "--pos": "#3ecf8e", "--warn": "#e0a458", "--danger": "#ff6b6b", "--info": "#6ea8ff", "--border-control": "#7a7a86", "--accent-2": "#5eead4", "--accent-2-fg": "#0f0f14" },
  },
  accent: { light: "#78350f", dark: "#e0b08a" },
  faces: { heading: SHARED_FACES, text: SHARED_FACES },
};

const SOFT: LookTheme = {
  tokens: {
    light: { "--accent-fg": "#ffffff", "--bg": "#fbf6f2", "--surface": "#ffffff", "--surface-2": "#fdf9f6", "--surface-3": "#f6ece6", "--fg": "#2b2131", "--fg-muted": "#584b5c", "--fg-subtle": "#66596a", "--pos": "#0a6b4c", "--warn": "#8c4a00", "--danger": "#b01e32", "--info": "#1a52cc", "--border-control": "#8e7870", "--accent-2": "#dfeee4", "--accent-2-fg": "#244a37" },
    dark: { "--accent-fg": "#1d1219", "--bg": "#16121a", "--surface": "#1f1a24", "--surface-2": "#26202c", "--surface-3": "#2f2836", "--fg": "#f7eff4", "--fg-muted": "#d2c4cd", "--fg-subtle": "#b8aab3", "--pos": "#3ecf8e", "--warn": "#e0a458", "--danger": "#ff6b6b", "--info": "#6ea8ff", "--border-control": "#8a7c8f", "--accent-2": "#2a3b31", "--accent-2-fg": "#b9e3c9" },
  },
  accent: { light: "#a83c62", dark: "#f4a9c3" },
  faces: { heading: ["nunito", "pacifico", ...SHARED_FACES], text: ["nunito", ...SHARED_FACES] },
};

const EDITORIAL: LookTheme = {
  tokens: {
    light: { "--accent-fg": "#ffffff", "--bg": "#f4f0e8", "--surface": "#fbf9f4", "--surface-2": "#f7f3ec", "--surface-3": "#ebe5d9", "--fg": "#17150f", "--fg-muted": "#47423a", "--fg-subtle": "#57513f", "--pos": "#0a6b4c", "--warn": "#8c4a00", "--danger": "#b01e32", "--info": "#1a52cc", "--border-control": "#8c8270", "--accent-2": "#1f3a5f", "--accent-2-fg": "#ffffff" },
    dark: { "--accent-fg": "#17150f", "--bg": "#12110e", "--surface": "#1a1915", "--surface-2": "#211f1a", "--surface-3": "#2b2822", "--fg": "#f2eee4", "--fg-muted": "#c8c1b2", "--fg-subtle": "#ada596", "--pos": "#3ecf8e", "--warn": "#e0a458", "--danger": "#ff6b6b", "--info": "#6ea8ff", "--border-control": "#8d8676", "--accent-2": "#a9c2e3", "--accent-2-fg": "#12110e" },
  },
  accent: { light: "#8a1d14", dark: "#f2a091" },
  faces: { heading: ["fraunces", "libre-franklin", ...SHARED_FACES], text: ["libre-franklin", "fraunces", ...SHARED_FACES] },
};

const POSTER: LookTheme = {
  tokens: {
    light: { "--accent-fg": "#ffffff", "--bg": "#fff8e6", "--surface": "#ffffff", "--surface-2": "#fff2d1", "--surface-3": "#ffe6a6", "--fg": "#111114", "--fg-muted": "#3b3b43", "--fg-subtle": "#4a4a53", "--pos": "#0a6b4c", "--warn": "#8c4a00", "--danger": "#b01e32", "--info": "#1a52cc", "--border-control": "#18181c", "--accent-2": "#ff6a3d", "--accent-2-fg": "#111114" },
    dark: { "--accent-fg": "#0e0e11", "--bg": "#0e0e11", "--surface": "#18181d", "--surface-2": "#202027", "--surface-3": "#2b2b34", "--fg": "#f8f6f0", "--fg-muted": "#cecbc3", "--fg-subtle": "#b3b0a8", "--pos": "#3ecf8e", "--warn": "#e0a458", "--danger": "#ff6b6b", "--info": "#6ea8ff", "--border-control": "#f3f1ea", "--accent-2": "#ff8c66", "--accent-2-fg": "#0e0e11" },
  },
  accent: { light: "#1c3dd1", dark: "#93a8ff" },
  faces: { heading: ["bricolage", "dm-sans", ...SHARED_FACES], text: ["dm-sans", "bricolage", ...SHARED_FACES] },
};

export const LOOK_IDS = ["workshop", "soft", "editorial", "poster"] as const;
export const LOOKS: Record<(typeof LOOK_IDS)[number], LookTheme> = { workshop: WORKSHOP, soft: SOFT, editorial: EDITORIAL, poster: POSTER };
