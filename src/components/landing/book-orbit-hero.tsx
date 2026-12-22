"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  Check,
  Grid2x2,
  Orbit,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { AralinLogo } from "@/components/brand/aralin-logo";
import {
  ORBIT_BOOKS,
  ORBIT_CATEGORIES,
  type OrbitBook,
  type OrbitCategory,
} from "@/data/orbit-books";
import { BookCoverArt } from "./book-cover-art";
import "./book-orbit.css";

const SHELF_STORAGE_KEY = "aralin-folio-shelf-v1";
const THROW_TOASTS = [
  "Nice throw.",
  "It always comes back.",
  "Gravity: optional.",
] as const;

const MINI_PALETTES = [
  { front: "#f26b1d", back: "#1f4a3a", ink: "#141414", backInk: "#efe6d4" },
  { front: "#1d4fd6", back: "#f5e72d", ink: "#f4f1ea", backInk: "#141414" },
  { front: "#ec3d8c", back: "#121212", ink: "#ffe066", backInk: "#d7ff3a" },
  { front: "#c9b8ee", back: "#f0491f", ink: "#141414", backInk: "#141414" },
] as const;

type ViewMode = "orbit" | "grid";

interface BookPhysics {
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
  s: number;
  o: number;
  open: number;
  vx: number;
  vy: number;
  vz: number;
  vrx: number;
  vry: number;
  vrz: number;
  vs: number;
  vo: number;
  vopen: number;
  tiltOffset: number;
  released: boolean;
}

interface OrbitLUT {
  xs: Float32Array;
  ys: Float32Array;
  cum: Float32Array;
  total: number;
  n: number;
}

function normalizeFold(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function computeBookDimensions(w: number): { bw: number; bh: number } {
  const bw =
    w < 760
      ? Math.min(w * 0.3, 140)
      : clamp(w * 0.128, 130, 230);
  return { bw, bh: bw * 1.327 };
}

/**
 * Samples the rounded-rectangle superellipse (exponent 0.5) at 720 points and
 * builds a cumulative arc-length table so active books stay evenly spaced.
 */
function buildOrbitLUT(w: number, h: number): OrbitLUT {
  const n = 720;
  const xs = new Float32Array(n + 1);
  const ys = new Float32Array(n + 1);
  const cum = new Float32Array(n + 1);

  const isMobile = w < 760;
  const rx = (isMobile ? 0.5 : 0.42) * w;
  const ry = (isMobile ? 0.42 : 0.43) * h;
  const cx = w * 0.5;
  const cy = h * 0.53;

  let total = 0;
  for (let k = 0; k <= n; k++) {
    // Offset by -PI/2 so index 0 starts near top-right cleanly
    const theta = (k / n) * Math.PI * 2 - Math.PI * 0.5;
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    const px = cx + rx * Math.sign(c) * Math.pow(Math.abs(c), 0.5);
    const py = cy + ry * Math.sign(s) * Math.pow(Math.abs(s), 0.5);
    xs[k] = px;
    ys[k] = py;
    if (k > 0) {
      total += Math.hypot(px - xs[k - 1], py - ys[k - 1]);
    }
    cum[k] = total;
  }

  return { xs, ys, cum, total, n };
}

function sampleOrbitLUT(lut: OrbitLUT, fracRaw: number): { x: number; y: number } {
  const frac = ((fracRaw % 1) + 1) % 1;
  const target = frac * lut.total;

  let lo = 0;
  let hi = lut.n;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (lut.cum[mid] < target) lo = mid;
    else hi = mid;
  }

  const segLen = lut.cum[hi] - lut.cum[lo];
  const t = segLen > 1e-5 ? (target - lut.cum[lo]) / segLen : 0;
  return {
    x: lut.xs[lo] + (lut.xs[hi] - lut.xs[lo]) * t,
    y: lut.ys[lo] + (lut.ys[hi] - lut.ys[lo]) * t,
  };
}

function highlightMatch(text: string, query: string): React.ReactNode {
  const qFold = normalizeFold(query.trim());
  if (!qFold) return text;

  const textFold = normalizeFold(text);
  const idx = textFold.indexOf(qFold);
  if (idx === -1) return text;

  // Map folded index back onto original characters cleanly
  return (
    <>
      {text.slice(0, idx)}
      <mark className="folio-mark">{text.slice(idx, idx + qFold.length)}</mark>
      {text.slice(idx + qFold.length)}
    </>
  );
}

export function BookOrbitHero() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const bookRefs = useRef<Array<HTMLDivElement | null>>([]);
  const shadowRefs = useRef<Array<HTMLDivElement | null>>([]);
  const frontRefs = useRef<Array<HTMLDivElement | null>>([]);
  const sheenRefs = useRef<Array<HTMLDivElement | null>>([]);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const searchWrapRef = useRef<HTMLDivElement | null>(null);
  const shelfBtnRef = useRef<HTMLButtonElement | null>(null);
  const shelfMenuRef = useRef<HTMLDivElement | null>(null);
  const addShelfBtnRef = useRef<HTMLButtonElement | null>(null);

  const [mode, setMode] = useState<ViewMode>("orbit");
  const [selectedCategory, setSelectedCategory] = useState<OrbitCategory | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchHighlightIdx, setSearchHighlightIdx] = useState(0);

  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [coverOpen, setCoverOpen] = useState(false);

  const [shelfIds, setShelfIds] = useState<string[]>([]);
  const [shelfMenuOpen, setShelfMenuOpen] = useState(false);
  const [shelfBumpKey, setShelfBumpKey] = useState(0);

  const [miniPaletteIdx, setMiniPaletteIdx] = useState(0);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [tooltipBook, setTooltipBook] = useState<OrbitBook | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const openCoverTimerRef = useRef<number | null>(null);
  const throwCountRef = useRef(0);

  // Hydrate My Shelf from localStorage
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(SHELF_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const valid = parsed.filter(
            (id): id is string =>
              typeof id === "string" && ORBIT_BOOKS.some((b) => b.id === id)
          );
          setShelfIds(valid);
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const persistShelf = useCallback((next: string[]) => {
    setShelfIds(next);
    try {
      window.localStorage.setItem(SHELF_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const showToast = useCallback((message: string) => {
    setToastMsg(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, 2400);
  }, []);

  // Matching indices based on accent-insensitive search & category filter
  const activeBookIds = useMemo(() => {
    const q = normalizeFold(searchQuery.trim());
    return ORBIT_BOOKS.filter((book) => {
      if (selectedCategory && book.category !== selectedCategory) return false;
      if (!q) return true;
      const hay = normalizeFold(`${book.title} ${book.author} ${book.category}`);
      return hay.includes(q);
    }).map((b) => b.id);
  }, [selectedCategory, searchQuery]);

  const searchResults = useMemo(() => {
    const q = normalizeFold(searchQuery.trim());
    if (!q) return ORBIT_BOOKS.slice(0, 6);
    return ORBIT_BOOKS.filter((book) =>
      normalizeFold(`${book.title} ${book.author} ${book.category}`).includes(q)
    );
  }, [searchQuery]);

  const focusedBook = useMemo(
    () => (focusedId ? ORBIT_BOOKS.find((b) => b.id === focusedId) ?? null : null),
    [focusedId]
  );

  // Shared mutable engine state read directly by the 60fps spring RAF loop
  const engineRef = useRef<{
    w: number;
    h: number;
    bw: number;
    bh: number;
    lut: OrbitLUT;
    reduced: boolean;
    elapsed: number;
    phase: number;
    phaseV: number;
    mode: ViewMode;
    focusedIndex: number;
    coverOpen: boolean;
    activeMask: boolean[];
    activeList: number[];
    hoveredIdx: number;
    mouseX: number;
    mouseY: number;
    mouseActive: boolean;
    // Book drag-to-throw
    grabIdx: number;
    grabStartX: number;
    grabStartY: number;
    grabOffX: number;
    grabOffY: number;
    grabLastX: number;
    grabLastY: number;
    grabLastT: number;
    grabVx: number;
    grabVy: number;
    grabMoved: number;
    // Empty stage spin drag
    stageDrag: boolean;
    stageLastX: number;
    books: BookPhysics[];
  }>({
    w: 1440,
    h: 900,
    bw: 184,
    bh: 244,
    lut: buildOrbitLUT(1440, 900),
    reduced: false,
    elapsed: 0,
    phase: 0,
    phaseV: 0,
    mode: "orbit",
    focusedIndex: -1,
    coverOpen: false,
    activeMask: ORBIT_BOOKS.map(() => true),
    activeList: ORBIT_BOOKS.map((_, i) => i),
    hoveredIdx: -1,
    mouseX: 720,
    mouseY: 450,
    mouseActive: false,
    grabIdx: -1,
    grabStartX: 0,
    grabStartY: 0,
    grabOffX: 0,
    grabOffY: 0,
    grabLastX: 0,
    grabLastY: 0,
    grabLastT: 0,
    grabVx: 0,
    grabVy: 0,
    grabMoved: 0,
    stageDrag: false,
    stageLastX: 0,
    books: ORBIT_BOOKS.map((b) => ({
      x: 720,
      y: 477,
      z: -40,
      rx: 0,
      ry: 0,
      rz: b.baseTilt,
      s: 0.15,
      o: 0,
      open: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      vrx: 0,
      vry: 0,
      vrz: 0,
      vs: 0,
      vo: 0,
      vopen: 0,
      tiltOffset: b.baseTilt,
      released: false,
    })),
  });

  // Open a book into Focus View with 650ms automatic cover open
  const openFocusBook = useCallback((bookId: string) => {
    const idx = ORBIT_BOOKS.findIndex((b) => b.id === bookId);
    if (idx === -1) return;

    if (openCoverTimerRef.current !== null) {
      window.clearTimeout(openCoverTimerRef.current);
      openCoverTimerRef.current = null;
    }

    setSearchOpen(false);
    setShelfMenuOpen(false);
    setTooltipBook(null);
    engineRef.current.hoveredIdx = -1;
    engineRef.current.focusedIndex = idx;
    setFocusedId(bookId);

    if (engineRef.current.reduced) {
      engineRef.current.coverOpen = true;
      setCoverOpen(true);
    } else {
      engineRef.current.coverOpen = false;
      setCoverOpen(false);
      openCoverTimerRef.current = window.setTimeout(() => {
        engineRef.current.coverOpen = true;
        setCoverOpen(true);
        openCoverTimerRef.current = null;
      }, 650);
    }
  }, []);

  const closeFocus = useCallback(() => {
    if (openCoverTimerRef.current !== null) {
      window.clearTimeout(openCoverTimerRef.current);
      openCoverTimerRef.current = null;
    }
    engineRef.current.coverOpen = false;
    engineRef.current.focusedIndex = -1;
    setCoverOpen(false);
    setFocusedId(null);
  }, []);

  const stepFocusBook = useCallback(
    (delta: 1 | -1) => {
      if (!focusedId) return;
      const pool = activeBookIds.length > 0 ? activeBookIds : ORBIT_BOOKS.map((b) => b.id);
      const curPos = pool.indexOf(focusedId);
      const nextIdx =
        curPos === -1
          ? 0
          : (((curPos + delta) % pool.length) + pool.length) % pool.length;
      openFocusBook(pool[nextIdx]);
    },
    [focusedId, activeBookIds, openFocusBook]
  );

  // Toggle Orbit <-> Grid with energetic spring velocity kick
  const toggleViewMode = useCallback((nextMode: ViewMode) => {
    setMode((prev) => {
      if (prev === nextMode) return prev;
      const st = engineRef.current;
      st.mode = nextMode;
      if (!st.reduced) {
        st.books.forEach((b, i) => {
          const sgn = i % 2 === 0 ? 1 : -1;
          b.vz += 160 + (i % 4) * 35;
          b.vrz += sgn * (95 + (i % 3) * 35);
        });
      }
      return nextMode;
    });
  }, []);

  // Inline mini-book click: shuffle tilts + kick velocities + toast
  const handleShuffleRing = useCallback(() => {
    const st = engineRef.current;
    st.books.forEach((b, idx) => {
      const rand = ((Math.sin((idx + 1) * (performance.now() * 0.013 + 7.3)) + 1) * 0.5);
      b.tiltOffset = Math.round((rand * 2 - 1) * 20);
      if (!st.reduced) {
        b.vx += (Math.random() - 0.5) * 460;
        b.vy += (Math.random() - 0.5) * 360;
        b.vz += 120 + Math.random() * 140;
        b.vrz += (Math.random() - 0.5) * 260;
      }
    });
    if (!st.reduced) {
      st.phaseV += 0.085;
    }
    setMiniPaletteIdx((prev) => (prev + 1) % MINI_PALETTES.length);
    showToast("Shelf shuffled");
  }, [showToast]);

  // Add to Shelf with parabolic arc-fly clone into My Shelf pill
  const handleToggleShelf = useCallback(
    (book: OrbitBook) => {
      const alreadySaved = shelfIds.includes(book.id);
      if (alreadySaved) {
        persistShelf(shelfIds.filter((id) => id !== book.id));
        showToast(`Removed "${book.title}"`);
        return;
      }

      const nextShelf = [...shelfIds, book.id];
      const sourceEl = addShelfBtnRef.current;
      const targetEl = shelfBtnRef.current;

      if (engineRef.current.reduced || !sourceEl || !targetEl) {
        persistShelf(nextShelf);
        setShelfBumpKey((k) => k + 1);
        showToast(`Saved "${book.title}" to My Shelf`);
        return;
      }

      const src = sourceEl.getBoundingClientRect();
      const dst = targetEl.getBoundingClientRect();
      const clone = document.createElement("div");
      clone.style.position = "fixed";
      clone.style.left = "0";
      clone.style.top = "0";
      clone.style.width = "34px";
      clone.style.height = "46px";
      clone.style.borderRadius = "3px";
      clone.style.background = book.cover;
      clone.style.border = `2px solid ${book.spine}`;
      clone.style.boxShadow = "0 12px 24px rgba(20,20,20,0.28)";
      clone.style.zIndex = "90";
      clone.style.pointerEvents = "none";
      document.body.appendChild(clone);

      const x0 = src.left + src.width * 0.5 - 17;
      const y0 = src.top + src.height * 0.5 - 23;
      const x1 = dst.left + dst.width * 0.5 - 17;
      const y1 = dst.top + dst.height * 0.5 - 23;
      const arcPeak = Math.min(y0, y1) - 110;
      const dur = 580;
      const startTs = performance.now();

      const fly = (now: number) => {
        const p = clamp((now - startTs) / dur, 0, 1);
        const e = 1 - Math.pow(1 - p, 3);
        const cx = x0 + (x1 - x0) * e;
        // Quadratic Bezier parabolic arc
        const inv = 1 - e;
        const cy = inv * inv * y0 + 2 * inv * e * arcPeak + e * e * y1;
        const scale = 1 - 0.55 * e;
        const rot = -14 + e * 38;
        clone.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0) scale(${scale.toFixed(3)}) rotate(${rot.toFixed(1)}deg)`;
        clone.style.opacity = p > 0.85 ? String((1 - p) / 0.15) : "1";

        if (p < 1) {
          window.requestAnimationFrame(fly);
        } else {
          clone.remove();
          persistShelf(nextShelf);
          setShelfBumpKey((k) => k + 1);
          showToast(`Saved "${book.title}" to My Shelf`);
        }
      };

      window.requestAnimationFrame(fly);
    },
    [shelfIds, persistShelf, showToast]
  );

  // Sync filter mask & mode to engineRef
  useEffect(() => {
    const activeSet = new Set(activeBookIds);
    const mask = ORBIT_BOOKS.map((b) => activeSet.has(b.id));
    const list: number[] = [];
    mask.forEach((isActive, idx) => {
      if (isActive) list.push(idx);
    });
    engineRef.current.activeMask = mask;
    engineRef.current.activeList = list;
  }, [activeBookIds]);

  useEffect(() => {
    engineRef.current.mode = mode;
  }, [mode]);

  useEffect(() => {
    engineRef.current.coverOpen = coverOpen;
  }, [coverOpen]);

  // Listen to prefers-reduced-motion
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      engineRef.current.reduced = mq.matches;
      if (mq.matches) {
        engineRef.current.books.forEach((b) => {
          b.released = true;
        });
      }
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  // Global keyboard shortcuts: `/` search focus, `Esc`, `ArrowLeft`/`ArrowRight` in focus
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);

      if (e.key === "/" && !isInput && !focusedId) {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchOpen(true);
        return;
      }

      if (e.key === "Escape") {
        if (focusedId) {
          closeFocus();
        } else if (shelfMenuOpen) {
          setShelfMenuOpen(false);
        } else if (searchOpen) {
          setSearchOpen(false);
          searchInputRef.current?.blur();
        } else if (searchQuery) {
          setSearchQuery("");
        }
        return;
      }

      if (focusedId && !isInput) {
        if (e.key === "ArrowRight") {
          e.preventDefault();
          stepFocusBook(1);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          stepFocusBook(-1);
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [focusedId, closeFocus, stepFocusBook, shelfMenuOpen, searchOpen, searchQuery]);

  // Close search & shelf dropdowns on outside pointerdown
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const node = e.target as Node;
      if (searchOpen && searchWrapRef.current && !searchWrapRef.current.contains(node)) {
        setSearchOpen(false);
      }
      if (
        shelfMenuOpen &&
        shelfMenuRef.current &&
        !shelfMenuRef.current.contains(node) &&
        shelfBtnRef.current &&
        !shelfBtnRef.current.contains(node)
      ) {
        setShelfMenuOpen(false);
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, [searchOpen, shelfMenuOpen]);

  // Stage wheel, empty-stage drag spin, pointer drag-to-throw, and spring RAF loop
  useEffect(() => {
    const stageEl = stageRef.current;
    if (!stageEl) return;

    const updateSize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const { bw, bh } = computeBookDimensions(w);
      const st = engineRef.current;
      const firstInit = st.elapsed < 0.02;
      st.w = w;
      st.h = h;
      st.bw = bw;
      st.bh = bh;
      st.lut = buildOrbitLUT(w, h);
      if (firstInit) {
        st.books.forEach((b) => {
          b.x = w * 0.5;
          b.y = h * 0.53;
        });
      }
    };

    updateSize();
    window.addEventListener("resize", updateSize);

    const onWheel = (e: WheelEvent) => {
      const st = engineRef.current;
      if (st.focusedIndex !== -1) return;
      if (st.mode !== "orbit") return;
      e.preventDefault();
      if (!st.reduced) {
        st.phaseV += e.deltaY * 0.00009;
      }
    };

    const onStagePointerDown = (e: PointerEvent) => {
      const st = engineRef.current;
      if (e.button !== 0 && e.pointerType === "mouse") return;

      // Check if clicked backdrop in focus view
      if (st.focusedIndex !== -1) {
        const target = e.target as HTMLElement;
        if (target === stageEl) {
          closeFocus();
        }
        return;
      }

      if (st.grabIdx === -1 && st.mode === "orbit") {
        st.stageDrag = true;
        st.stageLastX = e.clientX;
        stageEl.classList.add("is-dragging-stage");
      }
    };

    const onWindowPointerMove = (e: PointerEvent) => {
      const st = engineRef.current;
      st.mouseX = e.clientX;
      st.mouseY = e.clientY;
      st.mouseActive = e.pointerType === "mouse";

      if (tooltipRef.current) {
        tooltipRef.current.style.transform = `translate3d(${(e.clientX + 16).toFixed(1)}px, ${(e.clientY + 18).toFixed(1)}px, 0)`;
      }

      if (st.grabIdx !== -1) {
        const now = performance.now();
        const dtMs = Math.max(4, now - st.grabLastT);
        const dx = e.clientX - st.grabLastX;
        const dy = e.clientY - st.grabLastY;
        st.grabMoved += Math.hypot(dx, dy);

        // Velocity in px/ms -> smoothed for juicy throw
        const instVx = dx / dtMs;
        const instVy = dy / dtMs;
        st.grabVx = st.grabVx * 0.45 + instVx * 0.55;
        st.grabVy = st.grabVy * 0.45 + instVy * 0.55;
        st.grabLastX = e.clientX;
        st.grabLastY = e.clientY;
        st.grabLastT = now;
        return;
      }

      if (st.stageDrag && st.mode === "orbit") {
        const dx = e.clientX - st.stageLastX;
        st.stageLastX = e.clientX;
        if (!st.reduced) {
          st.phaseV += dx * 0.00055;
        }
      }
    };

    const onWindowPointerUp = () => {
      const st = engineRef.current;
      if (st.stageDrag) {
        st.stageDrag = false;
        stageEl.classList.remove("is-dragging-stage");
      }

      if (st.grabIdx !== -1) {
        const idx = st.grabIdx;
        const moved = st.grabMoved;
        const vxPxPerFrame = st.grabVx * 16.67;
        const vyPxPerFrame = st.grabVy * 16.67;
        st.grabIdx = -1;

        if (moved < 6) {
          openFocusBook(ORBIT_BOOKS[idx].id);
        } else if (!st.reduced) {
          // Throw book with velocity * 60 and let spring pull it back home
          const b = st.books[idx];
          b.vx += clamp(vxPxPerFrame * 60, -2800, 2800);
          b.vy += clamp(vyPxPerFrame * 60, -2800, 2800);
          b.vz += 110;
          b.vrz += clamp(vxPxPerFrame * 14, -420, 420);
          const msg = THROW_TOASTS[throwCountRef.current % THROW_TOASTS.length];
          throwCountRef.current += 1;
          showToast(msg);
        }
      }
    };

    const onPointerLeave = () => {
      engineRef.current.mouseActive = false;
      engineRef.current.hoveredIdx = -1;
      setTooltipBook(null);
    };

    stageEl.addEventListener("wheel", onWheel, { passive: false });
    stageEl.addEventListener("pointerdown", onStagePointerDown);
    window.addEventListener("pointermove", onWindowPointerMove, { passive: true });
    window.addEventListener("pointerup", onWindowPointerUp);
    window.addEventListener("pointercancel", onWindowPointerUp);
    document.addEventListener("mouseleave", onPointerLeave);

    // Single requestAnimationFrame spring-physics loop (4 substeps/frame, dt <= 0.033)
    let rafId = 0;
    let lastTs = performance.now();

    const stepSpring = (
      val: number,
      vel: number,
      target: number,
      k: number,
      d: number,
      dt: number
    ): [number, number] => {
      const a = (target - val) * k - vel * d;
      const nextVel = vel + a * dt;
      return [val + nextVel * dt, nextVel];
    };

    const tick = (ts: number) => {
      rafId = window.requestAnimationFrame(tick);
      const dt = Math.min(0.033, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;

      const st = engineRef.current;
      st.elapsed += dt;
      const { w, h, bw, bh, reduced } = st;
      const isMobile = w < 760;

      // Advance ring orbit drift & inertia
      if (st.mode === "orbit" && st.focusedIndex === -1 && !reduced) {
        st.phase += 0.035 * dt + st.phaseV;
        st.phaseV *= Math.pow(0.93, dt * 60);
        if (Math.abs(st.phaseV) < 1e-6) st.phaseV = 0;
      }

      const activeList = st.activeList;
      const activeCount = activeList.length;
      const mouseNormX = st.mouseActive ? st.mouseX / w - 0.5 : 0;
      const mouseNormY = st.mouseActive ? st.mouseY / h - 0.5 : 0;

      // Precompute grid layout parameters
      const cols = isMobile ? 3 : 6;
      const rows = Math.max(1, Math.ceil(Math.max(1, activeCount) / cols));
      const gridPadX = isMobile ? 22 : 64;
      const gridAvailW = Math.max(220, w - gridPadX * 2);
      const gridAvailH = isMobile ? h * 0.56 : h * 0.54;
      const gridScale = clamp(
        Math.min(
          gridAvailW / (cols * bw * 1.16),
          gridAvailH / (rows * bh * 1.16),
          isMobile ? 0.86 : 0.9
        ),
        0.48,
        0.95
      );
      const cellW = Math.min(bw * gridScale * 1.18, gridAvailW / cols);
      const cellH = Math.min(bh * gridScale * 1.14, gridAvailH / Math.max(2, rows));
      const gridTopY = isMobile ? h * 0.36 : h * 0.48;

      const depths: Array<{ idx: number; depthScore: number }> = [];

      for (let i = 0; i < ORBIT_BOOKS.length; i++) {
        const meta = ORBIT_BOOKS[i];
        const b = st.books[i];
        const isActive = st.activeMask[i];
        const rank = isActive ? activeList.indexOf(i) : -1;

        // Intro burst stagger: 0.25s + i * 0.07s
        if (!b.released && (reduced || st.elapsed >= 0.25 + i * 0.07)) {
          b.released = true;
        }

        let tx = w * 0.5;
        let ty = h * 0.53;
        let tz = 0;
        let trx = 0;
        let try_ = 0;
        let trz = b.tiltOffset;
        let tsVal = 1;
        let to = 1;
        let topen = 0;
        let sheenX = -140;

        if (!b.released) {
          // Tucked at center before staggered intro release
          tx = w * 0.5;
          ty = h * 0.53;
          tz = -40;
          tsVal = 0.15;
          to = 0;
        } else if (st.focusedIndex !== -1) {
          // FOCUS VIEW
          if (i === st.focusedIndex) {
            if (isMobile) {
              tx = w * 0.5;
              ty = clamp(h * 0.245, 130, 240);
              tsVal = clamp((h * 0.27) / bh, 0.82, 1.24);
            } else {
              tx = w * 0.34;
              ty = h * 0.525;
              tsVal = clamp((h * 0.62) / bh, 1.25, 1.85);
            }
            tz = 140;
            trx = reduced ? 3 : 3 - mouseNormY * 7;
            try_ = reduced ? 8 : 8 + mouseNormX * 10;
            trz = 0;
            to = 1;
            topen = st.coverOpen ? 0.92 : 0;
            sheenX = st.coverOpen ? -180 : -20 - mouseNormX * 70;
          } else {
            // Scatter other books radially outward and fade
            const ang = Math.atan2(b.y - h * 0.5, b.x - w * 0.5);
            const scatterDist = Math.hypot(w, h) * 0.78;
            tx = w * 0.5 + Math.cos(ang) * scatterDist;
            ty = h * 0.5 + Math.sin(ang) * scatterDist;
            tz = -120;
            tsVal = 0.75;
            to = 0;
            topen = 0;
          }
        } else if (st.grabIdx === i) {
          // DRAGGED BOOK (tracks pointer directly, velocity-tilted)
          tx = st.mouseX - st.grabOffX;
          ty = st.mouseY - st.grabOffY;
          tz = 110;
          tsVal = 1.1;
          trx = clamp(-st.grabVy * 22, -26, 26);
          try_ = clamp(st.grabVx * 24, -28, 28);
          trz = clamp(st.grabVx * 14, -28, 28);
          to = 1;
          topen = 0.03;
          sheenX = clamp(-st.grabVx * 80 - 20, -140, 140);
        } else if (!isActive) {
          // Filtered out: drop smoothly below viewport and fade
          tx = b.x;
          ty = h + 1.25 * bh;
          tz = -80;
          tsVal = 0.72;
          to = 0;
          topen = 0;
        } else if (st.mode === "grid") {
          // GRID MODE (6-col desktop, 3-col mobile)
          const row = Math.floor(rank / cols);
          const col = rank % cols;
          const itemsInRow = Math.min(cols, activeCount - row * cols);
          const rowWidth = (itemsInRow - 1) * cellW;
          tx = w * 0.5 - rowWidth * 0.5 + col * cellW;
          ty = gridTopY + row * cellH;
          tz = 0;
          tsVal = gridScale;
          trz = b.tiltOffset * 0.14;
          to = 1;

          if (st.hoveredIdx === i) {
            tz = 65;
            tsVal = gridScale * 1.08;
            trz = 0;
            topen = 0.06;
            const relX = clamp((st.mouseX - b.x) / (bw * 0.5), -1, 1);
            const relY = clamp((st.mouseY - b.y) / (bh * 0.5), -1, 1);
            trx = reduced ? 0 : -relY * 14;
            try_ = reduced ? 0 : relX * 18;
            sheenX = -relX * 70 - 15;
          }
        } else {
          // ORBIT MODE (arc-length parameterized superellipse)
          const frac = rank / Math.max(1, activeCount) + st.phase / (Math.PI * 2);
          const pt = sampleOrbitLUT(st.lut, frac);
          const depth = 0.52 + 0.48 * meta.seed;

          tx = pt.x;
          ty = pt.y;
          tsVal = 0.92 + 0.12 * meta.seed;
          tz = (meta.seed - 0.5) * 32;

          // Top-center clearance: keep Aralin logo & search unobstructed
          const distCenterX = Math.abs(tx - w * 0.5);
          if (ty < h * 0.42 && distCenterX < w * 0.24) {
            const bell = Math.cos((distCenterX / (w * 0.24)) * Math.PI * 0.5);
            ty -= bell * (isMobile ? 28 : 44);
            tsVal *= 1 - 0.25 * bell;
          }

          if (!reduced) {
            // Depth parallax
            tx += -38 * depth * mouseNormX;
            ty += -26 * depth * mouseNormY;
            // Gentle bob & rz sway
            ty += Math.sin(st.elapsed * 0.7 + i * 1.7) * 5;
            trz = b.tiltOffset + Math.sin(st.elapsed * 0.55 + i * 1.3) * 2.4;

            // Cursor repel for neighboring books within 1.25*BW up to 0.35*BW
            if (st.mouseActive && st.hoveredIdx !== i) {
              const dx = tx - st.mouseX;
              const dy = ty - st.mouseY;
              const dist = Math.hypot(dx, dy);
              const repelR = 1.25 * bw;
              if (dist > 1 && dist < repelR) {
                const factor = Math.pow(1 - dist / repelR, 1.55) * 0.35 * bw;
                tx += (dx / dist) * factor;
                ty += (dy / dist) * factor;
              }
            }
          }

          // Hover lift, straighten rz by 55%, crack cover open 0.06, specular tilt
          if (st.hoveredIdx === i) {
            tz = 70;
            tsVal *= 1.07;
            trz = b.tiltOffset * 0.45;
            topen = 0.06;
            const relX = clamp((st.mouseX - b.x) / (bw * 0.5), -1, 1);
            const relY = clamp((st.mouseY - b.y) / (bh * 0.5), -1, 1);
            trx = reduced ? 0 : -relY * 16;
            try_ = reduced ? 0 : relX * 22;
            sheenX = -relX * 85 - 10;
          }
        }

        // Integrate springs (4 substeps per frame; immediate settle in reduced motion)
        if (reduced) {
          b.x = tx;
          b.y = ty;
          b.z = tz;
          b.rx = trx;
          b.ry = try_;
          b.rz = trz;
          b.s = tsVal;
          b.o = to;
          b.open = topen;
          b.vx = b.vy = b.vz = b.vrx = b.vry = b.vrz = b.vs = b.vo = b.vopen = 0;
        } else {
          const subDt = dt * 0.25;
          for (let sub = 0; sub < 4; sub++) {
            [b.x, b.vx] = stepSpring(b.x, b.vx, tx, 120, 17, subDt);
            [b.y, b.vy] = stepSpring(b.y, b.vy, ty, 120, 17, subDt);
            [b.z, b.vz] = stepSpring(b.z, b.vz, tz, 140, 20, subDt);
            [b.rx, b.vrx] = stepSpring(b.rx, b.vrx, trx, 160, 18, subDt);
            [b.ry, b.vry] = stepSpring(b.ry, b.vry, try_, 160, 18, subDt);
            [b.rz, b.vrz] = stepSpring(b.rz, b.vrz, trz, 120, 15, subDt);
            [b.s, b.vs] = stepSpring(b.s, b.vs, tsVal, 170, 21, subDt);
            [b.o, b.vo] = stepSpring(b.o, b.vo, to, 90, 19, subDt);
            [b.open, b.vopen] = stepSpring(b.open, b.vopen, topen, 110, 20, subDt);
          }
        }

        // Apply DOM transforms directly with zero React state re-renders
        const bookEl = bookRefs.current[i];
        if (bookEl) {
          bookEl.style.transform = `translate3d(${b.x.toFixed(2)}px, ${b.y.toFixed(2)}px, ${b.z.toFixed(2)}px) rotateX(${b.rx.toFixed(2)}deg) rotateY(${b.ry.toFixed(2)}deg) rotateZ(${b.rz.toFixed(2)}deg) scale(${Math.max(0.01, b.s).toFixed(4)})`;
          bookEl.style.opacity = clamp(b.o, 0, 1).toFixed(3);
          bookEl.style.pointerEvents =
            b.o > 0.25 && (st.focusedIndex === -1 || st.focusedIndex === i)
              ? "auto"
              : "none";
        }

        const frontEl = frontRefs.current[i];
        if (frontEl) {
          frontEl.style.setProperty("--open", clamp(b.open, 0, 1).toFixed(4));
        }

        const sheenEl = sheenRefs.current[i];
        if (sheenEl) {
          sheenEl.style.setProperty("--gx", `${sheenX.toFixed(1)}%`);
        }

        // Separate blurred floor shadow sibling that offsets & softens with Z lift
        const shadowEl = shadowRefs.current[i];
        if (shadowEl) {
          const lift = Math.max(0, b.z) / 140;
          const sx = b.x + 10 + lift * 26;
          const sy = b.y + 16 + lift * 38;
          const ss = Math.max(0.01, b.s) * (0.94 + lift * 0.14);
          const so = clamp(b.o * (0.68 - lift * 0.34), 0, 0.72);
          shadowEl.style.transform = `translate3d(${sx.toFixed(2)}px, ${sy.toFixed(2)}px, -80px) rotateZ(${b.rz.toFixed(2)}deg) scale(${ss.toFixed(4)})`;
          shadowEl.style.opacity = so.toFixed(3);
        }

        const priority =
          st.focusedIndex === i
            ? 1000
            : st.grabIdx === i
              ? 800
              : st.hoveredIdx === i
                ? 400
                : 0;
        depths.push({ idx: i, depthScore: b.z + priority });
      }

      // Sort z-index by depth every frame
      depths.sort((a, b) => a.depthScore - b.depthScore);
      for (let rankIdx = 0; rankIdx < depths.length; rankIdx++) {
        const idx = depths[rankIdx].idx;
        const zOrder = 2 + rankIdx * 2;
        const sh = shadowRefs.current[idx];
        const bk = bookRefs.current[idx];
        if (sh) sh.style.zIndex = String(zOrder - 1);
        if (bk) bk.style.zIndex = String(zOrder);
      }
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", updateSize);
      stageEl.removeEventListener("wheel", onWheel);
      stageEl.removeEventListener("pointerdown", onStagePointerDown);
      window.removeEventListener("pointermove", onWindowPointerMove);
      window.removeEventListener("pointerup", onWindowPointerUp);
      window.removeEventListener("pointercancel", onWindowPointerUp);
      document.removeEventListener("mouseleave", onPointerLeave);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (openCoverTimerRef.current !== null) window.clearTimeout(openCoverTimerRef.current);
    };
  }, [closeFocus, openFocusBook, showToast]);

  const handleBookPointerDown = (idx: number, e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.stopPropagation();

    const st = engineRef.current;
    if (st.focusedIndex !== -1) {
      if (st.focusedIndex === idx) {
        setCoverOpen((prev) => !prev);
      }
      return;
    }

    const b = st.books[idx];
    st.grabIdx = idx;
    st.grabStartX = e.clientX;
    st.grabStartY = e.clientY;
    st.grabOffX = e.clientX - b.x;
    st.grabOffY = e.clientY - b.y;
    st.grabLastX = e.clientX;
    st.grabLastY = e.clientY;
    st.grabLastT = performance.now();
    st.grabVx = 0;
    st.grabVy = 0;
    st.grabMoved = 0;
    setTooltipBook(null);
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!searchOpen) setSearchOpen(true);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSearchHighlightIdx((prev) =>
        searchResults.length > 0 ? (prev + 1) % searchResults.length : 0
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSearchHighlightIdx((prev) =>
        searchResults.length > 0
          ? (prev - 1 + searchResults.length) % searchResults.length
          : 0
      );
    } else if (e.key === "Enter" && searchResults[searchHighlightIdx]) {
      e.preventDefault();
      openFocusBook(searchResults[searchHighlightIdx].id);
    }
  };

  const savedBooks = useMemo(
    () =>
      shelfIds
        .map((id) => ORBIT_BOOKS.find((b) => b.id === id))
        .filter((b): b is OrbitBook => Boolean(b)),
    [shelfIds]
  );

  const miniPal = MINI_PALETTES[miniPaletteIdx];
  const isFocus = focusedBook !== null;

  return (
    <div className="folio-root">
      {/* ================================================================= */}
      {/*  3D PERSPECTIVE BOOK STAGE                                        */}
      {/* ================================================================= */}
      <div
        id="stage"
        ref={stageRef}
        className={`folio-stage ${isFocus ? "is-focus" : ""}`}
      >
        {ORBIT_BOOKS.map((book, idx) => (
          <React.Fragment key={book.id}>
            {/* Separate floor shadow sibling */}
            <div
              ref={(el) => {
                shadowRefs.current[idx] = el;
              }}
              aria-hidden="true"
              className="folio-shadow"
            />

            {/* Pure CSS-3D Hardcover Book */}
            <div
              ref={(el) => {
                bookRefs.current[idx] = el;
              }}
              role="button"
              tabIndex={activeBookIds.includes(book.id) && (!isFocus || focusedId === book.id) ? 0 : -1}
              aria-label={`${book.title} by ${book.author} (${book.category}). Press Enter to inspect.`}
              onPointerDown={(e) => handleBookPointerDown(idx, e)}
              onPointerEnter={(e) => {
                if (e.pointerType !== "mouse" || engineRef.current.focusedIndex !== -1) return;
                engineRef.current.hoveredIdx = idx;
                if (engineRef.current.grabIdx === -1) {
                  setTooltipBook(book);
                }
              }}
              onPointerLeave={() => {
                if (engineRef.current.hoveredIdx === idx) {
                  engineRef.current.hoveredIdx = -1;
                  setTooltipBook(null);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  if (focusedId === book.id) {
                    setCoverOpen((prev) => !prev);
                  } else {
                    openFocusBook(book.id);
                  }
                }
              }}
              className="folio-book"
            >
              <div className="folio-b3d">
                {/* Back board */}
                <div
                  className="folio-back"
                  style={{ backgroundColor: book.spine }}
                />

                {/* Spine */}
                <div
                  className="folio-spine"
                  style={{ backgroundColor: book.spine, color: book.ink }}
                >
                  <span className="folio-spine-label">{book.title}</span>
                </div>

                {/* Striped Cream Page Block Edges */}
                <div className="folio-fore" />
                <div className="folio-top" />
                <div className="folio-bottom" />

                {/* First Page Revealed When Front Cover Opens */}
                <div className="folio-page1">
                  <div>
                    <div className="folio-page1-cat">{book.category}</div>
                    <div className="folio-page1-title">{book.title}</div>
                    <div className="folio-page1-rule" />
                    <p className="folio-page1-note">{book.note}</p>
                  </div>
                  <div className="folio-page1-foot">
                    <span>{book.author}</span>
                    <span>{book.year}</span>
                  </div>
                </div>

                {/* Front Cover Board + Hinge + Specular Sheen + Reverse Endpaper */}
                <div
                  ref={(el) => {
                    frontRefs.current[idx] = el;
                  }}
                  className="folio-front"
                >
                  <div className="folio-cover-face">
                    <BookCoverArt book={book} />
                    <div className="folio-hinge" />
                    <div
                      ref={(el) => {
                        sheenRefs.current[idx] = el;
                      }}
                      className="folio-sheen"
                    />
                  </div>
                  <div
                    className="folio-inside"
                    style={{
                      backgroundColor: book.endpaper,
                      color: book.ink,
                    }}
                  >
                    <div className="folio-exlibris">
                      <div
                        style={{
                          fontSize: "calc(var(--w) * 0.04)",
                          letterSpacing: "0.14em",
                          textTransform: "uppercase",
                          opacity: 0.72,
                        }}
                      >
                        Ex Libris · Aralin
                      </div>
                      <div
                        style={{
                          marginTop: "calc(var(--w) * 0.025)",
                          fontSize: "calc(var(--w) * 0.056)",
                          fontWeight: 600,
                        }}
                      >
                        {book.title}
                      </div>
                    </div>
                    <div
                      style={{
                        fontSize: "calc(var(--w) * 0.042)",
                        opacity: 0.68,
                      }}
                    >
                      {book.edition} · {book.pages} pp.
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </React.Fragment>
        ))}
      </div>

      {/* ================================================================= */}
      {/*  TOP BAR                                                          */}
      {/* ================================================================= */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-40 px-4 pt-3.5 sm:px-7 sm:pt-5">
        <div className="relative flex items-start justify-between gap-3">
          {/* Top-left Study Counter (hidden in focus so Close button occupies top-left) */}
          <div
            className={`hidden lg:flex items-center gap-2 pt-2 text-[12px] font-medium text-[#86827a] transition-opacity duration-300 ${
              isFocus ? "opacity-0" : "opacity-100"
            }`}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#b84a27]" />
            <span>12 study decks · EN &amp; FIL · Local &amp; Cloud</span>
          </div>

          {/* Mobile left wordmark (stays crisp on phones; desktop uses centered wordmark below) */}
          <div
            className={`flex lg:hidden items-center transition-opacity duration-300 ${
              isFocus ? "pointer-events-none opacity-0" : "pointer-events-auto opacity-100"
            }`}
          >
            <button
              type="button"
              onClick={() => {
                setSelectedCategory(null);
                setSearchQuery("");
                toggleViewMode("orbit");
              }}
              className="inline-flex cursor-pointer items-center gap-2 rounded-full py-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141414]"
              aria-label="Reset Aralin Study Room"
            >
              <AralinLogo showWordmark={false} size="sm" />
              <span className="flex flex-col items-start leading-none">
                <span className="folio-display text-[16px] font-semibold tracking-[-0.03em] text-[#141414]">
                  Aralin
                </span>
                <span className="mt-0.5 text-[8.5px] font-semibold tracking-[0.2em] uppercase text-[#86827a]">
                  STUDY ROOM
                </span>
              </span>
            </button>
          </div>

          {/* Desktop Center Stacked Wordmark + 340px Frosted Pill Search */}
          <div
            className={`hidden lg:flex lg:absolute lg:left-1/2 lg:-translate-x-1/2 flex-col items-center gap-2.5 transition-opacity duration-300 ${
              isFocus ? "pointer-events-none opacity-0" : "pointer-events-auto opacity-100"
            }`}
          >
            <button
              type="button"
              onClick={() => {
                setSelectedCategory(null);
                setSearchQuery("");
                toggleViewMode("orbit");
              }}
              className="inline-flex cursor-pointer items-center gap-2 rounded-full px-2 py-0.5 transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141414]"
              aria-label="Reset Aralin Study Room"
            >
              <AralinLogo showWordmark={false} size="sm" />
              <span className="flex flex-col items-start leading-none">
                <span className="folio-display text-[17px] font-semibold tracking-[-0.03em] text-[#141414]">
                  Aralin
                </span>
                <span className="mt-0.5 text-[9px] font-semibold tracking-[0.2em] uppercase text-[#86827a]">
                  STUDY ROOM
                </span>
              </span>
            </button>
          </div>

          {/* Top-right Library Link + My Shelf Pill (stays visible in Focus so arc-fly lands into it!) */}
          <div className="pointer-events-auto relative z-50 flex items-center gap-2 pt-0.5">
            <Link
              href="/dashboard"
              className="inline-flex h-9 items-center rounded-full border border-[#141414]/12 bg-white/78 px-3 sm:px-3.5 text-[12.5px] sm:text-[13px] font-medium text-[#141414] backdrop-blur-sm transition-colors hover:bg-[#141414] hover:text-[#f4f1ea] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141414]"
            >
              Library
            </Link>

            <button
              ref={shelfBtnRef}
              type="button"
              onClick={() => setShelfMenuOpen((prev) => !prev)}
              aria-expanded={shelfMenuOpen}
              aria-label={`My Shelf (${shelfIds.length} saved books)`}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 sm:gap-2 rounded-full border border-[#141414]/14 bg-[#141414] px-3 sm:px-3.5 text-[12.5px] sm:text-[13px] font-medium text-[#f4f1ea] transition-transform hover:scale-[1.02] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141414]"
            >
              <Bookmark className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">My Shelf</span>
              <span
                key={shelfBumpKey}
                className="folio-shelf-bump inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#f4f1ea] px-1.5 font-mono text-[11px] font-bold text-[#141414]"
              >
                {shelfIds.length}
              </span>
            </button>

            {/* My Shelf Dropdown */}
            {shelfMenuOpen && (
              <div
                ref={shelfMenuRef}
                className="absolute right-0 top-[calc(100%+10px)] z-50 w-[270px] rounded-2xl border border-[#141414]/12 bg-[#faf8f3]/98 p-2.5 shadow-[0_22px_48px_-14px_rgba(20,20,20,0.26)] backdrop-blur-md"
              >
                <div className="flex items-center justify-between px-2 pb-2 border-b border-[#141414]/10">
                  <span className="text-xs font-semibold text-[#141414]">
                    My Shelf ({savedBooks.length})
                  </span>
                  <Link
                    href="/dashboard"
                    className="text-[11px] font-semibold text-[#b84a27] hover:underline"
                  >
                    Open Library →
                  </Link>
                </div>
                {savedBooks.length === 0 ? (
                  <p className="px-2 py-5 text-center text-xs text-[#86827a]">
                    Click any floating book to inspect it and add it to your shelf.
                  </p>
                ) : (
                  <div className="mt-1.5 max-h-60 space-y-1 overflow-y-auto">
                    {savedBooks.map((book) => (
                      <div
                        key={book.id}
                        className="flex items-center justify-between gap-2 rounded-xl px-2 py-1.5 hover:bg-[#141414]/5"
                      >
                        <button
                          type="button"
                          onClick={() => openFocusBook(book.id)}
                          className="flex flex-1 cursor-pointer items-center gap-2.5 text-left min-w-0"
                        >
                          <span
                            className="h-7 w-5 shrink-0 rounded-[2px] border border-black/15"
                            style={{ backgroundColor: book.cover }}
                          />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-[#141414]">
                              {book.title}
                            </p>
                            <p className="truncate text-[10px] text-[#86827a]">
                              {book.author}
                            </p>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            persistShelf(shelfIds.filter((id) => id !== book.id))
                          }
                          aria-label={`Remove ${book.title} from shelf`}
                          className="cursor-pointer rounded-lg p-1 text-[#86827a] hover:bg-[#141414]/8 hover:text-[#141414]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Centered Frosted Pill Search (340px desktop, clean row below wordmark on mobile & desktop) */}
        <div
          className={`mt-2.5 flex justify-center transition-opacity duration-300 ${
            isFocus ? "pointer-events-none opacity-0" : "pointer-events-auto opacity-100"
          }`}
        >
          <div ref={searchWrapRef} className="relative w-[min(92vw,340px)]">
            <div className="flex items-center gap-2 rounded-full border border-[#141414]/12 bg-[#f4f1ea]/84 px-3.5 py-2 shadow-[0_8px_24px_-14px_rgba(20,20,20,0.22)] backdrop-blur-md transition-colors focus-within:border-[#141414]/35 focus-within:bg-white/92">
              <Search className="h-3.5 w-3.5 shrink-0 text-[#86827a]" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                  setSearchHighlightIdx(0);
                }}
                onKeyDown={handleSearchKeyDown}
                placeholder="Search decks, topics, subjects..."
                aria-label="Search study decks"
                className="w-full bg-transparent text-[13px] text-[#141414] placeholder:text-[#86827a] focus:outline-none"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Clear search"
                  className="cursor-pointer rounded-full p-0.5 text-[#86827a] hover:text-[#141414]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : (
                <kbd className="hidden sm:inline-flex h-5 items-center rounded border border-[#141414]/14 bg-white/60 px-1.5 font-mono text-[10px] font-medium text-[#86827a]">
                  /
                </kbd>
              )}
            </div>

            {/* Live Search Results Popover */}
            {searchOpen && (searchQuery.trim().length > 0 || searchResults.length > 0) && (
              <div
                role="listbox"
                aria-label="Matching study decks"
                className="absolute left-0 right-0 top-[calc(100%+8px)] z-50 max-h-[280px] overflow-y-auto rounded-2xl border border-[#141414]/12 bg-[#faf8f3]/96 p-1.5 shadow-[0_18px_40px_-14px_rgba(20,20,20,0.24)] backdrop-blur-md"
              >
                {searchResults.length === 0 ? (
                  <p className="px-3 py-4 text-center text-xs text-[#86827a]">
                    No decks match &ldquo;{searchQuery}&rdquo;
                  </p>
                ) : (
                  searchResults.map((book, rIdx) => {
                    const highlighted = rIdx === searchHighlightIdx;
                    return (
                      <button
                        key={book.id}
                        type="button"
                        role="option"
                        aria-selected={highlighted}
                        onMouseEnter={() => setSearchHighlightIdx(rIdx)}
                        onClick={() => openFocusBook(book.id)}
                        className={`flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors ${
                          highlighted ? "bg-[#141414]/8" : "hover:bg-[#141414]/5"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="h-6 w-4.5 shrink-0 rounded-[2px] border border-black/15"
                            style={{ backgroundColor: book.cover }}
                          />
                          <div className="min-w-0">
                            <div className="truncate text-[13px] font-semibold text-[#141414]">
                              {highlightMatch(book.title, searchQuery)}
                            </div>
                            <div className="truncate text-[11px] text-[#86827a]">
                              {highlightMatch(book.author, searchQuery)}
                            </div>
                          </div>
                        </div>
                        <span className="shrink-0 rounded-full border border-[#141414]/10 px-2 py-0.5 text-[10px] font-medium text-[#86827a]">
                          {highlightMatch(book.category, searchQuery)}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* ================================================================= */}
      {/*  CENTER HERO COPY + INLINE MINI-BOOK + CTAS + CATEGORY CHIPS      */}
      {/* ================================================================= */}
      <div
        aria-hidden={isFocus}
        inert={isFocus}
        className={`folio-hero-copy ${
          mode === "grid" ? "is-grid" : ""
        } ${isFocus ? "is-focus" : ""}`}
      >
        <h1 className="folio-display max-w-[16ch] text-[clamp(36px,5.6vw,84px)] font-medium leading-[0.98] tracking-[-0.04em] text-[#141414]">
          <span className="folio-line-mask">
            <span className="folio-line-inner">One Space for</span>
          </span>
          <span className="folio-line-mask">
            <span className="folio-line-inner delay-2">
              <span>Every</span>
              <button
                type="button"
                onClick={handleShuffleRing}
                title="Shuffle study shelf"
                aria-label="Shuffle book tilts and orbit"
                className="folio-mini-wrap"
              >
                <span className="folio-mini-card">
                  <span
                    className="folio-mini-side"
                    style={{ backgroundColor: miniPal.front, color: miniPal.ink }}
                  >
                    <span className="block h-[2px] w-full bg-current opacity-65" />
                    <span className="block h-[4px] w-3/4 rounded-full bg-current opacity-85" />
                  </span>
                  <span
                    className="folio-mini-side is-back"
                    style={{
                      backgroundColor: miniPal.back,
                      color: miniPal.backInk,
                    }}
                  >
                    <span className="block h-[3px] w-2/3 bg-current opacity-70" />
                    <span className="block h-[3px] w-full bg-current opacity-85" />
                  </span>
                </span>
              </button>
              <span>Curious Mind.</span>
            </span>
          </span>
        </h1>

        <p className="mt-4 max-w-[44ch] text-[clamp(13px,1.1vw,16px)] leading-relaxed text-[#5c5850]">
          Summaries, active-recall flashcards, and quizzes from your notes.
        </p>

        {/* Primary & Outlined CTAs */}
        <div className="pointer-events-auto mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => toggleViewMode(mode === "grid" ? "orbit" : "grid")}
            className="folio-cta-primary inline-flex h-11 cursor-pointer items-center gap-2 rounded-full bg-[#141414] px-5 text-[14px] font-medium text-[#f4f1ea] shadow-[0_12px_28px_-12px_rgba(20,20,20,0.45)] transition-colors hover:bg-[#2a2927] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141414]"
          >
            <span>{mode === "grid" ? "Back to Orbit" : "View Collections"}</span>
            <ArrowRight className="folio-cta-arrow h-4 w-4" />
          </button>

          <Link
            href="/new"
            className="inline-flex h-11 items-center gap-2 rounded-full border border-[#141414]/22 bg-[#f4f1ea]/80 px-5 text-[14px] font-medium text-[#141414] backdrop-blur-sm transition-colors hover:border-[#141414] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141414]"
          >
            <span>Create a lesson</span>
          </Link>
        </div>

        {/* Toggleable Category Chips (Sciences 3, History 3, Humanities 3, Methods 3) */}
        <div
          role="group"
          aria-label="Filter by subject category"
          className="pointer-events-auto mt-5 flex flex-wrap items-center justify-center gap-1.5"
        >
          {ORBIT_CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  setSelectedCategory((prev) => (prev === cat ? null : cat))
                }
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141414] ${
                  active
                    ? "border-[#141414] bg-[#141414] text-[#f4f1ea]"
                    : "border-[#141414]/14 bg-white/65 text-[#141414] hover:border-[#141414]/40 hover:bg-white"
                }`}
              >
                <span>{cat}</span>
                <span
                  className={`font-mono text-[10px] ${
                    active ? "text-[#f4f1ea]/70" : "text-[#86827a]"
                  }`}
                >
                  3
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ================================================================= */}
      {/*  FOCUS VIEW OVERLAY & STAGGERED SIDE PANEL                        */}
      {/* ================================================================= */}
      {focusedBook && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${focusedBook.title} details`}
          className="pointer-events-none fixed inset-0 z-40"
        >
          {/* Close button top-left */}
          <button
            type="button"
            onClick={closeFocus}
            aria-label="Close book view"
            className="pointer-events-auto fixed left-4 top-4 sm:left-7 sm:top-6 inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border border-[#141414]/14 bg-[#f4f1ea]/90 px-4 text-[13px] font-medium text-[#141414] backdrop-blur-md transition-colors hover:bg-[#141414] hover:text-[#f4f1ea] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141414]"
          >
            <X className="h-4 w-4" />
            <span>Close</span>
          </button>

          {/* Side Detail Panel (right half on desktop, bottom sheet card on <760px) */}
          <aside
            key={focusedBook.id}
            className="pointer-events-auto fixed inset-x-4 bottom-16 max-h-[52dvh] overflow-y-auto rounded-3xl border border-[#141414]/12 bg-[#faf8f3]/94 p-5 shadow-[0_24px_60px_-20px_rgba(20,20,20,0.28)] backdrop-blur-md md:inset-x-auto md:right-[7vw] md:top-1/2 md:bottom-auto md:max-h-[82dvh] md:w-[min(420px,38vw)] md:-translate-y-1/2 md:rounded-none md:border-0 md:bg-transparent md:p-0 md:shadow-none md:backdrop-blur-none"
          >
            <div className="folio-focus-stagger d1 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#86827a]">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: focusedBook.spine }}
              />
              <span>{focusedBook.category}</span>
              <span>·</span>
              <span>{focusedBook.year}</span>
            </div>

            <h2 className="folio-focus-stagger d2 folio-display mt-2.5 text-[clamp(30px,3.6vw,52px)] font-semibold leading-[0.98] tracking-[-0.035em] text-[#141414]">
              {focusedBook.title}
            </h2>
            <p className="folio-focus-stagger d2 mt-1.5 text-[15px] font-medium text-[#6a665f]">
              {focusedBook.author}
            </p>

            {/* Meta Row: Pages, Edition, Clarity */}
            <div className="folio-focus-stagger d3 mt-5 grid grid-cols-3 divide-x divide-[#141414]/12 border-y border-[#141414]/12 py-3">
              <div className="pr-3">
                <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#86827a]">
                  Pages
                </div>
                <div className="mt-0.5 font-mono text-[14px] font-semibold text-[#141414]">
                  {focusedBook.pages}
                </div>
              </div>
              <div className="px-3">
                <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#86827a]">
                  Edition
                </div>
                <div className="mt-0.5 text-[13px] font-semibold text-[#141414]">
                  {focusedBook.edition}
                </div>
              </div>
              <div className="pl-3">
                <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#86827a]">
                  Clarity
                </div>
                <div className="mt-0.5 font-mono text-[14px] font-semibold text-[#141414]">
                  {focusedBook.clarity}
                </div>
              </div>
            </div>

            <p className="folio-focus-stagger d4 mt-4 text-[14px] leading-relaxed text-[#3f3c37]">
              {focusedBook.note}
            </p>

            {/* Action Buttons */}
            <div className="folio-focus-stagger d5 mt-6 flex flex-wrap items-center gap-2.5">
              {focusedBook.liveHref && (
                <Link
                  href={focusedBook.liveHref}
                  className="inline-flex h-10 items-center gap-2 rounded-full bg-[#b84a27] px-4.5 text-[13px] font-medium text-[#faf8f3] transition-colors hover:bg-[#141414] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141414]"
                >
                  <span>Create live lesson</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              )}

              <button
                type="button"
                onClick={() => setCoverOpen((prev) => !prev)}
                className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border border-[#141414]/18 bg-white/80 px-4 text-[13px] font-medium text-[#141414] transition-colors hover:border-[#141414] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141414]"
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>{coverOpen ? "Close cover" : "Peek page"}</span>
              </button>

              <button
                ref={addShelfBtnRef}
                type="button"
                onClick={() => handleToggleShelf(focusedBook)}
                className={`inline-flex h-10 cursor-pointer items-center gap-2 rounded-full px-4 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141414] ${
                  shelfIds.includes(focusedBook.id)
                    ? "bg-[#1f6e52] text-white hover:bg-[#185942]"
                    : "bg-[#141414] text-[#f4f1ea] hover:bg-[#2a2927]"
                }`}
              >
                {shelfIds.includes(focusedBook.id) ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    <span>On your shelf ✓</span>
                  </>
                ) : (
                  <>
                    <Bookmark className="h-3.5 w-3.5" />
                    <span>Add to shelf</span>
                  </>
                )}
              </button>
            </div>
          </aside>

          {/* Prev / Next Arrows Bottom-Center */}
          <div className="pointer-events-auto fixed bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full border border-[#141414]/12 bg-[#f4f1ea]/92 p-1 shadow-[0_10px_28px_-10px_rgba(20,20,20,0.22)] backdrop-blur-md">
            <button
              type="button"
              onClick={() => stepFocusBook(-1)}
              aria-label="Previous study book"
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[#141414] transition-colors hover:bg-[#141414] hover:text-[#f4f1ea]"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <span className="px-2 font-mono text-[11px] font-semibold text-[#86827a]">
              {String(focusedBook.index + 1).padStart(2, "0")} / 12
            </span>
            <button
              type="button"
              onClick={() => stepFocusBook(1)}
              aria-label="Next study book"
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[#141414] transition-colors hover:bg-[#141414] hover:text-[#f4f1ea]"
            >
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/*  BOTTOM CORNERS (HINTS + ORBIT/GRID SWITCH) & TOAST               */}
      {/* ================================================================= */}
      <div
        className={`fixed inset-x-0 bottom-0 z-30 flex items-center justify-center px-5 pb-4 sm:justify-between sm:px-7 sm:pb-5 transition-opacity duration-300 pointer-events-none ${
          isFocus ? "opacity-0" : "opacity-100"
        }`}
      >
        {/* Bottom-left hints (hidden <760px) */}
        <p className="hidden md:block text-[12px] font-medium text-[#86827a]">
          Drag to throw · Scroll to spin · Click to open
        </p>

        {/* Bottom-right Orbit / Grid switch (centered <760px) */}
        <div
          role="group"
          aria-label="Book layout mode"
          className="pointer-events-auto inline-flex items-center rounded-full border border-[#141414]/14 bg-[#f4f1ea]/88 p-1 shadow-[0_10px_26px_-12px_rgba(20,20,20,0.22)] backdrop-blur-md"
        >
          <button
            type="button"
            aria-pressed={mode === "orbit"}
            onClick={() => toggleViewMode("orbit")}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] font-medium transition-colors ${
              mode === "orbit"
                ? "bg-[#141414] text-[#f4f1ea]"
                : "text-[#6f6b63] hover:text-[#141414]"
            }`}
          >
            <Orbit className="h-3.5 w-3.5" />
            <span>Orbit</span>
          </button>
          <button
            type="button"
            aria-pressed={mode === "grid"}
            onClick={() => toggleViewMode("grid")}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] font-medium transition-colors ${
              mode === "grid"
                ? "bg-[#141414] text-[#f4f1ea]"
                : "text-[#6f6b63] hover:text-[#141414]"
            }`}
          >
            <Grid2x2 className="h-3.5 w-3.5" />
            <span>Grid</span>
          </button>
        </div>
      </div>

      {/* Floating Black Cursor Hover Tooltip */}
      <div
        ref={tooltipRef}
        aria-hidden="true"
        className={`folio-tooltip ${tooltipBook && !isFocus ? "is-visible" : ""}`}
      >
        {tooltipBook ? (
          <span>
            <strong className="font-semibold">{tooltipBook.title}</strong>
            <span className="opacity-65"> · {tooltipBook.author}</span>
          </span>
        ) : null}
      </div>

      {/* Bottom Centered Toast Pill */}
      <div
        role="status"
        aria-live="polite"
        className={`pointer-events-none fixed bottom-16 left-1/2 z-50 -translate-x-1/2 rounded-full bg-[#141414] px-4 py-2 text-[12px] font-medium text-[#f4f1ea] shadow-[0_14px_32px_-10px_rgba(0,0,0,0.42)] transition-all duration-300 ${
          toastMsg
            ? "translate-y-0 opacity-100"
            : "translate-y-3 opacity-0"
        }`}
      >
        {toastMsg ?? ""}
      </div>
    </div>
  );
}
