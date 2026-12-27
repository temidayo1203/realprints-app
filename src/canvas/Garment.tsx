// Flat garment mockups drawn as SVG — one per product view and side.
// The garment takes the selected product colour; seams use a darker shade.
import type { SideId } from "./config";

export type GarmentView = "tee" | "longtee" | "cap";

// cap has no sleeves
export const VIEW_SIDES: Record<GarmentView, SideId[]> = {
  tee: ["front", "back", "leftSleeve", "rightSleeve"],
  longtee: ["front", "back", "leftSleeve", "rightSleeve"],
  cap: ["front", "back"],
};

export const VIEW_LABEL: Record<GarmentView, string> = {
  tee: "T-shirt", longtee: "Sweatshirt", cap: "Face cap",
};

const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
const shade = (hex: string, f: number) => {
  const c = hex.replace("#", "");
  const n = (i: number) => clamp(parseInt(c.slice(i, i + 2), 16) * f);
  return `rgb(${n(0)},${n(2)},${n(4)})`;
};

const V = 480; // viewBox square

function teeBody(back: boolean): string {
  const scoop = back
    ? "C264 74 253 78 240 78 C227 78 216 74 205 60"
    : "C264 86 253 94 240 94 C227 94 216 86 205 60";
  const band = back
    ? "M205 60 C216 74 227 78 240 78 C253 78 264 74 275 60 L269 53 C259 68 250 72 240 72 C230 72 221 68 211 53 Z"
    : "M205 60 C216 86 227 94 240 94 C253 94 264 86 275 60 L269 52 C259 76 249 82 240 82 C231 82 221 76 211 52 Z";
  return `
    <path d="M205 60 L132 90 L76 178 L148 204 L160 172 C157 225 157 300 162 392
             L318 392 C323 300 323 225 320 172 L332 204 L404 178 L348 90 L275 60 ${scoop} Z"
          fill="var(--g)" stroke="var(--gs)" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="${band.slice(1)}" fill="var(--gs)" opacity="${back ? ".55" : ".9"}"/>
    <path d="M132 90 L76 178 M348 90 L404 178" stroke="var(--gs)" stroke-width="2" opacity=".55"/>
    <path d="M86 169 L150 193 M394 169 L330 193" stroke="var(--gs)" stroke-width="2" opacity=".4"/>
    <path d="M164 378 L316 378" stroke="var(--gs)" stroke-width="2" opacity=".45"/>
    <path d="M160 176 C156 225 156 300 160 388 M320 176 C324 225 324 300 320 388"
          fill="none" stroke="var(--gs)" stroke-width="1.6" opacity=".35"/>
  `;
}

function longteeBody(back: boolean): string {
  const scoop = back
    ? "C261 74 251 78 240 78 C229 78 219 74 208 62"
    : "C261 84 251 90 240 90 C229 90 219 84 208 62";
  const band = back
    ? "M208 62 C219 74 229 78 240 78 C251 78 261 74 272 62 L266 55 C257 68 249 72 240 72 C231 72 223 68 214 55 Z"
    : "M208 62 C219 84 229 90 240 90 C251 90 261 84 272 62 L266 54 C257 76 248 80 240 80 C232 80 223 76 214 54 Z";
  return `
    <path d="M208 62 L132 88 L62 330 L112 342 L148 220 C146 268 148 330 152 392
             L328 392 C332 330 334 268 332 220 L368 342 L418 330 L348 88 L272 62 ${scoop} Z"
          fill="var(--g)" stroke="var(--gs)" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="${band.slice(1)}" fill="var(--gs)" opacity="${back ? ".55" : ".9"}"/>
    <path d="M62 330 L112 342 L118 314 L70 302 Z M418 330 L368 342 L362 314 L410 302 Z"
          fill="var(--gs)" opacity=".5"/>
    <path d="M156 380 L324 380" stroke="var(--gs)" stroke-width="2" opacity=".45"/>
    <path d="M150 222 C146 270 148 330 152 390 M330 222 C334 270 332 330 328 390"
          fill="none" stroke="var(--gs)" stroke-width="1.6" opacity=".3"/>
  `;
}

function sleeve(mirror: boolean): string {
  // close-up of a single sleeve — shoulder attach left, cuff right
  return `
    <g transform="${mirror ? `translate(${V},0) scale(-1,1)` : ""} rotate(-5 240 220)">
      <path d="M46 88 L330 116 L316 368 L30 336 Z"
            fill="var(--g)" stroke="var(--gs)" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M330 116 L316 368 L282 364 L296 120 Z" fill="var(--gs)" opacity=".5"/>
      <path d="M60 96 L330 122" stroke="var(--gs)" stroke-width="2" opacity=".45"/>
      <path d="M46 88 C90 96 130 102 170 106" fill="none" stroke="var(--gs)" stroke-width="2" opacity=".5"/>
      <path d="M70 300 C140 316 220 320 288 322" fill="none" stroke="var(--gs)" stroke-width="1.6" opacity=".3"/>
    </g>
  `;
}

function capBody(back: boolean): string {
  const crown = `
    <path d="M120 250 C120 130 175 70 240 70 C305 70 360 130 360 250 Z"
          fill="var(--g)" stroke="var(--gs)" stroke-width="2.5" stroke-linejoin="round"/>
    <circle cx="240" cy="70" r="7" fill="var(--gs)"/>
  `;
  if (back) return crown + `
    <path d="M240 78 C232 135 232 195 234 250 M240 78 C248 135 248 195 246 250"
          fill="none" stroke="var(--gs)" stroke-width="2" opacity=".5"/>
    <rect x="150" y="250" width="180" height="34" rx="8" fill="var(--gs)" opacity=".85"/>
    <rect x="212" y="258" width="56" height="18" rx="4" fill="var(--g)" stroke="var(--gs)" stroke-width="2"/>
    <rect x="176" y="258" width="30" height="18" rx="3" fill="var(--g)" opacity=".8"/>
  `;
  return crown + `
    <path d="M240 78 C232 135 232 195 234 250 M240 78 C248 135 248 195 246 250"
          fill="none" stroke="var(--gs)" stroke-width="2" opacity=".5"/>
    <path d="M104 252 C150 282 195 294 240 294 C285 294 330 282 376 252
             C372 292 318 326 240 326 C162 326 108 292 104 252 Z"
          fill="var(--g)" stroke="var(--gs)" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M112 254 C156 281 198 292 240 292 C282 292 324 281 368 254"
          fill="none" stroke="var(--gs)" stroke-width="2" opacity=".5"/>
    <circle cx="175" cy="150" r="4" fill="var(--gs)" opacity=".6"/>
    <circle cx="305" cy="150" r="4" fill="var(--gs)" opacity=".6"/>
  `;
}

export function garmentInner(view: GarmentView, side: SideId): string {
  switch (view) {
    case "tee": return side === "back" ? teeBody(true) : side === "leftSleeve" ? sleeve(false) : side === "rightSleeve" ? sleeve(true) : teeBody(false);
    case "longtee": return side === "back" ? longteeBody(true) : side === "leftSleeve" ? sleeve(false) : side === "rightSleeve" ? sleeve(true) : longteeBody(false);
    case "cap": return capBody(side === "back");
  }
}

export function garmentSvg(view: GarmentView, side: SideId, hex: string, px = V): string {
  const dark = shade(hex, 0.72);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${V} ${V}" width="${px}" height="${px}">
  <style>:root{--g:${hex};--gs:${dark}}</style>${garmentInner(view, side)}</svg>`;
}

export function garmentDataUrl(view: GarmentView, side: SideId, hex: string, px = V) {
  return `data:image/svg+xml;utf8,${encodeURIComponent(garmentSvg(view, side, hex, px))}`;
}

export default function GarmentMock({ view, side, hex }: { view: GarmentView; side: SideId; hex: string }) {
  return (
    <svg className="dc-garment" viewBox={`0 0 ${V} ${V}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true"
      style={{ ["--g" as string]: hex, ["--gs" as string]: shade(hex, 0.72) }}
      dangerouslySetInnerHTML={{ __html: garmentInner(view, side) }} />
  );
}
