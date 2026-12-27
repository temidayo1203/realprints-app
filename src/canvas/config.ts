// All product-specific and tunable values live here — the owner can adjust
// print areas, check thresholds, pricing and colours without touching canvas code.

export type SideId = "front" | "back" | "leftSleeve" | "rightSleeve";

export interface SideDef {
  id: SideId;
  label: string;
  cmW: number;      // print area width in cm
  cmH: number;      // print area height in cm
  printPx: number;  // print file width at 300 dpi (placeholder per spec)
  collar?: boolean; // collar no-print zone marker
}

export const SIDES: SideDef[] = [
  { id: "front", label: "Front", cmW: 28, cmH: 36, printPx: 3307, collar: true },
  { id: "back", label: "Back", cmW: 28, cmH: 36, printPx: 3307 },
  { id: "leftSleeve", label: "Left sleeve", cmW: 8, cmH: 8, printPx: 945 },
  { id: "rightSleeve", label: "Right sleeve", cmW: 8, cmH: 8, printPx: 945 },
];

// Print-area overrides per garment view — caps have a much smaller front panel.
export const SIDE_OVERRIDES: Record<string, Partial<Record<SideId, { cmW: number; cmH: number; printPx: number }>>> = {
  cap: {
    front: { cmW: 11, cmH: 5.5, printPx: 1299 },
    back: { cmW: 11, cmH: 5, printPx: 1299 },
  },
};

export const CHECKS = {
  safeMarginCm: 1,      // dashed safe margin inside print area
  dpiErrorBelow: 100,   // < 100 dpi → error
  dpiWarnBelow: 150,    // < 150 dpi → warning
  minTextCm: 1.2,       // text height below this → warning
  maxItemsPerSide: 10,  // above this → error
  minContrast: 1.6,     // vs product colour
  maxFileMb: 10,
};

// Placeholder pricing — replace with real rules; browser must never be the
// source of truth in production (server endpoint comes next).
export const PRICING = {
  base: 8500,
  frontOrBackPrint: 2500, // per printed front/back side
  sleevePrint: 1500,      // per printed sleeve
  extraItem: 800,         // per item beyond the first on a printed side
};

export interface ProductColor { id: string; name: string; hex: string }

export const PRODUCT_COLORS: Record<string, ProductColor[]> = {
  "Unisex Classic Tee": [
    { id: "white", name: "White", hex: "#f5f5f5" },
    { id: "black", name: "Black", hex: "#1b1b1f" },
    { id: "navy", name: "Navy", hex: "#1e3a6e" },
    { id: "forest", name: "Forest", hex: "#1f5c3d" },
    { id: "red", name: "Red", hex: "#c0392b" },
  ],
  "Premium T-shirt": [
    { id: "white", name: "White", hex: "#f5f5f5" },
    { id: "black", name: "Black", hex: "#1b1b1f" },
    { id: "grey", name: "Heather grey", hex: "#9a9aa2" },
  ],
  "Face Caps": [
    { id: "black", name: "Black", hex: "#1b1b1f" },
    { id: "white", name: "White", hex: "#f5f5f5" },
    { id: "navy", name: "Navy", hex: "#1e3a6e" },
    { id: "red", name: "Red", hex: "#c0392b" },
    { id: "khaki", name: "Khaki", hex: "#a89a6f" },
  ],
};

// Launch font list — placeholder; self-hosted files to be supplied by owner.
// Loaded via Google Fonts in index.html (plus self-hosted Goga).
export const FONT_GROUPS: { label: string; fonts: string[] }[] = [
  { label: "Brand", fonts: ["Goga"] },
  { label: "Sans", fonts: ["Inter", "Montserrat", "Poppins", "Oswald", "Archivo Black"] },
  { label: "Display", fonts: ["Bebas Neue", "Anton", "Righteous", "Bungee"] },
  { label: "Serif", fonts: ["Playfair Display", "Bitter", "Roboto Slab"] },
  { label: "Script", fonts: ["Pacifico", "Lobster", "Dancing Script", "Caveat", "Great Vibes", "Permanent Marker"] },
  { label: "Mono", fonts: ["Space Mono"] },
];
export const FONTS = FONT_GROUPS.flatMap((g) => g.fonts);

export const TEXT_COLOURS = [
  "#1b1b1f", "#ffffff", "#2563eb", "#e2f326", "#e23d3d",
  "#16a34a", "#f4a940", "#8a5cf6", "#ec4899", "#9a9aa2",
];

// Recolourable vector clipart — simple path data, filled with chosen colour.
export const CLIPART: { id: string; name: string; path: string }[] = [
  {
    id: "star", name: "Star",
    path: "M50 0 L61 35 L98 35 L68 57 L79 92 L50 70 L21 92 L32 57 L2 35 L39 35 Z",
  },
  {
    id: "heart", name: "Heart",
    path: "M50 90 C20 65 0 45 0 27 C0 10 12 0 26 0 C38 0 46 7 50 16 C54 7 62 0 74 0 C88 0 100 10 100 27 C100 45 80 65 50 90 Z",
  },
  {
    id: "bolt", name: "Lightning",
    path: "M58 0 L20 55 L44 55 L36 100 L80 40 L54 40 Z",
  },
  {
    id: "crown", name: "Crown",
    path: "M10 70 L10 30 L30 50 L50 15 L70 50 L90 30 L90 70 Z M10 78 L90 78 L90 88 L10 88 Z",
  },
  {
    id: "diamond", name: "Diamond",
    path: "M50 0 L95 35 L75 90 L25 90 L5 35 Z M5 35 L95 35",
  },
  {
    id: "smile", name: "Smiley",
    path: "M50 0 a50 50 0 1 0 .1 0 Z M32 38 a7 7 0 1 0 .1 0 Z M68 38 a7 7 0 1 0 .1 0 Z M25 60 q25 22 50 0",
  },
];

export const STORAGE_KEY = "rp-canvas-v1";
