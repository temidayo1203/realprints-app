import { useEffect, useRef, useState, useCallback } from "react";
import { Link } from "react-router-dom";
import * as fabric from "fabric";
import {
  SIDES, CHECKS, PRICING, PRODUCT_COLORS, FONTS, TEXT_COLOURS, CLIPART, STORAGE_KEY, SIDE_OVERRIDES,
  type SideId, type SideDef,
} from "./config";
import GarmentMock, { garmentDataUrl, VIEW_SIDES, type GarmentView } from "./Garment";

export interface MockPhotos { front?: string; back?: string; sleeve?: string }
export interface Mock { name: string; view: GarmentView; emoji?: string; photos?: MockPhotos }

type CheckSev = "error" | "warning";
interface CheckResult { sev: CheckSev; msg: string; item?: fabric.FabricObject }
interface SelInfo { type: string; wCm: number; hCm: number; rot: number; locked: boolean; dpi?: number }

const CM = 2.54; // inches per cm — the single conversion constant

export default function DesignCanvas({ products, initialName }: { products: Mock[]; initialName?: string }) {
  const [product, setProduct] = useState<Mock>(
    products.find((p) => p.name === initialName) || products[0]
  );
  const boardRef = useRef<HTMLDivElement>(null);
  const elRef = useRef<HTMLCanvasElement>(null);
  const cvRef = useRef<fabric.Canvas | null>(null);
  const sidesRef = useRef<Partial<Record<SideId, string>>>({});
  // each side keeps its own undo/redo stack per spec §6
  const histAll = useRef<Record<SideId, { undo: string[]; redo: string[] }>>({
    front: { undo: [], redo: [] }, back: { undo: [], redo: [] },
    leftSleeve: { undo: [], redo: [] }, rightSleeve: { undo: [], redo: [] },
  });
  const restoringRef = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const panRef = useRef<{ panning: boolean; x: number; y: number }>({ panning: false, x: 0, y: 0 });

  const [sideId, setSideId] = useState<SideId>("front");
  const [colorId, setColorId] = useState("");
  const [sel, setSel] = useState<SelInfo | null>(null);
  const [checks, setChecks] = useState<CheckResult[]>([]);
  const [zoom, setZoom] = useState(1);
  const [hist, setHist] = useState({ undo: 0, redo: 0 });
  const [preview, setPreview] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [price, setPrice] = useState(PRICING.base);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [layers, setLayers] = useState<fabric.FabricObject[]>([]);
  const [guides, setGuides] = useState<{ v?: number; h?: number }>({});
  const [toast, setToast] = useState("");
  const [proofRows, setProofRows] = useState<{ label: string; url: string }[]>([]);
  const [proofOpen, setProofOpen] = useState(false);
  const toastT = useRef<ReturnType<typeof setTimeout>>(undefined);

  // sides available on this garment + any per-view print-area overrides
  const sideList: SideDef[] = (VIEW_SIDES[product.view] || VIEW_SIDES.tee).map((id) => {
    const base = SIDES.find((s) => s.id === id)!;
    const o = SIDE_OVERRIDES[product.view]?.[id];
    return o ? { ...base, ...o } : base;
  });
  const side: SideDef = sideList.find((s) => s.id === sideId) || sideList[0];
  const colors = PRODUCT_COLORS[product.name] || PRODUCT_COLORS["Unisex Classic Tee"];
  // photo mockup for this side if the product ships one (sleeves share one photo, right mirrors)
  const sidePhoto = product.photos
    ? (side.id === "leftSleeve" || side.id === "rightSleeve" ? product.photos.sleeve : product.photos[side.id])
    : undefined;
  const mirrorPhoto = side.id === "rightSleeve";
  const activeColor = colors.find((c) => c.id === colorId) || colors[0];
  const boardW = () => boardRef.current?.clientWidth || 700;
  const boardH = () => boardRef.current?.clientHeight || 640;

  // print area geometry in canvas (unzoomed) px for current side
  const zoneRect = useCallback(() => {
    const bw = boardW(), bh = boardH();
    const pxPerCm = Math.min((bw * 0.74) / side.cmW, (bh * 0.68) / side.cmH);
    const w = side.cmW * pxPerCm, h = side.cmH * pxPerCm;
    return { left: (bw - w) / 2, top: (bh - h) / 2 - bh * 0.04, w, h, pxPerCm };
  }, [side, boardW, boardH]);

  /* ---------- helpers ---------- */

  const toViewport = (x: number, y: number) => {
    const vpt = cvRef.current!.viewportTransform!;
    return { x: x * vpt[0] + vpt[4], y: y * vpt[3] + vpt[5] };
  };

  const serialize = () =>
    JSON.stringify((cvRef.current! as fabric.Canvas & { toJSON(p?: string[]): object }).toJSON(["rp", "id"]));

  const luminance = (hex: string) => {
    const c = hex.replace("#", "");
    const f = (i: number) => {
      const v = parseInt(c.slice(i, i + 2), 16) / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * f(0) + 0.7152 * f(2) + 0.0722 * f(4);
  };
  const contrast = (a: string, b: string) => {
    const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (l1 + 0.05) / (l2 + 0.05);
  };

  const itemFill = (o: fabric.FabricObject): string | null => {
    if (o.type === "i-text" || o.type === "text" || o.type === "textbox")
      return typeof o.fill === "string" ? o.fill : null;
    if (o.type === "rect" || o.type === "circle" || o.type === "triangle" || o.type === "path")
      return typeof o.fill === "string" ? o.fill : null;
    return null;
  };

  /* ---------- checks ---------- */

  const runChecks = useCallback(() => {
    const cv = cvRef.current;
    if (!cv) return;
    const z = zoneRect();
    const zl = toViewport(z.left, z.top), zr = toViewport(z.left + z.w, z.top + z.h);
    const margin = CHECKS.safeMarginCm * z.pxPerCm * cv.getZoom();
    const results: CheckResult[] = [];
    const items = cv.getObjects();

    if (items.length > CHECKS.maxItemsPerSide)
      results.push({ sev: "error", msg: "Too many items — remove some to continue." });

    for (const o of items) {
      const b = o.getBoundingRect();
      const name = (o as ITextLike).text ? `"${(o as ITextLike).text!.slice(0, 14)}"` : o.type;
      const inside =
        b.left >= zl.x && b.top >= zl.y && b.left + b.width <= zr.x && b.top + b.height <= zr.y;
      if (!inside) {
        results.push({ sev: "error", item: o, msg: `“${name}” is outside the print area — move it inside the box or it will be cut off.` });
      } else if (
        b.left < zl.x + margin || b.top < zl.y + margin ||
        b.left + b.width > zr.x - margin || b.top + b.height > zr.y - margin
      ) {
        results.push({ sev: "warning", item: o, msg: `“${name}” is close to the edge — keep 1 cm away so nothing is trimmed.` });
      }

      // image dpi
      const rp = (o as fabric.FabricObject & { rp?: { kind?: string; srcW?: number } }).rp;
      if (rp?.kind === "image" && rp.srcW) {
        const wCm = (o.getScaledWidth() / z.pxPerCm);
        const dpi = Math.round(rp.srcW / (wCm / CM));
        if (dpi < CHECKS.dpiErrorBelow)
          results.push({ sev: "error", item: o, msg: `Image is ${dpi} dpi at this size — under ${CHECKS.dpiErrorBelow}. Use a bigger file or place it smaller.` });
        else if (dpi < CHECKS.dpiWarnBelow)
          results.push({ sev: "warning", item: o, msg: `Image is ${dpi} dpi — ${CHECKS.dpiWarnBelow} dpi or more prints sharp.` });
      }

      // small text
      if (o instanceof fabric.IText || o.type === "i-text") {
        const hCm = ((o.height || 0) * (o.scaleY || 1)) / z.pxPerCm;
        if (hCm < CHECKS.minTextCm)
          results.push({ sev: "warning", item: o, msg: `“${name}” is very small — letters under ${CHECKS.minTextCm} cm can print unclear.` });
      }

      // contrast vs product colour
      const fill = itemFill(o);
      if (fill && activeColor && contrast(fill, activeColor.hex) < CHECKS.minContrast)
        results.push({ sev: "warning", item: o, msg: `“${name}” may blend into the ${activeColor.name} product colour.` });
    }
    setChecks(results);
  }, [zoneRect, activeColor]);

  /* ---------- price (placeholder; server endpoint replaces this) ---------- */

  const reprice = useCallback(() => {
    let p = PRICING.base;
    for (const s of sideList) {
      const json = s.id === sideId
        ? JSON.parse(serialize())
        : sidesRef.current[s.id] ? JSON.parse(sidesRef.current[s.id]!) : null;
      const n = json?.objects?.length || 0;
      if (n === 0) continue;
      p += s.id === "front" || s.id === "back" ? PRICING.frontOrBackPrint : PRICING.sleevePrint;
      if (n > 1) p += (n - 1) * PRICING.extraItem;
    }
    setPrice(p);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sideId, product.view]);

  /* ---------- persistence ---------- */

  const histOf = (s: SideId) => histAll.current[s];

  const say = (msg: string) => {
    setToast(msg);
    clearTimeout(toastT.current);
    toastT.current = setTimeout(() => setToast(""), 2800);
  };

  // returns false when adding `n` more items would pass the per-side cap
  const hasRoom = (n = 1) => {
    const free = CHECKS.maxItemsPerSide - (cvRef.current?.getObjects().length || 0);
    if (free >= n) return true;
    say(`Maximum ${CHECKS.maxItemsPerSide} items per side — remove one first.`);
    return false;
  };

  const uidOf = (o: fabric.FabricObject) => {
    const u = o as fabric.FabricObject & { uid?: string };
    if (!u.uid) u.uid = Math.random().toString(36).slice(2, 9);
    return u.uid;
  };

  const snapshot = useCallback(() => {
    if (restoringRef.current) return;
    const h = histOf(sideId);
    h.undo.push(serialize());
    if (h.undo.length > 40) h.undo.shift();
    h.redo = [];
    setHist({ undo: h.undo.length, redo: 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sideId]);

  const autosave = useCallback(() => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      sidesRef.current[sideId] = serialize();
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        product: product.name, colorId: activeColor?.id,
        sides: sidesRef.current, version: Date.now(),
      }));
      setSavedAt(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
    }, 900);
  }, [sideId, product.name, activeColor]);

  const updateLayers = () => setLayers([...(cvRef.current?.getObjects() || [])].reverse());

  const onCanvasChange = useCallback(() => {
    snapshot(); runChecks(); reprice(); autosave(); updateSel(); updateLayers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runChecks, reprice, autosave, snapshot]);

  // handlers bound to fabric events live for the canvas's whole life — route
  // them through a ref so they always call the latest closures (side, colour)
  interface Live {
    zoneRect: typeof zoneRect; runChecks: typeof runChecks; reprice: typeof reprice;
    autosave: typeof autosave; snapshot: typeof snapshot;
    onCanvasChange: typeof onCanvasChange; updateSel: () => void;
  }
  const live = useRef<Live>({} as Live);
  useEffect(() => {
    live.current = { zoneRect, runChecks, reprice, autosave, snapshot, onCanvasChange, updateSel };
  });

  /* ---------- selection ---------- */

  const updateSel = () => {
    const o = cvRef.current?.getActiveObject();
    if (!o) return setSel(null);
    const z = zoneRect();
    const rp = (o as fabric.FabricObject & { rp?: { srcW?: number } }).rp;
    let dpi: number | undefined;
    if (rp?.srcW) dpi = Math.round(rp.srcW / ((o.getScaledWidth() / z.pxPerCm) / CM));
    setSel({
      type: o.type || "object",
      wCm: +(o.getScaledWidth() / z.pxPerCm).toFixed(1),
      hCm: +(o.getScaledHeight() / z.pxPerCm).toFixed(1),
      rot: Math.round(o.angle || 0),
      locked: !!o.lockMovementX,
      dpi,
    });
  };

  /* ---------- item actions ---------- */

  const addText = () => {
    if (!hasRoom()) return;
    const cv = cvRef.current!, z = zoneRect();
    const t = new fabric.IText("Your text", {
      left: z.left + z.w / 2, top: z.top + z.h / 2, originX: "center", originY: "center",
      fontFamily: "Goga", fontSize: z.pxPerCm * 3, fill: "#1b1b1f",
    });
    (t as fabric.FabricObject & { rp?: object }).rp = { kind: "text" };
    cv.add(t); cv.setActiveObject(t); cv.renderAll();
    setSheetOpen(true);
  };

  const addShape = (kind: "rect" | "circle" | "triangle") => {
    if (!hasRoom()) return;
    const cv = cvRef.current!, z = zoneRect();
    const size = z.pxPerCm * 8;
    const opts = { left: z.left + z.w / 2, top: z.top + z.h / 2, originX: "center" as const, originY: "center" as const, fill: "#2563eb" };
    const o = kind === "rect" ? new fabric.Rect({ ...opts, width: size, height: size * 0.7 })
      : kind === "circle" ? new fabric.Circle({ ...opts, radius: size / 2 })
      : new fabric.Triangle({ ...opts, width: size, height: size });
    (o as fabric.FabricObject & { rp?: object }).rp = { kind: "shape" };
    cv.add(o); cv.setActiveObject(o); cv.renderAll();
    setSheetOpen(true);
  };

  const addClipart = (path: string) => {
    if (!hasRoom()) return;
    const cv = cvRef.current!, z = zoneRect();
    const p = new fabric.Path(path, {
      left: z.left + z.w / 2, top: z.top + z.h / 2, originX: "center", originY: "center",
      fill: "#1b1b1f", scaleX: z.pxPerCm / 12, scaleY: z.pxPerCm / 12,
    });
    (p as fabric.FabricObject & { rp?: object }).rp = { kind: "clipart" };
    cv.add(p); cv.setActiveObject(p); cv.renderAll();
    setSheetOpen(true);
  };

  const addTemplate = (i: number) => {
    if (!hasRoom(3)) return;
    const cv = cvRef.current!, z = zoneRect();
    const mk = (text: string, top: number, size: number, font: string, weight = "400") => {
      const t = new fabric.IText(text, {
        left: z.left + z.w / 2, top: z.top + top, originX: "center", originY: "center",
        fontFamily: font, fontSize: z.pxPerCm * size, fontWeight: weight, fill: "#1b1b1f", textAlign: "center",
      });
      (t as fabric.FabricObject & { rp?: object }).rp = { kind: "text" };
      cv.add(t);
    };
    if (i === 0) {
      mk("YOUR BRAND", z.h * 0.32, 4.2, "Goga", "700");
      mk("est. 2026 · made in Nigeria", z.h * 0.45, 1.4, "Inter");
      mk("Lagos · Abuja · Port Harcourt", z.h * 0.72, 1.6, "Inter");
    } else {
      mk("TEAM", z.h * 0.25, 2.2, "Inter", "700");
      mk("NAME", z.h * 0.38, 5.5, "Goga", "700");
      mk("07", z.h * 0.6, 7, "Goga", "700");
    }
    cv.renderAll();
  };

  const onUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!/^image\/(png|jpe?g|svg\+xml)$/.test(file.type))
      return say("PNG, JPG or SVG only.");
    if (file.size > CHECKS.maxFileMb * 1024 * 1024)
      return say(`File is over ${CHECKS.maxFileMb} MB — try a smaller image.`);
    if (!hasRoom()) return;

    const url = URL.createObjectURL(file);
    const probe = new Image();
    probe.onload = async () => {
      try {
        let src = url, srcW = probe.naturalWidth, srcH = probe.naturalHeight;
        if (file.type === "image/svg+xml") {
          // rasterize the SVG — strips scripts, external refs and metadata,
          // and gives the artwork a fixed pixel size so the dpi check works
          const natW = srcW || 600, natH = srcH || 600;
          const w = Math.min(2000, Math.max(1000, natW * 2));
          const h = Math.round((w * natH) / natW);
          const c = document.createElement("canvas");
          c.width = w; c.height = h;
          c.getContext("2d")!.drawImage(probe, 0, 0, w, h);
          src = c.toDataURL("image/png"); srcW = w; srcH = h;
        }
        const img = await fabric.FabricImage.fromURL(src);
        const cv = cvRef.current!, z = zoneRect();
        const s = Math.min((z.w * 0.7) / (img.width || z.w), (z.h * 0.6) / (img.height || z.h));
        img.set({ left: z.left + z.w / 2, top: z.top + z.h / 2, originX: "center", originY: "center", scaleX: s, scaleY: s });
        (img as fabric.FabricObject & { rp?: object }).rp = { kind: "image", srcW, srcH };
        cv.add(img); cv.setActiveObject(img); cv.renderAll();
        setSheetOpen(true);
      } catch {
        say("That file can't be read — try a different image.");
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    probe.onerror = () => { URL.revokeObjectURL(url); say("That file can't be read — try a different image."); };
    probe.src = url;
  };

  const modSel = (fn: (o: fabric.FabricObject) => void) => {
    const o = cvRef.current?.getActiveObject();
    if (!o) return;
    fn(o); cvRef.current!.renderAll(); onCanvasChange();
  };

  const setProp = (p: Record<string, unknown>) => modSel((o) => o.set(p));

  const centerH = () => modSel((o) => o.set({ left: zoneRect().left + zoneRect().w / 2 }));
  const middleV = () => modSel((o) => o.set({ top: zoneRect().top + zoneRect().h / 2 }));
  const fitArea = () => modSel((o) => {
    const z = zoneRect(), m = CHECKS.safeMarginCm * z.pxPerCm;
    const s = Math.min((z.w - m * 2) / (o.width || 1), (z.h - m * 2) / (o.height || 1));
    o.set({ left: z.left + z.w / 2, top: z.top + z.h / 2, originX: "center", originY: "center", scaleX: s, scaleY: s });
  });
  const duplicate = () => {
    const cv = cvRef.current!, o = cv.getActiveObject();
    if (!o || !hasRoom()) return;
    o.clone(["rp"]).then((c) => {
      c.set({ left: (o.left || 0) + 20, top: (o.top || 0) + 20 });
      cv.add(c); cv.setActiveObject(c); cv.renderAll();
    });
  };
  const remove = () => {
    const cv = cvRef.current!, o = cv.getActiveObject();
    if (o) { cv.remove(o); cv.discardActiveObject(); cv.renderAll(); }
  };
  const toggleLock = () => modSel((o) => {
    const l = !o.lockMovementX;
    o.set({ lockMovementX: l, lockMovementY: l, lockScalingX: l, lockScalingY: l, lockRotation: l });
  });
  const order = (dir: "fwd" | "back") => modSel((o) => {
    if (dir === "fwd") cvRef.current!.bringObjectForward(o);
    else cvRef.current!.sendObjectBackwards(o);
  });

  const undo = () => {
    const h = histOf(sideId);
    if (!h.undo.length || !cvRef.current) return;
    h.redo.push(serialize());
    restore(h.undo.pop()!);
    setHist({ undo: h.undo.length, redo: h.redo.length });
  };
  const redo = () => {
    const h = histOf(sideId);
    if (!h.redo.length || !cvRef.current) return;
    h.undo.push(serialize());
    restore(h.redo.pop()!);
    setHist({ undo: h.undo.length, redo: h.redo.length });
  };

  const restore = async (json: string) => {
    const cv = cvRef.current!;
    restoringRef.current = true;
    await cv.loadFromJSON(json);
    cv.renderAll();
    restoringRef.current = false;
    runChecks(); updateSel(); updateLayers();
  };

  /* ---------- side switching ---------- */

  const switchSide = async (next: SideId) => {
    if (next === sideId) return;
    const cv = cvRef.current!;
    sidesRef.current[sideId] = serialize();
    setSideId(next);
    restoringRef.current = true;
    await cv.loadFromJSON(sidesRef.current[next] || '{"objects":[]}');
    cv.renderAll();
    restoringRef.current = false;
    const h = histOf(next);
    setHist({ undo: h.undo.length, redo: h.redo.length });
    setLayers([...cv.getObjects()].reverse());
    setTimeout(() => { runChecks(); reprice(); }, 30);
  };

  /* ---------- zoom / pan ---------- */

  const applyZoom = (nz: number) => {
    const cv = cvRef.current!, b = boardW();
    nz = Math.max(0.5, Math.min(3, nz));
    cv.zoomToPoint(new fabric.Point(b / 2, boardH() / 2), nz);
    setZoom(nz);
  };

  /* ---------- canvas init ---------- */

  useEffect(() => {
    const cv = new fabric.Canvas(elRef.current!, {
      preserveObjectStacking: true,
      selection: true,
      controlsAboveOverlay: true,
    });
    cvRef.current = cv;
    cv.setDimensions({ width: boardRef.current!.clientWidth, height: boardRef.current!.clientHeight });

    // restore saved design
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (saved?.sides) {
        sidesRef.current = saved.sides;
        if (saved.colorId) setColorId(saved.colorId);
        const sp = products.find((p) => p.name === saved.product);
        if (sp) setProduct(sp);
      }
    } catch { /* ignore corrupt */ }

    const load = async () => {
      restoringRef.current = true;
      await cv.loadFromJSON(sidesRef.current["front"] || '{"objects":[]}');
      restoringRef.current = false;
      cv.renderAll();
      setTimeout(() => { live.current.runChecks(); live.current.reprice(); live.current.snapshot(); }, 50);
    };
    load();

    const changed = () => live.current.onCanvasChange();
    const sel = () => live.current.updateSel();
    cv.on("object:added", changed);
    cv.on("object:modified", changed);
    cv.on("object:removed", changed);
    cv.on("text:changed", changed);
    cv.on("selection:created", sel);
    cv.on("selection:updated", sel);
    cv.on("selection:cleared", () => setSel(null));

    // brand-styled controls + rotation snap on every object
    cv.on("object:added", (e) => {
      const o = e.target;
      if (!o) return;
      o.set({
        cornerColor: "#ffffff", cornerStrokeColor: "#2563eb", cornerStyle: "circle",
        borderColor: "#2563eb", borderScaleFactor: 1.6,
        transparentCorners: false, cornerSize: 12, touchCornerSize: 26, padding: 4,
        snapAngle: 15, snapThreshold: 7,
      } as Partial<fabric.FabricObject>);
    });

    // snap to print-area centre/middle while dragging
    cv.on("object:moving", (e) => {
      const o = e.target;
      if (!o) return;
      const zr = live.current.zoneRect(), zm = cv.getZoom(), vpt = cv.viewportTransform!;
      const cx = zr.left + zr.w / 2, cy = zr.top + zr.h / 2;
      const c = o.getCenterPoint();
      const thr = 8 / zm;
      let v: number | undefined, h: number | undefined;
      if (Math.abs(c.x - cx) < thr) {
        o.setPositionByOrigin(new fabric.Point(cx, c.y), "center", "center");
        v = cx * vpt[0] + vpt[4];
      }
      if (Math.abs(c.y - cy) < thr) {
        o.setPositionByOrigin(new fabric.Point(o.getCenterPoint().x, cy), "center", "center");
        h = cy * vpt[3] + vpt[5];
      }
      setGuides({ v, h });
    });
    const clearGuides = () => setGuides({});
    cv.on("object:modified", clearGuides);
    cv.on("mouse:up", clearGuides);

    // pan when zoomed
    cv.on("mouse:down", (opt) => {
      if (cv.getZoom() > 1 && !opt.target) {
        panRef.current = { panning: true, x: (opt.e as MouseEvent).clientX, y: (opt.e as MouseEvent).clientY };
        cv.selection = false;
      }
    });
    cv.on("mouse:move", (opt) => {
      const p = panRef.current;
      if (!p.panning) return;
      const e = opt.e as MouseEvent;
      const vpt = cv.viewportTransform!;
      vpt[4] += e.clientX - p.x; vpt[5] += e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      cv.requestRenderAll();
    });
    cv.on("mouse:up", () => { panRef.current.panning = false; cv.selection = true; });

    // pinch-to-zoom + two-finger pan on touch; ctrl/cmd+wheel zoom at pointer
    const board = boardRef.current!;
    const pinch = { d: 0, cx: 0, cy: 0 };
    const tStart = (e: TouchEvent) => {
      if (e.touches.length === 2) { pinch.d = 0; panRef.current.panning = false; cv.skipTargetFind = true; cv.discardActiveObject(); }
    };
    const tMove = (e: TouchEvent) => {
      if (e.touches.length !== 2) return;
      e.preventDefault();
      const a = e.touches[0], b = e.touches[1];
      const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      const cx = (a.clientX + b.clientX) / 2, cy = (a.clientY + b.clientY) / 2;
      if (!pinch.d) { pinch.d = d; pinch.cx = cx; pinch.cy = cy; return; }
      const r = board.getBoundingClientRect();
      const nz = Math.max(0.5, Math.min(3, cv.getZoom() * (d / pinch.d)));
      cv.zoomToPoint(new fabric.Point(cx - r.left, cy - r.top), nz);
      cv.viewportTransform![4] += cx - pinch.cx;
      cv.viewportTransform![5] += cy - pinch.cy;
      pinch.d = d; pinch.cx = cx; pinch.cy = cy;
      cv.requestRenderAll();
      setZoom(nz);
    };
    const tEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) { pinch.d = 0; cv.skipTargetFind = false; }
    };
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const r = board.getBoundingClientRect();
      const nz = Math.max(0.5, Math.min(3, cv.getZoom() * (e.deltaY < 0 ? 1.1 : 0.91)));
      cv.zoomToPoint(new fabric.Point(e.clientX - r.left, e.clientY - r.top), nz);
      setZoom(nz);
    };
    board.addEventListener("touchstart", tStart, { passive: true });
    board.addEventListener("touchmove", tMove, { passive: false });
    board.addEventListener("touchend", tEnd);
    board.addEventListener("wheel", wheel, { passive: false });

    // keyboard: delete, arrows = 1mm, ctrl+arrows = 1cm, z/y undo, d duplicate, a select all
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT" || (e.target as HTMLElement)?.tagName === "TEXTAREA") return;
      const o = cv.getActiveObject();
      if (e.key === "Escape") { cv.discardActiveObject(); cv.renderAll(); return; }
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z") { e.shiftKey ? redo() : undo(); e.preventDefault(); return; }
      if (mod && e.key.toLowerCase() === "y") { redo(); e.preventDefault(); return; }
      if (mod && e.key.toLowerCase() === "d") { duplicate(); e.preventDefault(); return; }
      if (mod && e.key.toLowerCase() === "a") {
        e.preventDefault();
        const objs = cv.getObjects().filter((x) => x.selectable !== false);
        if (objs.length > 1) {
          cv.discardActiveObject();
          const sel = new fabric.ActiveSelection(objs, { canvas: cv });
          cv.setActiveObject(sel); cv.renderAll();
        }
        return;
      }
      if ((e.key === "Delete" || e.key === "Backspace") && o) { remove(); e.preventDefault(); return; }
      if (!o) return;
      const step = (mod ? 10 : 1) * (live.current.zoneRect().pxPerCm / 10); // mm or cm
      const d: Record<string, [number, number]> = {
        ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step],
      };
      if (d[e.key]) {
        o.set({ left: (o.left || 0) + d[e.key][0], top: (o.top || 0) + d[e.key][1] });
        o.setCoords(); cv.renderAll(); live.current.onCanvasChange(); e.preventDefault();
      }
    };
    window.addEventListener("keydown", key);
    const onResize = () => {
      cv.setDimensions({ width: boardRef.current!.clientWidth, height: boardRef.current!.clientHeight });
      cv.renderAll();
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("resize", onResize);
      board.removeEventListener("touchstart", tStart);
      board.removeEventListener("touchmove", tMove);
      board.removeEventListener("touchend", tEnd);
      board.removeEventListener("wheel", wheel);
      cv.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---------- derived ---------- */

  const z = zoneRect();
  const errors = checks.filter((c) => c.sev === "error").length;
  const printedSides = sideList.filter((s) => {
    const j = s.id === sideId ? null : sidesRef.current[s.id];
    // count current canvas for active side
    const n = s.id === sideId
      ? cvRef.current?.getObjects().length || 0
      : j ? JSON.parse(j).objects?.length || 0 : 0;
    return n > 0;
  });
  const selObj = cvRef.current?.getActiveObject();
  const selIsText = selObj instanceof fabric.IText;
  const selIsFill = !!selObj && itemFill(selObj) !== null;
  const layerName = (o: fabric.FabricObject) => {
    const t = (o as ITextLike).text;
    if (t) return t.slice(0, 22);
    const rp = (o as fabric.FabricObject & { rp?: { kind?: string } }).rp;
    if (rp?.kind === "image") return "Artwork";
    if (rp?.kind === "clipart") return "Clipart";
    return o.type === "i-text" ? "Text" : (o.type || "Item").replace(/^./, (c) => c.toUpperCase());
  };
  const pickLayer = (o: fabric.FabricObject) => {
    cvRef.current!.setActiveObject(o); cvRef.current!.renderAll(); updateSel(); setSheetOpen(true);
  };
  const deleteLayer = (o: fabric.FabricObject) => {
    cvRef.current!.remove(o); cvRef.current!.discardActiveObject(); cvRef.current!.renderAll();
  };
  const switchProduct = (p: Mock) => {
    if (p.name === product.name) return;
    sidesRef.current[sideId] = serialize();
    const allowed = VIEW_SIDES[p.view] || VIEW_SIDES.tee;
    const nextSide = allowed.includes(sideId) ? sideId : "front";
    setProduct(p);
    if (nextSide !== sideId) {
      setSideId(nextSide);
      restoringRef.current = true;
      cvRef.current!.loadFromJSON(sidesRef.current[nextSide] || '{"objects":[]}').then(() => {
        cvRef.current!.renderAll();
        restoringRef.current = false;
      });
    }
    setTimeout(() => { runChecks(); reprice(); autosave(); updateLayers(); }, 30);
  };

  /* ---------- send to print: render proofs per printed side ---------- */

  const sendToPrint = async () => {
    const cv = cvRef.current!;
    sidesRef.current[sideId] = serialize();
    const bw = cv.getWidth(), bh = cv.getHeight();
    const rows: { label: string; url: string }[] = [];
    for (const s of sideList) {
      const j = sidesRef.current[s.id];
      if (!j || !JSON.parse(j).objects?.length) continue;
      const tmp = new fabric.StaticCanvas(document.createElement("canvas"), { width: bw, height: bh, backgroundColor: "#f4f4ef" });
      await tmp.loadFromJSON(j);
      const photo = product.photos
        ? (s.id === "leftSleeve" || s.id === "rightSleeve" ? product.photos.sleeve : product.photos[s.id])
        : undefined;
      const bg = await fabric.FabricImage
        .fromURL(photo || garmentDataUrl(product.view, s.id, activeColor?.hex || "#fff", 960))
        .catch(() => null);
      if (bg) {
        if (photo && activeColor && !/^#f{3,8}$/i.test(activeColor.hex)) {
          bg.filters.push(new fabric.filters.BlendColor({ color: activeColor.hex, mode: "multiply" }));
          bg.applyFilters();
        }
        const sc = Math.min(bw / (bg.width || 1), bh / (bg.height || 1)) * 0.94;
        bg.set({ scaleX: sc, scaleY: sc, left: bw / 2, top: bh / 2, originX: "center", originY: "center", flipX: s.id === "rightSleeve" });
        tmp.add(bg); tmp.moveObjectTo(bg, 0);
      }
      tmp.renderAll();
      rows.push({ label: s.label, url: tmp.toDataURL({ format: "png", multiplier: 2 }) });
      tmp.dispose();
    }
    if (!rows.length) return say("Add something to a side first.");
    setProofRows(rows);
    setProofOpen(true);
  };

  const priceLines = () => {
    const rows: [string, number][] = [[`${product.name} (base)`, PRICING.base]];
    for (const s of sideList) {
      const j = sidesRef.current[s.id];
      const n = j ? JSON.parse(j).objects?.length || 0 : 0;
      if (!n) continue;
      const isBig = s.id === "front" || s.id === "back";
      rows.push([`${s.label} print`, isBig ? PRICING.frontOrBackPrint : PRICING.sleevePrint]);
      if (n > 1) rows.push([`${s.label}: ${n - 1} extra item${n > 2 ? "s" : ""}`, (n - 1) * PRICING.extraItem]);
    }
    return rows;
  };

  const toolButtons = (
    <>
      <button className="dc-tool" onClick={addText}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 6h16M12 6v14M8 20h8" /></svg>Add text
      </button>
      <label className="dc-tool">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 16V4m0 0L7 9m5-5 5 5M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" /></svg>Upload artwork
        <input type="file" accept="image/png,image/jpeg,image/svg+xml" hidden onChange={onUpload} />
      </label>
      <button className="dc-tool" onClick={() => addShape("circle")}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="7" /></svg>Add shape
      </button>
    </>
  );

  return (
    <div className="dc-root">
      {/* ---- top bar ---- */}
      <header className="dc-top">
        <div className="dc-top-brand"><span className="dc-mark">R</span><span>Real Printing<small>design studio</small></span></div>
        <div className="dc-top-title">Untitled design<span>{savedAt ? `Auto-saved ${savedAt}` : "Auto-saves to your account"}</span></div>
        <div className="dc-top-actions">
          <Link className="dc-tbtn dc-back" to="/dashboard">← Dashboard</Link>
          <button className="dc-tbtn" onClick={undo} disabled={!hist.undo} title="Undo">↶</button>
          <button className="dc-tbtn" onClick={redo} disabled={!hist.redo} title="Redo">↷</button>
          <span className="dc-price">₦{price.toLocaleString()} <small>est.</small></span>
          <button className="dc-send" disabled={errors > 0} onClick={sendToPrint}
            title={errors ? "Fix the errors to continue" : `${printedSides.length || "No"} printed side${printedSides.length === 1 ? "" : "s"}`}>
            {errors ? `${errors} error${errors > 1 ? "s" : ""} to fix` : "Send to print"}
          </button>
        </div>
      </header>

      <div className="dc-body">
        {/* ---- left panel ---- */}
        <aside className="dc-left">
          <div className="dc-group">
            <h5>Product</h5>
            <div className="dc-chips">
              {products.map((p) => (
                <button key={p.name} className={`dc-chip ${p.name === product.name ? "on" : ""}`}
                  onClick={() => switchProduct(p)}>
                  <span>{p.emoji || "👕"}</span>{p.name.split(" ").slice(-1)[0]}
                </button>
              ))}
            </div>
          </div>
          <div className="dc-group">
            <h5>Add elements</h5>
            {toolButtons}
          </div>
          <div className="dc-group">
            <h5>Product colour</h5>
            <div className="dc-swatches">
              {colors.map((c) => (
                <button key={c.id} className={`dc-sw ${(activeColor?.id === c.id) ? "on" : ""}`}
                  style={{ background: c.hex }} title={c.name} aria-label={c.name}
                  onClick={() => { setColorId(c.id); setTimeout(runChecks, 30); }} />
              ))}
            </div>
          </div>
          <div className="dc-group">
            <h5>More</h5>
            <details className="dc-more">
              <summary>Clipart</summary>
              <div className="dc-clipart-grid">
                {CLIPART.map((c) => (
                  <button key={c.id} className="dc-clipart" title={c.name} onClick={() => addClipart(c.path)}>
                    <svg viewBox="0 0 100 100"><path d={c.path} fill="currentColor" /></svg>
                  </button>
                ))}
              </div>
            </details>
            <details className="dc-more">
              <summary>Shapes</summary>
              <div className="dc-shapes-row">
                <button className="dc-shape-btn" onClick={() => addShape("rect")}>▭ Rectangle</button>
                <button className="dc-shape-btn" onClick={() => addShape("triangle")}>▲ Triangle</button>
              </div>
            </details>
            <details className="dc-more">
              <summary>Templates</summary>
              <div className="dc-templates">
                <button className="dc-template" onClick={() => addTemplate(0)}><b>YOUR BRAND</b><small>est. 2026</small></button>
                <button className="dc-template" onClick={() => addTemplate(1)}><b>TEAM NAME 07</b></button>
              </div>
            </details>
          </div>
          <div className="dc-group">
            <h5>Tips</h5>
            <div className="dc-note">Click an element to select it. Drag to move, corner handles to resize. Press <b>Delete</b> to remove.</div>
          </div>
        </aside>

        {/* ---- centre ---- */}
        <main className="dc-centre">
          <div className="dc-hint">
            <span><kbd>Click</kbd> select</span><span><kbd>Drag</kbd> move</span>
            <span><kbd>Handle</kbd> resize</span><span><kbd>Del</kbd> remove</span>
            <span className="dc-hint-sides">
              {sideList.map((s) => (
                <button key={s.id} className={`dc-sidetab ${s.id === sideId ? "on" : ""}`}
                  onClick={() => switchSide(s.id)}>{s.label}</button>
              ))}
            </span>
          </div>

          <div className="dc-stage">
            <div className="dc-shell">
              <div className="dc-board" ref={boardRef} style={{ background: "#f4f4ef" }}>
                {sidePhoto ? (
                  <div className="dc-mock dc-photo" style={{ opacity: preview ? 1 : 0.92 }}>
                    <div className="dc-mock-tint" style={{
                      background: activeColor?.hex || "#ffffff",
                      WebkitMaskImage: `url(${sidePhoto})`, maskImage: `url(${sidePhoto})`,
                    }} />
                    <img src={sidePhoto} alt={product.name} draggable={false}
                      style={{ mixBlendMode: "multiply", transform: mirrorPhoto ? "scaleX(-1)" : undefined }} />
                  </div>
                ) : (
                  <div className="dc-mock" style={{ opacity: preview ? 1 : 0.92 }}>
                    <GarmentMock view={product.view} side={side.id} hex={activeColor?.hex || "#ffffff"} />
                  </div>
                )}
                <canvas ref={elRef} className="dc-canvas" />
                {!preview && (
                  <>
                    <div className="dc-zone" style={{ left: z.left, top: z.top, width: z.w, height: z.h }}>
                      <span className="dc-zone-label">Print area · {side.cmW}×{side.cmH} cm</span>
                      <div className="dc-zone-safe" style={{ inset: CHECKS.safeMarginCm * z.pxPerCm }} />
                    </div>
                    {side.collar && (
                      <div className="dc-collar" style={{ left: z.left + z.w * 0.32, top: z.top - z.pxPerCm * 3.4, width: z.w * 0.36, height: z.pxPerCm * 3.2 }}>
                        <span>no print</span>
                      </div>
                    )}
                  </>
                )}
                {guides.v !== undefined && <div className="dc-guide-v" style={{ left: guides.v }} />}
                {guides.h !== undefined && <div className="dc-guide-h" style={{ top: guides.h }} />}
              </div>
            </div>
          </div>

          <div className="dc-cfoot">
            <button className="dc-tool-btn" onClick={centerH}>Center</button>
            <button className="dc-tool-btn" onClick={middleV}>Middle</button>
            <button className="dc-tool-btn" onClick={fitArea}>Fit to area</button>
            <span className="dc-toolbar-sep" />
            <button className="dc-tool-btn" onClick={() => applyZoom(zoom - 0.25)}>−</button>
            <span className="dc-zoom-val">{Math.round(zoom * 100)}%</span>
            <button className="dc-tool-btn" onClick={() => applyZoom(zoom + 0.25)}>+</button>
            <button className="dc-tool-btn" onClick={() => { applyZoom(1); cvRef.current!.setViewportTransform([1,0,0,1,0,0]); cvRef.current!.renderAll(); }}>Reset</button>
            <button className="dc-tool-btn dc-preview-toggle" onClick={() => setPreview(!preview)}>
              {preview ? "← Edit" : "Preview"}
            </button>
            <span className="dc-layer-count">
              {layers.length} layer{layers.length === 1 ? "" : "s"} · {side.label}
              {" — "}{printedSides.length ? `prints: ${printedSides.map((s) => s.label).join(" + ")}` : "no prints yet"}
            </span>
          </div>
        </main>

        {/* ---- right panel / mobile sheet ---- */}
        <div className={`dc-panel ${sheetOpen ? "open" : ""}`}>
          <button className="dc-sheet-close" onClick={() => setSheetOpen(false)}>×</button>
          <div className="dc-panel-scroll">

            <div className="dc-panel-sec">
              <h4>Layers</h4>
              {!layers.length && <div className="dc-note">No layers yet. Add text or artwork.</div>}
              {layers.map((o, i) => (
                <div key={i} className={`dc-layer ${cvRef.current?.getActiveObject() === o ? "on" : ""}`}
                  onClick={() => pickLayer(o)}>
                  <span className="dc-layer-ic">{(o as ITextLike).text ? "T" : "▢"}</span>
                  <span className="dc-layer-name">{layerName(o)}</span>
                  <button className="dc-layer-x" title="Delete" onClick={(e) => { e.stopPropagation(); deleteLayer(o); }}>×</button>
                </div>
              ))}
            </div>

            {sel && selObj && (
              <div className="dc-panel-sec" key={uidOf(selObj)}>
                <h4>Selected · {sel.type.replace("i-", "").replace("activeselection", "group")}</h4>
                <p className="dc-sel-meta">
                  {sel.wCm} × {sel.hCm} cm · {sel.rot}°
                  {sel.dpi ? ` · ${sel.dpi} dpi` : ""}
                </p>

                {selIsText && (
                  <>
                    <label className="dc-field">
                      <span>Text</span>
                      <input type="text" defaultValue={(selObj as fabric.IText)?.text}
                        onChange={(e) => setProp({ text: e.target.value })} />
                    </label>
                    <label className="dc-field">
                      <span>Font</span>
                      <select defaultValue={(selObj as fabric.IText)?.fontFamily}
                        onChange={(e) => setProp({ fontFamily: e.target.value })}>
                        {FONTS.map((f) => <option key={f} value={f} style={{ fontFamily: f }}>{f}</option>)}
                      </select>
                    </label>
                    <label className="dc-field">
                      <span>Size</span>
                      <input type="range" min={1} max={12} step={0.2}
                        defaultValue={+(sel.hCm * 0.6).toFixed(1)}
                        onChange={(e) => setProp({ fontSize: parseFloat(e.target.value) * zoneRect().pxPerCm })} />
                    </label>
                    <div className="dc-btn-row">
                      <button className="dc-tool-btn" onClick={() => setProp({ fontWeight: (selObj as fabric.IText)?.fontWeight === "bold" ? "normal" : "bold" })}><b>B</b></button>
                      <button className="dc-tool-btn" onClick={() => setProp({ fontStyle: (selObj as fabric.IText)?.fontStyle === "italic" ? "normal" : "italic" })}><i>I</i></button>
                      <button className="dc-tool-btn" onClick={() => setProp({ textAlign: "left" })}>⟸</button>
                      <button className="dc-tool-btn" onClick={() => setProp({ textAlign: "center" })}>⟷</button>
                      <button className="dc-tool-btn" onClick={() => setProp({ textAlign: "right" })}>⟹</button>
                    </div>
                    <label className="dc-field">
                      <span>Letter spacing</span>
                      <input type="range" min={-100} max={800} step={10} defaultValue={0}
                        onChange={(e) => setProp({ charSpacing: +e.target.value })} />
                    </label>
                  </>
                )}

                {selIsFill && (
                  <div className="dc-field">
                    <span>Colour</span>
                    <div className="dc-colour-row">
                      {TEXT_COLOURS.map((c) => (
                        <button key={c} className="dc-sw" style={{ background: c }} onClick={() => setProp({ fill: c })} />
                      ))}
                    </div>
                  </div>
                )}

                <label className="dc-field">
                  <span>Rotation</span>
                  <input type="range" min={-180} max={180} step={15} value={sel.rot}
                    onChange={(e) => setProp({ angle: +e.target.value })} />
                </label>

                <div className="dc-btn-grid">
                  <button className="dc-tool-btn" onClick={duplicate}>Duplicate</button>
                  <button className="dc-tool-btn" onClick={() => order("fwd")}>Bring fwd</button>
                  <button className="dc-tool-btn" onClick={() => order("back")}>Send back</button>
                  <button className="dc-tool-btn" onClick={toggleLock}>{sel.locked ? "Unlock" : "Lock"}</button>
                  <button className="dc-tool-btn danger" onClick={remove}>Delete</button>
                </div>
                <button className="dc-tool-btn" style={{ marginTop: 8, width: "100%" }}
                  onClick={() => { cvRef.current?.discardActiveObject(); cvRef.current?.renderAll(); }}>Done</button>
              </div>
            )}

            <div className="dc-panel-sec">
              <h4>Need a hand?</h4>
              <div className="dc-note">Our designers can clean up your artwork, fix resolution issues and prepare print-ready files.</div>
              <a className="dc-tool" style={{ marginTop: 10, textDecoration: "none" }}
                href="https://wa.me/2348108385033?text=Hi%20Real%20Printing!%20I%20need%20a%20designer%20to%20help%20finish%20my%20design"
                target="_blank" rel="noreferrer">Request a designer →</a>
            </div>

            <div className="dc-panel-sec">
              <h4>Print checks {checks.length ? <span className={`dc-check-count ${errors ? "err" : "warn"}`}>{checks.length}</span> : <span className="dc-check-ok">✓ all good</span>}</h4>
              {checks.map((c, i) => (
                <div key={i} className={`dc-check ${c.sev}`}>
                  <span className="dc-check-icon">{c.sev === "error" ? "⛔" : "⚠"}</span>
                  <p>{c.msg}</p>
                  {c.item && <button className="dc-check-goto" onClick={() => { cvRef.current!.setActiveObject(c.item!); cvRef.current!.renderAll(); updateSel(); }}>Select</button>}
                </div>
              ))}
              {!checks.length && <p className="dc-hint">Everything in the print area will print cleanly.</p>}
            </div>
          </div>
        </div>
      </div>

      {/* mobile tools button */}
      <button className="dc-mobile-panel" onClick={() => setSheetOpen(true)}>Layers &amp; tools</button>

      {/* ---- proof modal ---- */}
      {proofOpen && (
        <div className="dc-proof" onClick={(e) => e.target === e.currentTarget && setProofOpen(false)}>
          <div className="dc-proof-card">
            <div className="dc-proof-head">
              <h3>Ready to print</h3>
              <button className="dc-sheet-close" onClick={() => setProofOpen(false)}>×</button>
            </div>
            <p className="dc-note" style={{ margin: "0 0 14px" }}>
              {printedSides.length} printed side{printedSides.length === 1 ? "" : "s"} on the {product.name}
              {activeColor ? ` · ${activeColor.name}` : ""}. Check the preview, then send it to us.
            </p>
            <div className="dc-proof-imgs">
              {proofRows.map((r) => (
                <figure key={r.label}>
                  <img src={r.url} alt={`${r.label} proof`} />
                  <figcaption>{r.label} · <a href={r.url} download={`rp-design-${r.label.toLowerCase().replace(/\s+/g, "-")}.png`}>PNG</a></figcaption>
                </figure>
              ))}
            </div>
            <div className="dc-price-rows">
              {priceLines().map(([l, v]) => (
                <div key={l}><span>{l}</span><b>₦{v.toLocaleString()}</b></div>
              ))}
              <div className="dc-price-total"><span>Estimated total</span><b>₦{price.toLocaleString()}</b></div>
            </div>
            <p className="dc-note" style={{ margin: "10px 0 14px" }}>Final price is confirmed by our team — qty, delivery and technique apply.</p>
            <a className="dc-proof-send" target="_blank" rel="noreferrer"
              href={`https://wa.me/2348108385033?text=${encodeURIComponent(
                `Hi Real Printing! I'd like to send this design to print:\n• ${product.name}${activeColor ? ` (${activeColor.name})` : ""}\n• ${printedSides.map((s) => s.label).join(", ")} print${printedSides.length > 1 ? "s" : ""}\n• Estimated: ₦${price.toLocaleString()}`
              )}`}>
              Send to print on WhatsApp →
            </a>
          </div>
        </div>
      )}

      {/* toast */}
      <div className={`dc-toast ${toast ? "show" : ""}`}>{toast}</div>
    </div>
  );
}

type ITextLike = fabric.FabricObject & { text?: string };
