"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Plus } from "lucide-react";
import { AralinLogo } from "@/components/brand/aralin-logo";
import { ORBIT_BOOKS } from "@/data/orbit-books";
import { BookCoverArt } from "./book-cover-art";
import "./book-orbit.css";

const MINI_PALETTES = [
  { front: "#f26b1d", back: "#1f4a3a", ink: "#141414", backInk: "#efe6d4" },
  { front: "#1d4fd6", back: "#f5e72d", ink: "#f4f1ea", backInk: "#141414" },
  { front: "#ec3d8c", back: "#121212", ink: "#ffe066", backInk: "#d7ff3a" },
  { front: "#c9b8ee", back: "#f0491f", ink: "#141414", backInk: "#141414" },
] as const;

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

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function computeBookDimensions(w: number): { bw: number; bh: number } {
  const bw =
    w < 760 ? Math.min(w * 0.3, 140) : clamp(w * 0.128, 130, 230);
  return { bw, bh: bw * 1.327 };
}

/**
 * Samples the rounded-rectangle superellipse (exponent 0.5) at 720 points and
 * builds a cumulative arc-length table so decorative books orbit evenly spaced.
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

export function BookOrbitHero() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const bookRefs = useRef<Array<HTMLDivElement | null>>([]);
  const shadowRefs = useRef<Array<HTMLDivElement | null>>([]);
  const frontRefs = useRef<Array<HTMLDivElement | null>>([]);
  const sheenRefs = useRef<Array<HTMLDivElement | null>>([]);

  const [miniPaletteIdx, setMiniPaletteIdx] = useState(0);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToastMsg(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, 2100);
  }, []);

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
    mouseX: number;
    mouseY: number;
    mouseActive: boolean;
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
    mouseX: 720,
    mouseY: 450,
    mouseActive: false,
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

  // Inline mini-book click shuffles decorative tilts + kicks velocities
  const handleShuffleRing = useCallback(() => {
    const st = engineRef.current;
    st.books.forEach((b, idx) => {
      const rand = (Math.sin((idx + 1) * (performance.now() * 0.013 + 7.3)) + 1) * 0.5;
      b.tiltOffset = Math.round((rand * 2 - 1) * 20);
      if (!st.reduced) {
        b.vx += (Math.random() - 0.5) * 440;
        b.vy += (Math.random() - 0.5) * 340;
        b.vz += 110 + Math.random() * 130;
        b.vrz += (Math.random() - 0.5) * 240;
      }
    });
    if (!st.reduced) {
      st.phaseV += 0.08;
    }
    setMiniPaletteIdx((prev) => (prev + 1) % MINI_PALETTES.length);
    showToast("Shelf shuffled");
  }, [showToast]);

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

  // Decorative spring-physics orbit loop (wheel + ambient drag spin + cursor repel/parallax)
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
      e.preventDefault();
      const st = engineRef.current;
      if (!st.reduced) {
        st.phaseV += e.deltaY * 0.00009;
      }
    };

    const onStagePointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      const st = engineRef.current;
      st.stageDrag = true;
      st.stageLastX = e.clientX;
      stageEl.classList.add("is-dragging-stage");
    };

    const onWindowPointerMove = (e: PointerEvent) => {
      const st = engineRef.current;
      st.mouseX = e.clientX;
      st.mouseY = e.clientY;
      st.mouseActive = e.pointerType === "mouse";

      if (st.stageDrag) {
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
    };

    const onPointerLeave = () => {
      engineRef.current.mouseActive = false;
    };

    stageEl.addEventListener("wheel", onWheel, { passive: false });
    stageEl.addEventListener("pointerdown", onStagePointerDown);
    window.addEventListener("pointermove", onWindowPointerMove, { passive: true });
    window.addEventListener("pointerup", onWindowPointerUp);
    window.addEventListener("pointercancel", onWindowPointerUp);
    document.addEventListener("mouseleave", onPointerLeave);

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

      if (!reduced) {
        st.phase += 0.035 * dt + st.phaseV;
        st.phaseV *= Math.pow(0.93, dt * 60);
        if (Math.abs(st.phaseV) < 1e-6) st.phaseV = 0;
      }

      const mouseNormX = st.mouseActive ? st.mouseX / w - 0.5 : 0;
      const mouseNormY = st.mouseActive ? st.mouseY / h - 0.5 : 0;
      const totalBooks = ORBIT_BOOKS.length;
      const depths: Array<{ idx: number; depthScore: number }> = [];

      for (let i = 0; i < totalBooks; i++) {
        const meta = ORBIT_BOOKS[i];
        const b = st.books[i];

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
          tz = -40;
          tsVal = 0.15;
          to = 0;
        } else {
          const frac = i / totalBooks + st.phase / (Math.PI * 2);
          const pt = sampleOrbitLUT(st.lut, frac);
          const depth = 0.52 + 0.48 * meta.seed;

          tx = pt.x;
          ty = pt.y;
          tsVal = 0.92 + 0.12 * meta.seed;
          tz = (meta.seed - 0.5) * 32;

          // Keep top-center brand lockup unobstructed
          const distCenterX = Math.abs(tx - w * 0.5);
          if (ty < h * 0.4 && distCenterX < w * 0.24) {
            const bell = Math.cos((distCenterX / (w * 0.24)) * Math.PI * 0.5);
            ty -= bell * (isMobile ? 28 : 42);
            tsVal *= 1 - 0.25 * bell;
          }

          if (!reduced) {
            tx += -38 * depth * mouseNormX;
            ty += -26 * depth * mouseNormY;
            ty += Math.sin(st.elapsed * 0.7 + i * 1.7) * 5;
            trz = b.tiltOffset + Math.sin(st.elapsed * 0.55 + i * 1.3) * 2.4;

            // Gentle ambient cursor repel + sheen shimmer when pointer passes near a book
            if (st.mouseActive) {
              const dx = tx - st.mouseX;
              const dy = ty - st.mouseY;
              const dist = Math.hypot(dx, dy);
              const repelR = 1.25 * bw;
              if (dist > 1 && dist < repelR) {
                const factor = Math.pow(1 - dist / repelR, 1.55) * 0.32 * bw;
                tx += (dx / dist) * factor;
                ty += (dy / dist) * factor;
                const proximity = 1 - dist / repelR;
                const relX = clamp((st.mouseX - b.x) / (bw * 0.6), -1, 1);
                const relY = clamp((st.mouseY - b.y) / (bh * 0.6), -1, 1);
                trx = -relY * 14 * proximity;
                try_ = relX * 18 * proximity;
                tz += 36 * proximity;
                topen = 0.045 * proximity;
                sheenX = -relX * 85 - 10;
              }
            }
          }
        }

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

        const bookEl = bookRefs.current[i];
        if (bookEl) {
          bookEl.style.transform = `translate3d(${b.x.toFixed(2)}px, ${b.y.toFixed(2)}px, ${b.z.toFixed(2)}px) rotateX(${b.rx.toFixed(2)}deg) rotateY(${b.ry.toFixed(2)}deg) rotateZ(${b.rz.toFixed(2)}deg) scale(${Math.max(0.01, b.s).toFixed(4)})`;
          bookEl.style.opacity = clamp(b.o, 0, 1).toFixed(3);
        }

        const frontEl = frontRefs.current[i];
        if (frontEl) {
          frontEl.style.setProperty("--open", clamp(b.open, 0, 1).toFixed(4));
        }

        const sheenEl = sheenRefs.current[i];
        if (sheenEl) {
          sheenEl.style.setProperty("--gx", `${sheenX.toFixed(1)}%`);
        }

        const shadowEl = shadowRefs.current[i];
        if (shadowEl) {
          const lift = Math.max(0, b.z) / 140;
          const sx = b.x + 10 + lift * 24;
          const sy = b.y + 16 + lift * 34;
          const ss = Math.max(0.01, b.s) * (0.94 + lift * 0.14);
          const so = clamp(b.o * (0.68 - lift * 0.34), 0, 0.72);
          shadowEl.style.transform = `translate3d(${sx.toFixed(2)}px, ${sy.toFixed(2)}px, -80px) rotateZ(${b.rz.toFixed(2)}deg) scale(${ss.toFixed(4)})`;
          shadowEl.style.opacity = so.toFixed(3);
        }

        depths.push({ idx: i, depthScore: b.z });
      }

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
    };
  }, []);

  const miniPal = MINI_PALETTES[miniPaletteIdx];

  return (
    <div className="folio-root">
      {/* ================================================================= */}
      {/*  DECORATIVE 3D PERSPECTIVE BOOK-ORBIT STAGE                       */}
      {/* ================================================================= */}
      <div id="stage" ref={stageRef} className="folio-stage" aria-hidden="true">
        {ORBIT_BOOKS.map((book, idx) => (
          <React.Fragment key={book.id}>
            <div
              ref={(el) => {
                shadowRefs.current[idx] = el;
              }}
              className="folio-shadow"
            />

            <div
              ref={(el) => {
                bookRefs.current[idx] = el;
              }}
              className="folio-book is-decorative"
            >
              <div className="folio-b3d">
                <div
                  className="folio-back"
                  style={{ backgroundColor: book.spine }}
                />
                <div
                  className="folio-spine"
                  style={{ backgroundColor: book.spine, color: book.ink }}
                >
                  <span className="folio-spine-label">{book.title}</span>
                </div>
                <div className="folio-fore" />
                <div className="folio-top" />
                <div className="folio-bottom" />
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
                    style={{ backgroundColor: book.endpaper, color: book.ink }}
                  />
                </div>
              </div>
            </div>
          </React.Fragment>
        ))}
      </div>

      {/* ================================================================= */}
      {/*  TOP BAR (HARMONIZED WITH APP SHELL)                              */}
      {/* ================================================================= */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-40 px-4 pt-4 sm:px-7 sm:pt-5">
        <div className="relative flex items-center justify-between gap-3">
          {/* Left editorial descriptor (desktop) */}
          <div className="hidden lg:flex items-center gap-2 text-[12px] font-medium text-[#86827a]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#b84a27]" />
            <span>EN &amp; FIL · Gemini, Claude &amp; Local AI</span>
          </div>

          {/* Brand Wordmark (left on mobile, dead center on desktop) */}
          <div className="pointer-events-auto flex items-center lg:absolute lg:left-1/2 lg:-translate-x-1/2">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-2.5 rounded-full px-1 py-0.5 transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141414]"
              aria-label="Open Aralin Study Room Library"
            >
              <AralinLogo showWordmark={false} size="sm" />
              <span className="flex flex-col items-start leading-none">
                <span className="folio-display text-[17px] font-semibold tracking-[-0.03em] text-[#141414]">
                  Aralin
                </span>
                <span className="mt-0.5 text-[9px] font-semibold uppercase tracking-[0.2em] text-[#86827a]">
                  STUDY ROOM
                </span>
              </span>
            </Link>
          </div>

          {/* Top-right Actions -> Library & New Lesson */}
          <div className="pointer-events-auto flex items-center gap-2">
            <Link
              href="/dashboard"
              className="inline-flex h-9 items-center rounded-full border border-[#141414]/12 bg-white/80 px-3.5 text-[13px] font-medium text-[#141414] backdrop-blur-md transition-colors hover:bg-[#141414] hover:text-[#f4f1ea] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141414]"
            >
              My Library
            </Link>
            <Link
              href="/new"
              className="hidden sm:inline-flex h-9 items-center gap-1.5 rounded-full bg-[#141414] px-3.5 text-[13px] font-medium text-[#f4f1ea] transition-colors hover:bg-[#b84a27] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141414]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New lesson</span>
            </Link>
          </div>
        </div>
      </header>

      {/* ================================================================= */}
      {/*  CENTER HERO COPY + INLINE MINI-BOOK + REDIRECT CTAs              */}
      {/* ================================================================= */}
      <main className="folio-hero-copy">
        <h1 className="folio-display max-w-[16ch] text-[clamp(38px,5.6vw,84px)] font-medium leading-[0.98] tracking-[-0.04em] text-[#141414]">
          <span className="folio-line-mask">
            <span className="folio-line-inner">One Space for</span>
          </span>
          <span className="folio-line-mask">
            <span className="folio-line-inner delay-2">
              <span>Every</span>
              <button
                type="button"
                onClick={handleShuffleRing}
                title="Shuffle floating books"
                aria-label="Shuffle floating books"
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

        <p className="mt-4 max-w-[44ch] text-[clamp(13.5px,1.1vw,16px)] leading-relaxed text-[#58544c]">
          Summaries, active-recall flashcards, and quizzes from your notes.
        </p>

        {/* View Collections redirects straight to My Library (/dashboard) */}
        <div className="pointer-events-auto mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <Link
            href="/dashboard"
            className="folio-cta-primary inline-flex h-11 items-center gap-2 rounded-full bg-[#141414] px-5.5 text-[14px] font-medium text-[#f4f1ea] shadow-[0_12px_28px_-12px_rgba(20,20,20,0.45)] transition-colors hover:bg-[#b84a27] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141414]"
          >
            <span>View Collections</span>
            <ArrowRight className="folio-cta-arrow h-4 w-4" />
          </Link>

          <Link
            href="/new"
            className="inline-flex h-11 items-center gap-2 rounded-full border border-[#141414]/20 bg-[#f4f1ea]/82 px-5 text-[14px] font-medium text-[#141414] backdrop-blur-sm transition-colors hover:border-[#141414] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141414]"
          >
            <span>Create a lesson</span>
          </Link>
        </div>
      </main>

      {/* Subtle Bottom Ambient Hint */}
      <footer className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex items-center justify-center px-5 pb-4 sm:pb-5">
        <p className="hidden sm:block text-[12px] font-medium text-[#86827a]">
          Scroll or drag to spin · Click mini book to shuffle
        </p>
      </footer>

      {/* Bottom Centered Toast Pill (for mini-book shuffle) */}
      <div
        role="status"
        aria-live="polite"
        className={`pointer-events-none fixed bottom-12 left-1/2 z-50 -translate-x-1/2 rounded-full bg-[#141414] px-4 py-2 text-[12px] font-medium text-[#f4f1ea] shadow-[0_14px_32px_-10px_rgba(0,0,0,0.42)] transition-all duration-300 ${
          toastMsg ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"
        }`}
      >
        {toastMsg ?? ""}
      </div>
    </div>
  );
}
