// Scene colours. These mirror the CSS tokens in styles/tokens.css; keep the two in step.
// Colour has a fixed meaning in WebWing (see DESIGN-LANGUAGE.md, "Colour"): amber is capital and nothing else.

export type SceneTheme = {
  background: string;
  /** Long veins and the outline. */
  ink: string;
  /** The cell lattice. */
  vein: string;
  /** The fine lattice inside the cells. */
  fine: string;
  /** Capital: pulses of cash, funded holdings, the bond thread. */
  capital: string;
  /** Capital as a wash in the skin panels: lighter than `capital`, so a filled panel reads as gold, not brown. */
  capitalWash: string;
  /** Proposed or pending structure. */
  pending: string;
  /** Opacity scale for the lattice lines: dark grounds need less. */
  lineStrength: number;
  /** Opacity scale for the capital wash: on a dark ground a strong wash turns brown. */
  washStrength: number;
};

export const silk: SceneTheme = {
  background: "#f5f1e8",
  ink: "#1b2147",
  vein: "#3b4373",
  fine: "#7d82a3",
  capital: "#c8862a",
  capitalWash: "#e7b356",
  pending: "#8c8fa3",
  lineStrength: 1,
  washStrength: 0.85,
};

export const night: SceneTheme = {
  background: "#0f1330",
  ink: "#c9cde6",
  vein: "#7f88bd",
  fine: "#4a5288",
  capital: "#e0a240",
  capitalWash: "#f0b24c",
  pending: "#6d7299",
  lineStrength: 0.85,
  washStrength: 0.5,
};
