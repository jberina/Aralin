"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import * as THREE from "three";
import { AralinLogo } from "@/components/brand/aralin-logo";
import {
  buildBookParticleGeometry,
  buildCardsParticleGeometry,
  buildThreadParticleGeometry,
  buildTreeParticleGeometry,
} from "./particle-geometry";
import { buildSteppedCornerPath } from "./stepped-corner-svg";

type SectionIndex = 0 | 1 | 2;

const SECTION_LABELS = ["Summaries", "Flashcards", "Quizzes"] as const;

const GRID_W = 112;
const GRID_H = 72;

interface StageMetrics {
  w: number;
  h: number;
  u: number;
  tall: boolean;
  short: boolean;
}

function computeMetrics(w: number, h: number): StageMetrics {
  const safeW = Math.max(320, w);
  const safeH = Math.max(320, h);
  const tall = safeW < 1.05 * safeH;
  const short = safeH < 520 && !tall;
  let u: number;
  if (tall) {
    u = Math.min(safeW / 384, safeH / 838, 1.7);
  } else if (short) {
    u = safeH / 600;
  } else {
    u = Math.min(safeW / 1434, safeH / 894);
  }
  return { w: safeW, h: safeH, u, tall, short };
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function easeOutCubic(t: number): number {
  const c = 1 - clamp01(t);
  return 1 - c * c * c;
}

function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function segmentProgress(elapsed: number, start: number, duration: number): number {
  if (duration <= 0) return elapsed >= start ? 1 : 0;
  return clamp01((elapsed - start) / duration);
}

/* -------------------------------------------------------------------------- */
/*  GLSL Shaders (Warm Editorial 6-Stop Archival Grain + Haze + Cursor Push)  */
/* -------------------------------------------------------------------------- */

const PARTICLE_VERTEX_SHADER = /* glsl */ `
  attribute float aTone;
  attribute float aFormOrder;
  attribute float aLeaveOrder;
  attribute vec4 aMeta; // x: sizeRand, y: driftPx, z: phase, w: pushMult
  attribute vec4 aSeed; // x: randA, y: randB, z: sparkleGate, w: isLoose

  uniform vec2 uResolution;
  uniform vec2 uCenter;
  uniform float uScale;
  uniform float uU;
  uniform float uDpr;
  uniform float uTime;
  uniform float uForm;
  uniform float uLeave;
  uniform float uFirstLoad;
  uniform float uShimmer;
  uniform float uReducedMotion;
  uniform sampler2D uPushTex;
  uniform float uPushIsByte;
  uniform float uPushByteMax;

  varying float vTone;
  varying float vHaze;
  varying float vAlpha;
  varying float vSparkle;

  void main() {
    vec2 basePos = uCenter + position.xy * uScale;

    // 1. Forming state
    float formOrder = uFirstLoad > 0.5
      ? mix(aFormOrder, aTone, 0.55)
      : aFormOrder;
    float localForm = uReducedMotion > 0.5
      ? 1.0
      : clamp((uForm * 1.48 - formOrder * 0.62) / 0.48, 0.0, 1.0);
    float formEase = 1.0 - pow(1.0 - localForm, 3.0);

    // 2. Leaving state (edges/tips peel away first)
    float localLeave = uReducedMotion > 0.5
      ? 0.0
      : clamp((uLeave * 1.56 - aLeaveOrder * 0.64) / 0.56, 0.0, 1.0);
    float leaveEase = pow(localLeave, 1.38);

    // 3. Haze factor (0 = crisp grain, 1 = soft disc haze)
    float formHaze = uFirstLoad > 0.5
      ? 0.0
      : (1.0 - smoothstep(0.28, 0.94, localForm));
    float leaveHaze = smoothstep(0.04, 0.42, localLeave);
    float haze = uReducedMotion > 0.5 ? 0.0 : clamp(max(formHaze, leaveHaze), 0.0, 1.0);

    vec2 pos = basePos;

    // Subtle forming settle (only when arriving via haze, not first load)
    if (uFirstLoad < 0.5 && uReducedMotion < 0.5) {
      float settleDist = (1.0 - formEase) * (14.0 + aSeed.x * 26.0) * uU;
      float settleAngle = aMeta.z + aSeed.y * 6.28318;
      pos += vec2(cos(settleAngle), sin(settleAngle)) * settleDist;
    }

    // 4. Rest life: gentle circular drift
    if (uReducedMotion < 0.5) {
      float driftRadius = aSeed.w > 0.5
        ? min(6.0, aMeta.y * 0.18 + 1.2) * uU
        : 0.45 * uU;
      float driftSpeed = 0.55 + aSeed.x * 0.55;
      float ang = uTime * driftSpeed + aMeta.z;
      pos += vec2(cos(ang), sin(ang)) * driftRadius * formEase * (1.0 - leaveEase * 0.5);
    }

    // 5. Cursor magnetic push sampled from 112x72 linear DataTexture
    float pushBoost = 0.0;
    if (uReducedMotion < 0.5 && localLeave < 0.35) {
      vec2 uv = clamp(pos / uResolution, vec2(0.004), vec2(0.996));
      vec4 pushSample = texture2D(uPushTex, uv);
      vec2 pushVec = uPushIsByte > 0.5
        ? (pushSample.xy * 2.0 - 1.0) * uPushByteMax
        : pushSample.xy;
      float pushEnergy = pushSample.z;
      vec2 curl = vec2(-pushVec.y, pushVec.x) * ((aSeed.x - 0.5) * 0.42);
      float pushScale = aMeta.w * (1.0 - localLeave * 2.5);
      pos += (pushVec + curl) * pushScale;
      float pushMag = length(pushVec);
      pushBoost = 0.55 * clamp(pushEnergy, 0.0, 1.0) * smoothstep(0.0, max(2.0, 10.0 * uU), pushMag);
    }

    // 6. Leaving trajectory: pull 62% inward horizontally, drain 40u above top edge, scatter mid-flight
    if (localLeave > 0.001) {
      float inward = 0.62 * smoothstep(0.0, 0.85, localLeave);
      pos.x = mix(pos.x, uCenter.x, inward);
      pos.y = mix(pos.y, -40.0 * uU, leaveEase);
      float midScatter = sin(localLeave * 3.14159265);
      pos.x += (aSeed.x - 0.5) * 58.0 * uU * midScatter;
      pos.y += (aSeed.y - 0.5) * 28.0 * uU * midScatter;
    }

    // 7. Brightness, flicker, 1.5% sparkle, and Object 1 travelling light band
    float tone = aTone + pushBoost;
    float sparkle = 0.0;

    if (uReducedMotion < 0.5) {
      // +/-13% subtle brightness flicker
      float flicker = sin(uTime * (1.7 + aSeed.x * 2.5) + aMeta.z) * 0.13;
      tone += flicker * (0.45 + 0.55 * (1.0 - haze));

      // Travelling light band sweeping down Object 1 every 2.4s
      if (uShimmer > 0.5) {
        float cycle = fract(uTime / 2.4);
        float bandY = mix(-0.56, 0.56, cycle);
        float distBand = abs(position.y - bandY);
        float band = exp(-distBand * distBand * 44.0) * 0.24 * formEase * (1.0 - leaveEase);
        tone += band;
      }

      // 1.5% crisp white sparkle
      if (aSeed.z > 0.5) {
        float sp = pow(max(0.0, sin(uTime * (2.6 + aSeed.y * 2.2) + aMeta.z * 3.0)), 14.0);
        sparkle = sp * formEase * (1.0 - haze);
        tone += sparkle * 0.55;
      }
    }

    // 8. Alpha & Point Size
    float enterAlpha = uFirstLoad > 0.5
      ? smoothstep(0.0, 0.35, localForm)
      : smoothstep(0.0, 0.28, localForm);
    float exitAlpha = 1.0 - smoothstep(0.82, 1.0, localLeave);
    float baseAlpha = mix(0.96, 0.13, haze);
    float alpha = baseAlpha * enterAlpha * exitAlpha;

    // Slight attenuation for loose rim dust so silhouette feels papery and crisp
    if (aSeed.w > 0.5) {
      alpha *= 0.84;
    }

    float crispDiameter = max(1.3, mix(1.2, 2.5, aMeta.x) * uU);
    float pointSize = crispDiameter * mix(1.0, 5.0, haze) * uDpr;

    vTone = clamp(tone, 0.0, 1.0);
    vHaze = haze;
    vAlpha = alpha;
    vSparkle = sparkle;

    gl_PointSize = alpha > 0.004 ? pointSize : 0.0;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 0.0, 1.0);
  }
`;

const PARTICLE_FRAGMENT_SHADER = /* glsl */ `
  varying float vTone;
  varying float vHaze;
  varying float vAlpha;
  varying float vSparkle;

  vec3 sampleWarmRamp(float t) {
    vec3 c0 = vec3(28.0, 22.0, 18.0) / 255.0;
    vec3 c1 = vec3(68.0, 49.0, 38.0) / 255.0;
    vec3 c2 = vec3(138.0, 92.0, 66.0) / 255.0;
    vec3 c3 = vec3(198.0, 160.0, 134.0) / 255.0;
    vec3 c4 = vec3(236.0, 224.0, 210.0) / 255.0;
    vec3 c5 = vec3(1.0, 1.0, 1.0);

    if (t < 0.22) return mix(c0, c1, t / 0.22);
    if (t < 0.45) return mix(c1, c2, (t - 0.22) / 0.23);
    if (t < 0.68) return mix(c2, c3, (t - 0.45) / 0.23);
    if (t < 0.86) return mix(c3, c4, (t - 0.68) / 0.18);
    return mix(c4, c5, (t - 0.86) / 0.14);
  }

  void main() {
    if (vAlpha <= 0.004) discard;

    vec2 p = gl_PointCoord - vec2(0.5);
    float d = length(p);
    if (d > 0.5) discard;

    // Crisp hard-edged grain vs soft radial haze disc
    float crispMask = 1.0 - smoothstep(0.36, 0.5, d);
    float hazeMask = pow(clamp(1.0 - d * 2.0, 0.0, 1.0), 1.85);
    float mask = mix(crispMask, hazeMask, vHaze);

    vec3 grainCol = sampleWarmRamp(vTone);
    vec3 hazeCol = vec3(196.0, 152.0, 126.0) / 255.0;
    vec3 col = mix(grainCol, hazeCol, vHaze);
    col = mix(col, vec3(1.0), vSparkle * 0.72);

    float finalAlpha = vAlpha * mask;
    if (finalAlpha <= 0.003) discard;

    // Premultiplied alpha output
    gl_FragColor = vec4(col * finalAlpha, finalAlpha);
  }
`;

const THREAD_VERTEX_SHADER = /* glsl */ `
  attribute float aT;
  attribute vec3 aSpread; // x: perpOffset (u), y: tone, z: sizeScale

  uniform vec2 uStart;
  uniform vec2 uEnd;
  uniform float uU;
  uniform float uDpr;
  uniform float uHead;
  uniform float uTail;
  uniform float uOpacity;
  uniform float uTime;

  varying float vAlpha;
  varying float vTone;

  void main() {
    float vis = smoothstep(uTail, uTail + 0.08, aT) * (1.0 - smoothstep(uHead - 0.05, uHead + 0.01, aT));
    float alpha = vis * uOpacity * 0.88;

    // Smooth curved descent from top edge (27% width) to Object 3 stem base
    vec2 mid = mix(uStart, uEnd, aT);
    float sway = sin(aT * 3.14159265) * 34.0 * uU + sin(aT * 9.0 + uTime * 2.4) * 5.0 * uU;
    vec2 pos = vec2(mid.x + sway + aSpread.x * uU, mid.y);

    vAlpha = alpha;
    vTone = aSpread.y;

    gl_PointSize = alpha > 0.005 ? max(1.4, (1.4 + aSpread.z * 0.9) * uU) * uDpr : 0.0;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 0.0, 1.0);
  }
`;

const THREAD_FRAGMENT_SHADER = /* glsl */ `
  varying float vAlpha;
  varying float vTone;

  void main() {
    if (vAlpha <= 0.005) discard;
    float d = length(gl_PointCoord - vec2(0.5));
    if (d > 0.5) discard;
    float mask = 1.0 - smoothstep(0.32, 0.5, d);
    vec3 col = mix(vec3(68.0, 49.0, 38.0) / 255.0, vec3(196.0, 152.0, 126.0) / 255.0, vTone);
    float a = vAlpha * mask;
    gl_FragColor = vec4(col * a, a);
  }
`;

/* -------------------------------------------------------------------------- */
/*  Wave path helpers for Section 3 "Study rhythm"                            */
/* -------------------------------------------------------------------------- */

function buildSineWavePath(phase: number): string {
  const pts: string[] = [];
  const samples = 36;
  for (let i = 0; i <= samples; i++) {
    const x = (i / samples) * 150;
    const t = (i / samples) * Math.PI * 3.2 + phase;
    const y = 22 + Math.sin(t) * 11.5;
    pts.push(`${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return pts.join(" ");
}

function buildPeakWavePath(phase: number): string {
  const pts: string[] = [];
  const samples = 40;
  for (let i = 0; i <= samples; i++) {
    const x = (i / samples) * 150;
    const norm = (i / samples) * 2.6 + phase * 0.35;
    const wave = Math.pow(Math.abs(Math.sin(norm * Math.PI)), 1.75);
    const y = 34 - wave * 24;
    pts.push(`${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return pts.join(" ");
}

/* -------------------------------------------------------------------------- */
/*  Component                                                                 */
/* -------------------------------------------------------------------------- */

export function ParticleLanding() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const steppedPathRef = useRef<SVGPathElement | null>(null);
  const navRef = useRef<HTMLElement | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const wave1PathRef = useRef<SVGPathElement | null>(null);
  const wave2PathRef = useRef<SVGPathElement | null>(null);

  // Per-section animated element refs (mutated directly by the single RAF clock)
  const cardRefs = useRef<Array<HTMLDivElement | null>>([null, null, null]);
  const previewRefs = useRef<Array<HTMLDivElement | null>>([null, null, null]);
  const statsCardRef = useRef<HTMLDivElement | null>(null);
  const tagRefs = useRef<Array<HTMLSpanElement | null>>([null, null, null]);
  const line1Refs = useRef<Array<HTMLSpanElement | null>>([null, null, null]);
  const line2Refs = useRef<Array<HTMLSpanElement | null>>([null, null, null]);
  const ctaRefs = useRef<Array<HTMLDivElement | null>>([null, null, null]);

  const [activeSection, setActiveSection] = useState<SectionIndex>(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [metrics, setMetrics] = useState<StageMetrics>(() =>
    computeMetrics(1434, 894)
  );

  // Mutable animation & input engine state shared with RAF without React re-renders
  const engineRef = useRef<{
    active: SectionIndex;
    prev: SectionIndex | -1;
    elapsed: number;
    globalTime: number;
    firstLoad: boolean;
    hasNavigated: boolean;
    lastNavTime: number;
    autoTimer: number;
    playing: boolean;
    reduced: boolean;
    metrics: StageMetrics;
    // Wheel inertia state
    lastWheelTime: number;
    lastWheelDir: number;
    recentWheelAvg: number;
    wheelLocked: boolean;
    // Touch swipe state
    touchStartX: number;
    touchStartY: number;
    touchActive: boolean;
    // Cursor push state (mouse only)
    mouseX: number;
    mouseY: number;
    prevMouseX: number;
    prevMouseY: number;
    mouseInside: boolean;
    mouseMoved: boolean;
    cursorEnergy: number;
  }>({
    active: 0,
    prev: -1,
    elapsed: 0,
    globalTime: 0,
    firstLoad: true,
    hasNavigated: false,
    lastNavTime: -10,
    autoTimer: 0,
    playing: false,
    reduced: false,
    metrics: computeMetrics(1434, 894),
    lastWheelTime: 0,
    lastWheelDir: 0,
    recentWheelAvg: 0,
    wheelLocked: false,
    touchStartX: 0,
    touchStartY: 0,
    touchActive: false,
    mouseX: -9999,
    mouseY: -9999,
    prevMouseX: -9999,
    prevMouseY: -9999,
    mouseInside: false,
    mouseMoved: false,
    cursorEnergy: 0,
  });

  const navigateToSection = useCallback((nextIdx: SectionIndex) => {
    const st = engineRef.current;
    if (nextIdx === st.active) {
      setMenuOpen(false);
      return;
    }
    st.prev = st.active;
    st.active = nextIdx;
    st.elapsed = st.reduced ? 10 : 0;
    st.firstLoad = false;
    st.hasNavigated = true;
    st.lastNavTime = performance.now() / 1000;
    st.autoTimer = 0;
    setActiveSection(nextIdx);
    setMenuOpen(false);
  }, []);

  const stepSection = useCallback(
    (delta: 1 | -1) => {
      const curr = engineRef.current.active;
      const next = (((curr + delta) % 3) + 3) % 3 as SectionIndex;
      navigateToSection(next);
    },
    [navigateToSection]
  );

  // Sync play state to engine ref
  useEffect(() => {
    engineRef.current.playing = isPlaying;
    engineRef.current.autoTimer = 0;
  }, [isPlaying]);

  // Listen to prefers-reduced-motion
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => {
      const reduced = mq.matches;
      engineRef.current.reduced = reduced;
      if (reduced) {
        engineRef.current.elapsed = 10;
      }
    };
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  // Close menu on outside click or Escape
  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(e.target as Node)
      ) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  // Keyboard, Wheel, Touch & Pointer listeners
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (
        e.key === "ArrowDown" ||
        e.key === "PageDown" ||
        e.key === "ArrowRight"
      ) {
        e.preventDefault();
        stepSection(1);
      } else if (
        e.key === "ArrowUp" ||
        e.key === "PageUp" ||
        e.key === "ArrowLeft"
      ) {
        e.preventDefault();
        stepSection(-1);
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const st = engineRef.current;
      const nowSec = performance.now() / 1000;
      const nowMs = performance.now();
      const absDelta = Math.abs(e.deltaY);
      if (absDelta < 2) return;

      const dir: 1 | -1 = e.deltaY > 0 ? 1 : -1;
      const dtWheelMs = nowMs - st.lastWheelTime;
      const pauseReset = dtWheelMs > 320;
      const dirFlipped = st.lastWheelDir !== 0 && dir !== st.lastWheelDir;
      const clearNewPush =
        st.recentWheelAvg > 0 && absDelta > st.recentWheelAvg * 1.35 && absDelta > 16;

      // Update exponentially smoothed wheel intensity
      st.recentWheelAvg = pauseReset
        ? absDelta
        : st.recentWheelAvg * 0.72 + absDelta * 0.28;
      st.lastWheelTime = nowMs;
      st.lastWheelDir = dir;

      if (pauseReset || dirFlipped || clearNewPush) {
        st.wheelLocked = false;
      }

      const cooldown = st.hasNavigated ? 2.0 : 1.4;
      const sinceNav = nowSec - st.lastNavTime;

      // Allow continuous scroll cadence capped at 3.4s even if user keeps scrolling nonstop
      const cadenceOverride = sinceNav >= 3.4;

      if ((!st.wheelLocked && sinceNav >= cooldown) || cadenceOverride) {
        st.wheelLocked = true;
        stepSection(dir);
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const t = e.touches[0];
      engineRef.current.touchStartX = t.clientX;
      engineRef.current.touchStartY = t.clientY;
      engineRef.current.touchActive = true;
    };

    const onTouchEnd = (e: TouchEvent) => {
      const st = engineRef.current;
      if (!st.touchActive || e.changedTouches.length === 0) return;
      st.touchActive = false;
      const t = e.changedTouches[0];
      const dx = t.clientX - st.touchStartX;
      const dy = t.clientY - st.touchStartY;
      if (Math.abs(dy) > 36 && Math.abs(dy) > Math.abs(dx)) {
        const nowSec = performance.now() / 1000;
        if (nowSec - st.lastNavTime >= 0.55) {
          stepSection(dy < 0 ? 1 : -1);
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      // Mouse only, never touch
      if (e.pointerType !== "mouse") return;
      const stage = stageRef.current;
      if (!stage) return;
      const rect = stage.getBoundingClientRect();
      const st = engineRef.current;
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      if (!st.mouseInside) {
        st.prevMouseX = x;
        st.prevMouseY = y;
      }
      st.mouseX = x;
      st.mouseY = y;
      st.mouseInside = true;
      st.mouseMoved = true;
    };

    const onPointerLeave = () => {
      engineRef.current.mouseInside = false;
    };

    const stageEl = stageRef.current;
    window.addEventListener("keydown", onKeyDown);
    stageEl?.addEventListener("wheel", onWheel, { passive: false });
    stageEl?.addEventListener("touchstart", onTouchStart, { passive: true });
    stageEl?.addEventListener("touchend", onTouchEnd, { passive: true });
    stageEl?.addEventListener("pointermove", onPointerMove, { passive: true });
    stageEl?.addEventListener("pointerleave", onPointerLeave, { passive: true });

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      stageEl?.removeEventListener("wheel", onWheel);
      stageEl?.removeEventListener("touchstart", onTouchStart);
      stageEl?.removeEventListener("touchend", onTouchEnd);
      stageEl?.removeEventListener("pointermove", onPointerMove);
      stageEl?.removeEventListener("pointerleave", onPointerLeave);
    };
  }, [stepSection]);

  // Main Three.js Particle Engine + Single-Clock RAF Timeline
  useEffect(() => {
    const canvas = canvasRef.current;
    const stageEl = stageRef.current;
    if (!canvas || !stageEl) return;

    const initialRect = stageEl.getBoundingClientRect();
    let curMetrics = computeMetrics(initialRect.width, initialRect.height);
    engineRef.current.metrics = curMetrics;
    setMetrics(curMetrics);

    // Three.js Renderer
    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: false,
        powerPreference: "high-performance",
        premultipliedAlpha: true,
      });
    } catch {
      renderer = null;
    }

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(
      0,
      curMetrics.w,
      0,
      curMetrics.h,
      -100,
      100
    );
    camera.position.z = 10;

    // Cursor push 112x72 linear-filtered DataTexture (HalfFloat preferred, UnsignedByte fallback)
    const gridFloat = new Float32Array(GRID_W * GRID_H * 4);
    const gl = renderer?.getContext() ?? null;
    const canHalfFloatLinear = Boolean(
      renderer &&
        (renderer.capabilities.isWebGL2 ||
          gl?.getExtension("OES_texture_half_float_linear"))
    );

    const pushHalfData = canHalfFloatLinear
      ? new Uint16Array(GRID_W * GRID_H * 4)
      : null;
    const pushByteData = !canHalfFloatLinear
      ? new Uint8Array(GRID_W * GRID_H * 4)
      : null;

    if (pushByteData) {
      for (let i = 0; i < GRID_W * GRID_H; i++) {
        pushByteData[i * 4] = 128;
        pushByteData[i * 4 + 1] = 128;
        pushByteData[i * 4 + 2] = 0;
        pushByteData[i * 4 + 3] = 255;
      }
    }

    const pushTex = new THREE.DataTexture(
      pushHalfData ?? pushByteData!,
      GRID_W,
      GRID_H,
      THREE.RGBAFormat,
      canHalfFloatLinear ? THREE.HalfFloatType : THREE.UnsignedByteType
    );
    pushTex.minFilter = THREE.LinearFilter;
    pushTex.magFilter = THREE.LinearFilter;
    pushTex.wrapS = THREE.ClampToEdgeWrapping;
    pushTex.wrapT = THREE.ClampToEdgeWrapping;
    pushTex.generateMipmaps = false;
    pushTex.needsUpdate = true;

    // Build procedural particle geometries (desktop vs mobile counts)
    const compactParticles = Math.min(window.innerWidth, window.innerHeight) < 600;
    const bookGeo = buildBookParticleGeometry(compactParticles ? 90000 : 180000);
    const cardsGeo = buildCardsParticleGeometry(compactParticles ? 120000 : 240000);
    const treeGeo = buildTreeParticleGeometry(compactParticles ? 100000 : 200000);
    const threadGeo = buildThreadParticleGeometry(5200);

    const createObjectMaterial = (isShimmer: boolean) =>
      new THREE.ShaderMaterial({
        vertexShader: PARTICLE_VERTEX_SHADER,
        fragmentShader: PARTICLE_FRAGMENT_SHADER,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendEquation: THREE.AddEquation,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        uniforms: {
          uResolution: { value: new THREE.Vector2(curMetrics.w, curMetrics.h) },
          uCenter: { value: new THREE.Vector2(curMetrics.w * 0.34, curMetrics.h * 0.49) },
          uScale: { value: Math.min(curMetrics.w * 0.62, curMetrics.h * 0.84) },
          uU: { value: curMetrics.u },
          uDpr: { value: Math.min(window.devicePixelRatio || 1, 1.75) },
          uTime: { value: 0 },
          uForm: { value: 0 },
          uLeave: { value: 0 },
          uFirstLoad: { value: 0 },
          uShimmer: { value: isShimmer ? 1 : 0 },
          uReducedMotion: { value: engineRef.current.reduced ? 1 : 0 },
          uPushTex: { value: pushTex },
          uPushIsByte: { value: canHalfFloatLinear ? 0 : 1 },
          uPushByteMax: { value: 64 },
        },
      });

    const materials = [
      createObjectMaterial(true),
      createObjectMaterial(false),
      createObjectMaterial(false),
    ];

    const pointMeshes = [
      new THREE.Points(bookGeo, materials[0]),
      new THREE.Points(cardsGeo, materials[1]),
      new THREE.Points(treeGeo, materials[2]),
    ];
    for (const mesh of pointMeshes) {
      mesh.frustumCulled = false;
      scene.add(mesh);
    }

    const threadMat = new THREE.ShaderMaterial({
      vertexShader: THREAD_VERTEX_SHADER,
      fragmentShader: THREAD_FRAGMENT_SHADER,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: {
        uStart: { value: new THREE.Vector2(curMetrics.w * 0.27, -12) },
        uEnd: { value: new THREE.Vector2(curMetrics.w * 0.32, curMetrics.h * 0.85) },
        uU: { value: curMetrics.u },
        uDpr: { value: Math.min(window.devicePixelRatio || 1, 1.75) },
        uHead: { value: 0 },
        uTail: { value: 0 },
        uOpacity: { value: 0 },
        uTime: { value: 0 },
      },
    });
    const threadPoints = new THREE.Points(threadGeo, threadMat);
    threadPoints.frustumCulled = false;
    scene.add(threadPoints);

    const applyResize = () => {
      const rect = stageEl.getBoundingClientRect();
      curMetrics = computeMetrics(rect.width, rect.height);
      engineRef.current.metrics = curMetrics;
      setMetrics(curMetrics);

      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      if (renderer) {
        renderer.setPixelRatio(dpr);
        renderer.setSize(curMetrics.w, curMetrics.h, false);
      }

      camera.left = 0;
      camera.right = curMetrics.w;
      camera.top = 0;
      camera.bottom = curMetrics.h;
      camera.updateProjectionMatrix();

      // Update object positions & scales for wide vs tall layouts
      const objCenters: Array<[number, number]> = curMetrics.tall
        ? [
            [curMetrics.w * 0.5, curMetrics.h * 0.48],
            [curMetrics.w * 0.5, curMetrics.h * 0.48],
            [curMetrics.w * 0.5, curMetrics.h * 0.50],
          ]
        : [
            [curMetrics.w * 0.34, curMetrics.h * 0.49],
            [curMetrics.w * 0.66, curMetrics.h * 0.49],
            [curMetrics.w * 0.32, curMetrics.h * 0.48],
          ];

      const objScales: [number, number, number] = curMetrics.tall
        ? [
            Math.min(curMetrics.w * 0.86, curMetrics.h * 0.41),
            Math.min(curMetrics.w * 0.84, curMetrics.h * 0.40),
            Math.min(curMetrics.w * 0.84, curMetrics.h * 0.42),
          ]
        : [
            Math.min(curMetrics.w * 0.60, curMetrics.h * 0.84),
            Math.min(curMetrics.w * 0.58, curMetrics.h * 0.82),
            Math.min(curMetrics.w * 0.56, curMetrics.h * 0.80),
          ];

      for (let i = 0; i < 3; i++) {
        materials[i].uniforms.uResolution.value.set(curMetrics.w, curMetrics.h);
        materials[i].uniforms.uCenter.value.set(objCenters[i][0], objCenters[i][1]);
        materials[i].uniforms.uScale.value = objScales[i];
        materials[i].uniforms.uU.value = curMetrics.u;
        materials[i].uniforms.uDpr.value = dpr;
        materials[i].uniforms.uPushByteMax.value = Math.max(24, 34 * curMetrics.u);
      }

      // Thread connects top-edge (27% width) down to stem base of Object 3 (ny = +0.44)
      const treeCenter = objCenters[2];
      const treeScale = objScales[2];
      threadMat.uniforms.uStart.value.set(
        curMetrics.tall ? curMetrics.w * 0.34 : curMetrics.w * 0.27,
        -10 * curMetrics.u
      );
      threadMat.uniforms.uEnd.value.set(
        treeCenter[0],
        treeCenter[1] + 0.44 * treeScale
      );
      threadMat.uniforms.uU.value = curMetrics.u;
      threadMat.uniforms.uDpr.value = dpr;
    };

    applyResize();
    const ro = new ResizeObserver(() => applyResize());
    ro.observe(stageEl);

    // Single-clock RAF loop
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (ts: number) => {
      rafId = window.requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;

      const st = engineRef.current;
      const m = st.metrics;
      st.globalTime += dt;
      st.elapsed += dt;

      // Auto-advance every 7.6s when Play is toggled on
      if (st.playing && !st.reduced) {
        st.autoTimer += dt;
        if (st.autoTimer >= 7.6) {
          st.autoTimer = 0;
          const next = ((st.active + 1) % 3) as SectionIndex;
          st.prev = st.active;
          st.active = next;
          st.elapsed = 0;
          st.firstLoad = false;
          st.hasNavigated = true;
          st.lastNavTime = ts / 1000;
          setActiveSection(next);
        }
      }

      // 1. Update cursor magnetic push grid (112x72, mouse only, disabled in reduced motion)
      const pushByteMax = Math.max(24, 34 * m.u);
      if (!st.reduced) {
        let targetEnergy = 0;
        if (st.mouseInside && st.mouseMoved) {
          const dist = Math.hypot(
            st.mouseX - st.prevMouseX,
            st.mouseY - st.prevMouseY
          );
          const speed = dist / dt;
          targetEnergy = Math.min(1, speed / Math.max(1, 650 * m.u));
          st.prevMouseX = st.mouseX;
          st.prevMouseY = st.mouseY;
          st.mouseMoved = false;
        }
        const rate = targetEnergy > st.cursorEnergy ? 16 : 7;
        st.cursorEnergy +=
          (targetEnergy - st.cursorEnergy) * (1 - Math.exp(-rate * dt));

        const R = 105 * m.u;
        const pushEase = 1 - Math.exp(-13 * dt);
        const returnEase = 1 - Math.exp(-3.6 * dt);
        const activePush = st.mouseInside && st.cursorEnergy > 0.004;

        let anyNonZero = activePush;
        for (let gy = 0; gy < GRID_H; gy++) {
          const cy = ((gy + 0.5) / GRID_H) * m.h;
          const dy = cy - st.mouseY;
          const rowInsideY = activePush && Math.abs(dy) < R;

          for (let gx = 0; gx < GRID_W; gx++) {
            const idx = (gy * GRID_W + gx) * 4;
            let ox = gridFloat[idx];
            let oy = gridFloat[idx + 1];
            let oe = gridFloat[idx + 2];

            let pushed = false;
            if (rowInsideY) {
              const cx = ((gx + 0.5) / GRID_W) * m.w;
              const dx = cx - st.mouseX;
              if (Math.abs(dx) < R) {
                const dist = Math.hypot(dx, dy);
                if (dist > 0.001 && dist < R) {
                  const q = dist / R;
                  const mag =
                    20 * m.u * st.cursorEnergy * 6.75 * q * (1 - q) * (1 - q);
                  const tx = (dx / dist) * mag;
                  const ty = (dy / dist) * mag;
                  const te = st.cursorEnergy * (1 - q);
                  ox += (tx - ox) * pushEase;
                  oy += (ty - oy) * pushEase;
                  oe += (te - oe) * pushEase;
                  pushed = true;
                  anyNonZero = true;
                }
              }
            }

            if (!pushed) {
              if (Math.abs(ox) > 0.005 || Math.abs(oy) > 0.005 || oe > 0.002) {
                ox *= 1 - returnEase;
                oy *= 1 - returnEase;
                oe *= 1 - returnEase;
                anyNonZero = true;
              } else {
                ox = 0;
                oy = 0;
                oe = 0;
              }
            }

            gridFloat[idx] = ox;
            gridFloat[idx + 1] = oy;
            gridFloat[idx + 2] = oe;

            if (pushHalfData) {
              pushHalfData[idx] = THREE.DataUtils.toHalfFloat(ox);
              pushHalfData[idx + 1] = THREE.DataUtils.toHalfFloat(oy);
              pushHalfData[idx + 2] = THREE.DataUtils.toHalfFloat(oe);
              pushHalfData[idx + 3] = THREE.DataUtils.toHalfFloat(1);
            } else if (pushByteData) {
              pushByteData[idx] = Math.round(
                clamp01(ox / pushByteMax * 0.5 + 0.5) * 255
              );
              pushByteData[idx + 1] = Math.round(
                clamp01(oy / pushByteMax * 0.5 + 0.5) * 255
              );
              pushByteData[idx + 2] = Math.round(clamp01(oe) * 255);
              pushByteData[idx + 3] = 255;
            }
          }
        }
        if (anyNonZero) {
          pushTex.needsUpdate = true;
        }
      }

      // 2. Compute timeline progress values
      const t = st.reduced ? 10 : st.elapsed;

      // Stepped corner SVG animation (retract previous side then stretch active side strictly 0 -> 1)
      let blockSide: "right" | "left" = st.active === 1 ? "left" : "right";
      let blockProgress = 1;

      if (!st.reduced) {
        if (st.prev === -1) {
          // First load: smooth stretch from 0 -> 1
          blockProgress = easeOutCubic(segmentProgress(t, 0.14, 0.92));
        } else {
          const prevSide: "right" | "left" = st.prev === 1 ? "left" : "right";
          if (t < 0.42) {
            blockSide = prevSide;
            blockProgress = 1 - easeInOutCubic(segmentProgress(t, 0, 0.42));
          } else {
            blockSide = st.active === 1 ? "left" : "right";
            blockProgress = easeOutCubic(segmentProgress(t, 0.44, 0.78));
          }
        }
      }

      if (steppedPathRef.current) {
        const d = buildSteppedCornerPath({
          stageW: m.w,
          stageH: m.h,
          u: m.u,
          tall: m.tall,
          side: blockSide,
          progress: blockProgress,
        });
        steppedPathRef.current.setAttribute("d", d);
      }

      // Nav fade on first load
      if (navRef.current) {
        const navAlpha = st.reduced
          ? 1
          : easeOutCubic(segmentProgress(st.globalTime, 0.1, 0.72));
        navRef.current.style.opacity = navAlpha.toFixed(3);
      }

      // 3. Update Three.js particle object states (forming, resting, leaving) + thread
      for (let idx = 0; idx < 3; idx++) {
        const mat = materials[idx];
        const isCurrent = idx === st.active;
        const isLeaving = idx === st.prev && !st.reduced && t < 1.35;

        pointMeshes[idx].visible = isCurrent || isLeaving;
        mat.uniforms.uTime.value = st.globalTime;
        mat.uniforms.uReducedMotion.value = st.reduced ? 1 : 0;

        if (isCurrent) {
          mat.uniforms.uLeave.value = 0;
          mat.uniforms.uFirstLoad.value = st.firstLoad && idx === 0 ? 1 : 0;
          if (st.reduced) {
            mat.uniforms.uForm.value = 1;
          } else if (st.firstLoad && idx === 0) {
            mat.uniforms.uForm.value = easeOutCubic(segmentProgress(t, 0.04, 1.45));
          } else if (idx === 2) {
            // Tree grows bottom-up after thread arrives at its stem base
            mat.uniforms.uForm.value = easeOutCubic(segmentProgress(t, 0.78, 1.55));
          } else {
            mat.uniforms.uForm.value = easeOutCubic(segmentProgress(t, 0.34, 1.45));
          }
        } else if (isLeaving) {
          mat.uniforms.uForm.value = 1;
          mat.uniforms.uFirstLoad.value = 0;
          mat.uniforms.uLeave.value = easeInOutCubic(segmentProgress(t, 0, 1.18));
        } else {
          mat.uniforms.uForm.value = 0;
          mat.uniforms.uLeave.value = 0;
        }
      }

      // Thread descending from top edge into Object 3 stem base
      const showThread = !st.reduced && st.active === 2 && t >= 0.15 && t <= 1.55;
      threadPoints.visible = showThread;
      if (showThread) {
        const head = easeOutCubic(segmentProgress(t, 0.15, 0.76));
        const tail = easeInOutCubic(segmentProgress(t, 0.72, 0.78));
        const fadeOut = 1 - segmentProgress(t, 1.28, 0.25);
        threadMat.uniforms.uHead.value = head;
        threadMat.uniforms.uTail.value = tail;
        threadMat.uniforms.uOpacity.value = fadeOut;
        threadMat.uniforms.uTime.value = st.globalTime;
      }

      // 4. Update active/inactive DOM typography, blur-clear cards, and CTA wipes on the single clock
      const cardStart = st.prev === -1 ? 0.38 : 0.62;
      const cardP = st.reduced ? 1 : easeOutCubic(segmentProgress(t, cardStart, 0.72));
      const previewP = st.reduced
        ? 1
        : easeOutCubic(segmentProgress(t, cardStart - 0.08, 0.74));
      const tagP = st.reduced ? 1 : easeOutCubic(segmentProgress(t, cardStart - 0.04, 0.56));
      const line1P = st.reduced ? 1 : easeOutCubic(segmentProgress(t, cardStart + 0.06, 0.66));
      const line2P = st.reduced ? 1 : easeOutCubic(segmentProgress(t, cardStart + 0.16, 0.68));
      const ctaP = st.reduced ? 1 : easeOutCubic(segmentProgress(t, cardStart + 0.28, 0.58));

      for (let idx = 0; idx < 3; idx++) {
        const isCurrent = idx === st.active;
        const blurPx = (1 - cardP) * 8 * m.u;
        const previewBlurPx = (1 - previewP) * 8 * m.u;

        const cardEl = cardRefs.current[idx];
        if (cardEl) {
          if (isCurrent) {
            cardEl.style.opacity = cardP.toFixed(3);
            cardEl.style.filter = blurPx > 0.15 ? `blur(${blurPx.toFixed(2)}px)` : "none";
            cardEl.style.transform = `translate3d(0, ${((1 - cardP) * 14 * m.u).toFixed(1)}px, 0)`;
          } else {
            cardEl.style.opacity = "0";
            cardEl.style.filter = "none";
          }
        }

        const prevEl = previewRefs.current[idx];
        if (prevEl) {
          if (isCurrent) {
            prevEl.style.opacity = previewP.toFixed(3);
            prevEl.style.filter =
              previewBlurPx > 0.15 ? `blur(${previewBlurPx.toFixed(2)}px)` : "none";
            prevEl.style.transform = `translate3d(0, ${((1 - previewP) * 14 * m.u).toFixed(1)}px, 0)`;
          } else {
            prevEl.style.opacity = "0";
            prevEl.style.filter = "none";
          }
        }

        const tagEl = tagRefs.current[idx];
        if (tagEl) {
          tagEl.style.opacity = isCurrent ? tagP.toFixed(3) : "0";
          tagEl.style.transform = isCurrent
            ? `translate3d(0, ${((1 - tagP) * 10 * m.u).toFixed(1)}px, 0)`
            : `translate3d(0, ${(10 * m.u).toFixed(1)}px, 0)`;
        }

        const l1 = line1Refs.current[idx];
        if (l1) {
          l1.style.transform = isCurrent
            ? `translate3d(0, ${((1 - line1P) * 125).toFixed(2)}%, 0)`
            : "translate3d(0, 125%, 0)";
        }

        const l2 = line2Refs.current[idx];
        if (l2) {
          l2.style.transform = isCurrent
            ? `translate3d(0, ${((1 - line2P) * 125).toFixed(2)}%, 0)`
            : "translate3d(0, 125%, 0)";
        }

        const ctaEl = ctaRefs.current[idx];
        if (ctaEl) {
          if (isCurrent) {
            const rightClip = (1 - ctaP) * 100;
            ctaEl.style.opacity = ctaP > 0.02 ? "1" : "0";
            ctaEl.style.clipPath =
              rightClip > 0.2
                ? `inset(0 ${rightClip.toFixed(2)}% 0 0 round 999px)`
                : "none";
          } else {
            ctaEl.style.opacity = "0";
            ctaEl.style.clipPath = "inset(0 100% 0 0 round 999px)";
          }
        }
      }

      // Section 3 stats glass card
      if (statsCardRef.current) {
        if (st.active === 2) {
          const statsP = st.reduced
            ? 1
            : easeOutCubic(segmentProgress(t, cardStart + 0.14, 0.72));
          const statsBlur = (1 - statsP) * 8 * m.u;
          statsCardRef.current.style.opacity = statsP.toFixed(3);
          statsCardRef.current.style.filter =
            statsBlur > 0.15 ? `blur(${statsBlur.toFixed(2)}px)` : "none";
          statsCardRef.current.style.transform = `translate3d(0, ${((1 - statsP) * 12 * m.u).toFixed(1)}px, 0)`;
        } else {
          statsCardRef.current.style.opacity = "0";
          statsCardRef.current.style.filter = "none";
        }
      }

      // Section 3 live animated SVG waves
      if (st.active === 2) {
        const wavePhase = st.reduced ? 0.6 : st.globalTime * 1.45;
        if (wave1PathRef.current) {
          wave1PathRef.current.setAttribute("d", buildSineWavePath(wavePhase));
        }
        if (wave2PathRef.current) {
          wave2PathRef.current.setAttribute(
            "d",
            buildPeakWavePath(st.reduced ? 0.4 : st.globalTime * 1.25)
          );
        }
      }

      // 5. Render Three.js scene
      if (renderer) {
        renderer.render(scene, camera);
      }
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      bookGeo.dispose();
      cardsGeo.dispose();
      treeGeo.dispose();
      threadGeo.dispose();
      for (const mat of materials) {
        mat.dispose();
      }
      threadMat.dispose();
      pushTex.dispose();
      renderer?.dispose();
    };
  }, []);

  const { u, tall, short } = metrics;
  const stageRadius = Math.round((tall ? 28 : 44) * u);

  // Readable clamped type & control sizes (text >= 11px, buttons >= 24px)
  const navWordmarkPx = Math.max(20, 34 * u);
  const navLinkPx = Math.max(12, 19 * u);
  const navPillHeight = Math.max(30, 44 * u);
  const navMenuW = Math.max(32, 45 * u);
  const navMenuH = Math.max(30, 44 * u);

  const headlinePx = Math.max(tall ? 34 : 44, (tall ? 56 : 92) * u);
  const tagPx = Math.max(11, (tall ? 13 : 16) * u);
  const ctaPx = Math.max(12, (tall ? 14 : 17) * u);
  const ctaHeight = Math.max(32, (tall ? 42 : 52) * u);

  const cardTitlePx = Math.max(13, (tall ? 16 : 21) * u);
  const cardBodyPx = Math.max(11, (tall ? 12 : 15.5) * u);
  const captionPx = Math.max(11, 13.5 * u);
  const playBtnSize = Math.max(28, 38 * u);

  const glassCardStyle: React.CSSProperties = {
    backgroundColor: "rgba(255, 250, 242, 0.30)",
    border: "1px solid rgba(255, 255, 255, 0.45)",
    borderRadius: `${Math.round((tall ? 18 : 25) * u)}px`,
  };

  // Pin light editorial tokens locally so AralinLogo always renders crisp warm ink on white stage
  const lightThemePin = {
    "--u": `${u}px`,
    "--surface": "#ffffff",
    "--border-strong": "#d2cbb9",
    "--ink": "#1c1917",
    "--accent": "#b84a27",
  } as React.CSSProperties;

  const renderPlayPauseButton = () => (
    <button
      type="button"
      onClick={() => setIsPlaying((prev) => !prev)}
      aria-label={isPlaying ? "Pause automatic tour" : "Play automatic tour"}
      aria-pressed={isPlaying}
      style={{
        width: `${playBtnSize}px`,
        height: `${playBtnSize}px`,
      }}
      className="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#1C1917] text-[#FAF8F3] transition-transform duration-200 hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B84A27]"
    >
      {isPlaying ? (
        <svg
          width={Math.max(10, 12 * u)}
          height={Math.max(10, 12 * u)}
          viewBox="0 0 12 12"
          fill="currentColor"
          aria-hidden="true"
        >
          <rect x="2" y="1.5" width="2.8" height="9" rx="1" />
          <rect x="7.2" y="1.5" width="2.8" height="9" rx="1" />
        </svg>
      ) : (
        <svg
          width={Math.max(10, 12 * u)}
          height={Math.max(10, 12 * u)}
          viewBox="0 0 12 12"
          fill="currentColor"
          aria-hidden="true"
          className="translate-x-[1px]"
        >
          <path d="M2.5 1.8C2.5 1.25 3.1 0.92 3.57 1.2L10.2 5.2C10.65 5.47 10.65 6.13 10.2 6.4L3.57 10.4C3.1 10.68 2.5 10.35 2.5 9.8V1.8Z" />
        </svg>
      )}
    </button>
  );

  return (
    <div
      style={lightThemePin}
      className="fixed inset-0 z-50 overflow-hidden overscroll-none touch-none bg-white text-[#1C1917] select-none"
    >
      {/* Stage inset 3px inside every window edge */}
      <div
        ref={stageRef}
        style={{
          background:
            "linear-gradient(118deg, #EDE6DA 0%, #E0D5C5 28%, #CBBBA6 62%, #B6A28B 100%)",
        }}
        className="fixed inset-[3px] overflow-hidden"
      >
        {/* Live Three.js Particle Canvas */}
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full"
        />

        {/* Dynamic White Three-Step Stepped Corner Block SVG */}
        <svg
          aria-hidden="true"
          viewBox={`0 0 ${metrics.w} ${metrics.h}`}
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 z-10 h-full w-full"
        >
          <path ref={steppedPathRef} fill="#FFFFFF" />
        </svg>

        {/* ============================================================== */}
        {/*  SECTION 1 — SUMMARIES (Block bottom-right, Book left)         */}
        {/* ============================================================== */}
        <section
          aria-label="Summaries"
          aria-hidden={activeSection !== 0}
          inert={activeSection !== 0}
          className={`absolute inset-0 z-20 ${
            activeSection === 0 ? "pointer-events-auto" : "pointer-events-none"
          }`}
        >
          {/* Preview card + caption (hidden on short viewports) */}
          {!short && (
            <div
              ref={(el) => {
                previewRefs.current[0] = el;
              }}
              style={
                tall
                  ? {
                      left: `${16 * u}px`,
                      top: `${76 * u}px`,
                      width: `${Math.min(metrics.w - 32 * u, 252 * u)}px`,
                    }
                  : {
                      right: `${38 * u}px`,
                      top: `${108 * u}px`,
                      width: `${346 * u}px`,
                    }
              }
              className="absolute will-change-transform"
            >
              <div
                style={{
                  borderRadius: `${Math.round((tall ? 18 : 27) * u)}px`,
                  height: tall ? `${112 * u}px` : `${197 * u}px`,
                  background:
                    "linear-gradient(145deg, rgba(255,253,248,0.88) 0%, rgba(245,237,225,0.74) 100%)",
                  border: "1px solid rgba(255,255,255,0.68)",
                  padding: `${Math.max(10, (tall ? 12 : 18) * u)}px`,
                }}
                className="relative flex flex-col justify-between overflow-hidden shadow-[0_14px_34px_-22px_rgba(28,25,23,0.28)]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span
                      style={{ fontSize: `${Math.max(11, 11.5 * u)}px` }}
                      className="inline-flex items-center gap-1.5 font-mono uppercase tracking-[0.08em] text-[#7A6A5B]"
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-[#B84A27]" />
                      Lesson summary
                    </span>
                    <p
                      style={{ fontSize: `${Math.max(12, (tall ? 13 : 16) * u)}px` }}
                      className="mt-1 truncate font-display font-medium text-[#1C1917]"
                    >
                      Oxidative phosphorylation
                    </p>
                  </div>
                  {renderPlayPauseButton()}
                </div>

                <div className="space-y-1.5">
                  <p
                    style={{ fontSize: `${Math.max(11, (tall ? 11 : 13.5) * u)}px` }}
                    className="line-clamp-2 leading-snug text-[#4F4942]"
                  >
                    Protons return through ATP synthase to phosphorylate ADP into usable ATP.{" "}
                    <span
                      style={{ fontSize: `${Math.max(11, 11 * u)}px` }}
                      className="inline-block rounded-md bg-[#B84A27]/12 px-1.5 py-0.5 font-mono font-semibold text-[#B84A27]"
                    >
                      [s2]
                    </span>
                  </p>
                  {!tall && (
                    <div className="flex items-center gap-2 pt-1">
                      <span className="h-1.5 w-16 rounded-full bg-[#1C1917]/15" />
                      <span className="h-1.5 w-10 rounded-full bg-[#B84A27]/35" />
                      <span
                        style={{ fontSize: `${Math.max(11, 11 * u)}px` }}
                        className="ml-auto font-mono text-[#6F6255]"
                      >
                        A4 PDF ready
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {!tall && (
                <p
                  style={{
                    fontSize: `${captionPx}px`,
                    marginTop: `${10 * u}px`,
                  }}
                  className="text-right font-medium text-[#4F4942]"
                >
                  Verified in one click
                </p>
              )}
            </div>
          )}

          {/* Glass info card (no backdrop-filter blur) */}
          <div
            ref={(el) => {
              cardRefs.current[0] = el;
            }}
            style={{
              ...glassCardStyle,
              ...(tall
                ? {
                    left: `${16 * u}px`,
                    top: `${200 * u}px`,
                    width: `${Math.min(metrics.w - 32 * u, 252 * u)}px`,
                    padding: `${Math.max(10, 12 * u)}px ${Math.max(12, 14 * u)}px`,
                  }
                : {
                    right: `${24 * u}px`,
                    top: short ? `${96 * u}px` : `${354 * u}px`,
                    width: `${371 * u}px`,
                    padding: `${Math.max(14, 22 * u)}px ${Math.max(16, 24 * u)}px`,
                  }),
            }}
            className="absolute will-change-transform"
          >
            <h3
              style={{ fontSize: `${cardTitlePx}px` }}
              className="font-semibold tracking-[-0.02em] text-[#1C1917]"
            >
              Verified notes
            </h3>
            <p
              style={{
                fontSize: `${cardBodyPx}px`,
                marginTop: `${Math.max(4, 8 * u)}px`,
              }}
              className="leading-snug text-[#4F4942]"
            >
              Citation-linked takeaways from PDFs &amp; notes.
            </p>
            <p
              style={{
                fontSize: `${cardBodyPx}px`,
                marginTop: `${Math.max(3, 5 * u)}px`,
              }}
              className="leading-snug text-[#4F4942]"
            >
              Download clean summary PDFs in one click.
            </p>
          </div>

          {/* Stepped corner block foreground (bottom-right) */}
          <span
            ref={(el) => {
              tagRefs.current[0] = el;
            }}
            style={{
              right: `${(tall ? 20 : 38) * u}px`,
              bottom: `${(tall ? 236 : 296) * u}px`,
              fontSize: `${tagPx}px`,
              padding: `${Math.max(4, 6 * u)}px ${Math.max(10, 16 * u)}px`,
              borderWidth: "1.5px",
            }}
            className="absolute inline-flex items-center rounded-full border-[#1C1917] font-medium tracking-[-0.01em] text-[#1C1917]"
          >
            Summaries
          </span>

          <h1
            style={{
              right: `${(tall ? 20 : 38) * u}px`,
              bottom: `${(tall ? 102 : 36) * u}px`,
              fontSize: `${headlinePx}px`,
              lineHeight: 0.95,
              letterSpacing: "-0.05em",
            }}
            className="absolute text-right font-display font-normal text-[#1C1917]"
          >
            <span className="block overflow-hidden pb-[0.06em]">
              <span
                ref={(el) => {
                  line1Refs.current[0] = el;
                }}
                className="block will-change-transform"
              >
                Read less,
              </span>
            </span>
            <span className="block overflow-hidden pb-[0.08em]">
              <span
                ref={(el) => {
                  line2Refs.current[0] = el;
                }}
                className="block will-change-transform"
              >
                grasp more.
              </span>
            </span>
          </h1>

          <div
            ref={(el) => {
              ctaRefs.current[0] = el;
            }}
            style={
              tall
                ? {
                    right: `${20 * u}px`,
                    bottom: `${22 * u}px`,
                  }
                : {
                    right: `${574 * u}px`,
                    bottom: `${34 * u}px`,
                  }
            }
            className="absolute"
          >
            <Link
              href="/new"
              style={{
                height: `${ctaHeight}px`,
                fontSize: `${ctaPx}px`,
                paddingLeft: `${Math.max(16, 26 * u)}px`,
                paddingRight: `${Math.max(16, 26 * u)}px`,
              }}
              className="inline-flex items-center justify-center whitespace-nowrap rounded-full bg-[#B84A27] font-medium text-[#FAF8F3] transition-colors duration-250 hover:bg-[#1C1917] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1C1917]"
            >
              Create lesson
            </Link>
          </div>
        </section>

        {/* ============================================================== */}
        {/*  SECTION 2 — FLASHCARDS (Mirrored: block bottom-left, right)   */}
        {/* ============================================================== */}
        <section
          aria-label="Flashcards"
          aria-hidden={activeSection !== 1}
          inert={activeSection !== 1}
          className={`absolute inset-0 z-20 ${
            activeSection === 1 ? "pointer-events-auto" : "pointer-events-none"
          }`}
        >
          {/* Preview card + caption (left side) */}
          {!short && (
            <div
              ref={(el) => {
                previewRefs.current[1] = el;
              }}
              style={
                tall
                  ? {
                      right: `${16 * u}px`,
                      top: `${76 * u}px`,
                      width: `${Math.min(metrics.w - 32 * u, 252 * u)}px`,
                    }
                  : {
                      left: `${38 * u}px`,
                      top: `${108 * u}px`,
                      width: `${346 * u}px`,
                    }
              }
              className="absolute will-change-transform"
            >
              <div
                style={{
                  borderRadius: `${Math.round((tall ? 18 : 27) * u)}px`,
                  height: tall ? `${112 * u}px` : `${197 * u}px`,
                  background:
                    "linear-gradient(145deg, rgba(255,253,248,0.88) 0%, rgba(245,237,225,0.74) 100%)",
                  border: "1px solid rgba(255,255,255,0.68)",
                  padding: `${Math.max(10, (tall ? 12 : 18) * u)}px`,
                }}
                className="relative flex flex-col justify-between overflow-hidden shadow-[0_14px_34px_-22px_rgba(28,25,23,0.28)]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span
                      style={{ fontSize: `${Math.max(11, 11.5 * u)}px` }}
                      className="inline-flex items-center gap-1.5 font-mono uppercase tracking-[0.08em] text-[#7A6A5B]"
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-[#1C1917]" />
                      Front / Back
                    </span>
                    <p
                      style={{ fontSize: `${Math.max(12, (tall ? 13 : 16) * u)}px` }}
                      className="mt-1 truncate font-display font-medium text-[#1C1917]"
                    >
                      What powers ATP synthase?
                    </p>
                  </div>
                  {renderPlayPauseButton()}
                </div>

                <div className="border-t border-[#1C1917]/10 pt-2">
                  <p
                    style={{ fontSize: `${Math.max(11, (tall ? 11 : 13.5) * u)}px` }}
                    className="line-clamp-2 leading-snug text-[#4F4942]"
                  >
                    The electrochemical proton gradient flowing back across the inner membrane.
                  </p>
                  {!tall && (
                    <div className="mt-2 flex items-center gap-1.5">
                      {(["Again", "Hard", "Good", "Easy"] as const).map(
                        (label, i) => (
                          <span
                            key={label}
                            style={{ fontSize: `${Math.max(11, 11 * u)}px` }}
                            className={`rounded-full px-2 py-0.5 font-medium ${
                              i === 2
                                ? "bg-[#B84A27] text-[#FAF8F3]"
                                : "bg-[#1C1917]/8 text-[#4F4942]"
                            }`}
                          >
                            {label}
                          </span>
                        )
                      )}
                    </div>
                  )}
                </div>
              </div>

              {!tall && (
                <p
                  style={{
                    fontSize: `${captionPx}px`,
                    marginTop: `${10 * u}px`,
                  }}
                  className="text-left font-medium text-[#4F4942]"
                >
                  Resurfaced before you forget
                </p>
              )}
            </div>
          )}

          {/* Glass info card (left side) */}
          <div
            ref={(el) => {
              cardRefs.current[1] = el;
            }}
            style={{
              ...glassCardStyle,
              ...(tall
                ? {
                    right: `${16 * u}px`,
                    top: `${200 * u}px`,
                    width: `${Math.min(metrics.w - 32 * u, 252 * u)}px`,
                    padding: `${Math.max(10, 12 * u)}px ${Math.max(12, 14 * u)}px`,
                  }
                : {
                    left: `${24 * u}px`,
                    top: short ? `${96 * u}px` : `${354 * u}px`,
                    width: `${371 * u}px`,
                    padding: `${Math.max(14, 22 * u)}px ${Math.max(16, 24 * u)}px`,
                  }),
            }}
            className="absolute will-change-transform"
          >
            <h3
              style={{ fontSize: `${cardTitlePx}px` }}
              className="font-semibold tracking-[-0.02em] text-[#1C1917]"
            >
              Timed Flashcards
            </h3>
            <p
              style={{
                fontSize: `${cardBodyPx}px`,
                marginTop: `${Math.max(4, 8 * u)}px`,
              }}
              className="leading-snug text-[#4F4942]"
            >
              Spaced repetition timed to your memory.
            </p>
            <p
              style={{
                fontSize: `${cardBodyPx}px`,
                marginTop: `${Math.max(3, 5 * u)}px`,
              }}
              className="leading-snug text-[#4F4942]"
            >
              Saved locally in your browser, ready offline.
            </p>
          </div>

          {/* Stepped corner block foreground (mirrored bottom-left) */}
          <span
            ref={(el) => {
              tagRefs.current[1] = el;
            }}
            style={{
              left: `${(tall ? 20 : 38) * u}px`,
              bottom: `${(tall ? 236 : 296) * u}px`,
              fontSize: `${tagPx}px`,
              padding: `${Math.max(4, 6 * u)}px ${Math.max(10, 16 * u)}px`,
              borderWidth: "1.5px",
            }}
            className="absolute inline-flex items-center rounded-full border-[#1C1917] font-medium tracking-[-0.01em] text-[#1C1917]"
          >
            Active recall
          </span>

          <h2
            style={{
              left: `${(tall ? 20 : 38) * u}px`,
              bottom: `${(tall ? 102 : 36) * u}px`,
              fontSize: `${headlinePx}px`,
              lineHeight: 0.95,
              letterSpacing: "-0.05em",
            }}
            className="absolute text-left font-display font-normal text-[#1C1917]"
          >
            <span className="block overflow-hidden pb-[0.06em]">
              <span
                ref={(el) => {
                  line1Refs.current[1] = el;
                }}
                className="block will-change-transform"
              >
                Flip fast,
              </span>
            </span>
            <span className="block overflow-hidden pb-[0.08em]">
              <span
                ref={(el) => {
                  line2Refs.current[1] = el;
                }}
                className="block will-change-transform"
              >
                retain long.
              </span>
            </span>
          </h2>

          <div
            ref={(el) => {
              ctaRefs.current[1] = el;
            }}
            style={
              tall
                ? {
                    left: `${20 * u}px`,
                    bottom: `${22 * u}px`,
                  }
                : {
                    left: `${574 * u}px`,
                    bottom: `${34 * u}px`,
                  }
            }
            className="absolute"
          >
            <Link
              href="/dashboard"
              style={{
                height: `${ctaHeight}px`,
                fontSize: `${ctaPx}px`,
                paddingLeft: `${Math.max(16, 26 * u)}px`,
                paddingRight: `${Math.max(16, 26 * u)}px`,
              }}
              className="inline-flex items-center justify-center whitespace-nowrap rounded-full bg-[#B84A27] font-medium text-[#FAF8F3] transition-colors duration-250 hover:bg-[#1C1917] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1C1917]"
            >
              Open library
            </Link>
          </div>
        </section>

        {/* ============================================================== */}
        {/*  SECTION 3 — QUIZZES & MASTERY (Block bottom-right, Tree left) */}
        {/* ============================================================== */}
        <section
          aria-label="Quizzes and Mastery"
          aria-hidden={activeSection !== 2}
          inert={activeSection !== 2}
          className={`absolute inset-0 z-20 ${
            activeSection === 2 ? "pointer-events-auto" : "pointer-events-none"
          }`}
        >
          {/* Glass signals card ("Study rhythm") with live SVG waves */}
          {!short && (
            <div
              ref={(el) => {
                previewRefs.current[2] = el;
              }}
              style={{
                ...glassCardStyle,
                ...(tall
                  ? {
                      left: `${16 * u}px`,
                      top: `${76 * u}px`,
                      width: `${Math.min(metrics.w - 32 * u, 260 * u)}px`,
                      padding: `${Math.max(10, 12 * u)}px ${Math.max(12, 14 * u)}px`,
                    }
                  : {
                      right: `${24 * u}px`,
                      top: `${108 * u}px`,
                      width: `${371 * u}px`,
                      padding: `${Math.max(14, 20 * u)}px ${Math.max(16, 24 * u)}px`,
                    }),
              }}
              className="absolute will-change-transform"
            >
              <div className="flex items-center gap-2">
                <span
                  style={{
                    width: `${Math.max(6, 7.5 * u)}px`,
                    height: `${Math.max(6, 7.5 * u)}px`,
                  }}
                  className="inline-block rounded-full bg-[#B84A27]"
                />
                <h3
                  style={{ fontSize: `${Math.max(12, (tall ? 14 : 17) * u)}px` }}
                  className="font-semibold tracking-[-0.02em] text-[#1C1917]"
                >
                  Study rhythm
                </h3>
              </div>

              <div
                style={{
                  marginTop: `${Math.max(8, 12 * u)}px`,
                  gap: `${Math.max(6, 10 * u)}px`,
                }}
                className="flex flex-col"
              >
                {/* Row 1: 92% target recall */}
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div
                      style={{ fontSize: `${Math.max(16, (tall ? 19 : 26) * u)}px` }}
                      className="font-display font-medium leading-none tracking-[-0.03em] text-[#1C1917] tabular-nums"
                    >
                      92%
                    </div>
                    <div
                      style={{ fontSize: `${Math.max(11, 12.5 * u)}px` }}
                      className="mt-1 text-[#4F4942]"
                    >
                      target recall
                    </div>
                  </div>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 150 44"
                    style={{
                      width: `${(tall ? 105 : 150) * u}px`,
                      height: `${(tall ? 32 : 44) * u}px`,
                    }}
                    className="shrink-0 overflow-visible"
                  >
                    <path
                      ref={wave1PathRef}
                      d={buildSineWavePath(0.6)}
                      fill="none"
                      stroke="#1C1917"
                      strokeWidth="1.9"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>

                {/* Row 2: 4 min per lesson */}
                <div className="flex items-center justify-between gap-2 border-t border-white/35 pt-2">
                  <div className="min-w-0">
                    <div
                      style={{ fontSize: `${Math.max(16, (tall ? 19 : 26) * u)}px` }}
                      className="font-display font-medium leading-none tracking-[-0.03em] text-[#1C1917] tabular-nums"
                    >
                      4 min
                    </div>
                    <div
                      style={{ fontSize: `${Math.max(11, 12.5 * u)}px` }}
                      className="mt-1 text-[#4F4942]"
                    >
                      per lesson
                    </div>
                  </div>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 150 44"
                    style={{
                      width: `${(tall ? 105 : 150) * u}px`,
                      height: `${(tall ? 32 : 44) * u}px`,
                    }}
                    className="shrink-0 overflow-visible"
                  >
                    <path
                      ref={wave2PathRef}
                      d={buildPeakWavePath(0.4)}
                      fill="none"
                      stroke="#B84A27"
                      strokeWidth="1.9"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>
              </div>
            </div>
          )}

          {/* Glass info card ("Honest practice") */}
          <div
            ref={(el) => {
              cardRefs.current[2] = el;
            }}
            style={{
              ...glassCardStyle,
              ...(tall
                ? {
                    left: `${16 * u}px`,
                    top: `${238 * u}px`,
                    width: `${Math.min(metrics.w - 32 * u, 260 * u)}px`,
                    padding: `${Math.max(10, 12 * u)}px ${Math.max(12, 14 * u)}px`,
                  }
                : {
                    right: `${24 * u}px`,
                    top: short ? `${96 * u}px` : `${330 * u}px`,
                    width: `${371 * u}px`,
                    padding: `${Math.max(14, 22 * u)}px ${Math.max(16, 24 * u)}px`,
                  }),
            }}
            className="absolute will-change-transform"
          >
            <h3
              style={{ fontSize: `${cardTitlePx}px` }}
              className="font-semibold tracking-[-0.02em] text-[#1C1917]"
            >
              Honest practice
            </h3>
            <p
              style={{
                fontSize: `${cardBodyPx}px`,
                marginTop: `${Math.max(4, 8 * u)}px`,
              }}
              className="leading-snug text-[#4F4942]"
            >
              Instant explanations for every answer.
            </p>
            <p
              style={{
                fontSize: `${cardBodyPx}px`,
                marginTop: `${Math.max(3, 5 * u)}px`,
              }}
              className="leading-snug text-[#4F4942]"
            >
              Short answers checked against key points.
            </p>
          </div>

          {/* Glass stats card (bottom-left on wide; hidden on tall & short) */}
          {!tall && !short && (
            <div
              ref={statsCardRef}
              style={{
                ...glassCardStyle,
                left: `${38 * u}px`,
                bottom: `${43 * u}px`,
                width: `${372 * u}px`,
                padding: `${16 * u}px ${20 * u}px`,
              }}
              className="absolute grid grid-cols-3 divide-x divide-white/40 text-center will-change-transform"
            >
              <div className="px-1">
                <div
                  style={{ fontSize: `${Math.max(18, 26 * u)}px` }}
                  className="font-display font-medium leading-none text-[#1C1917]"
                >
                  3
                </div>
                <div
                  style={{ fontSize: `${Math.max(11, 12.5 * u)}px` }}
                  className="mt-1.5 text-[#4F4942]"
                >
                  AI modes
                </div>
              </div>
              <div className="px-1">
                <div
                  style={{ fontSize: `${Math.max(18, 26 * u)}px` }}
                  className="font-display font-medium leading-none text-[#1C1917]"
                >
                  2
                </div>
                <div
                  style={{ fontSize: `${Math.max(11, 12.5 * u)}px` }}
                  className="mt-1.5 text-[#4F4942]"
                >
                  EN &amp; FIL
                </div>
              </div>
              <div className="px-1">
                <div
                  style={{ fontSize: `${Math.max(18, 26 * u)}px` }}
                  className="font-display font-medium leading-none text-[#1C1917]"
                >
                  PDF
                </div>
                <div
                  style={{ fontSize: `${Math.max(11, 12.5 * u)}px` }}
                  className="mt-1.5 text-[#4F4942]"
                >
                  study book
                </div>
              </div>
            </div>
          )}

          {/* Stepped corner block foreground (bottom-right) */}
          <span
            ref={(el) => {
              tagRefs.current[2] = el;
            }}
            style={{
              right: `${(tall ? 20 : 38) * u}px`,
              bottom: `${(tall ? 236 : 296) * u}px`,
              fontSize: `${tagPx}px`,
              padding: `${Math.max(4, 6 * u)}px ${Math.max(10, 16 * u)}px`,
              borderWidth: "1.5px",
            }}
            className="absolute inline-flex items-center rounded-full border-[#1C1917] font-medium tracking-[-0.01em] text-[#1C1917]"
          >
            Quizzes &amp; PDF
          </span>

          <h2
            style={{
              right: `${(tall ? 20 : 38) * u}px`,
              bottom: `${(tall ? 102 : 36) * u}px`,
              fontSize: `${headlinePx}px`,
              lineHeight: 0.95,
              letterSpacing: "-0.05em",
            }}
            className="absolute text-right font-display font-normal text-[#1C1917]"
          >
            <span className="block overflow-hidden pb-[0.06em]">
              <span
                ref={(el) => {
                  line1Refs.current[2] = el;
                }}
                className="block will-change-transform"
              >
                Test today,
              </span>
            </span>
            <span className="block overflow-hidden pb-[0.08em]">
              <span
                ref={(el) => {
                  line2Refs.current[2] = el;
                }}
                className="block will-change-transform"
              >
                ace tomorrow.
              </span>
            </span>
          </h2>

          <div
            ref={(el) => {
              ctaRefs.current[2] = el;
            }}
            style={
              tall
                ? {
                    right: `${20 * u}px`,
                    bottom: `${22 * u}px`,
                  }
                : {
                    right: `${574 * u}px`,
                    bottom: `${34 * u}px`,
                  }
            }
            className="absolute"
          >
            <Link
              href="/new"
              style={{
                height: `${ctaHeight}px`,
                fontSize: `${ctaPx}px`,
                paddingLeft: `${Math.max(16, 26 * u)}px`,
                paddingRight: `${Math.max(16, 26 * u)}px`,
              }}
              className="inline-flex items-center justify-center whitespace-nowrap rounded-full bg-[#B84A27] font-medium text-[#FAF8F3] transition-colors duration-250 hover:bg-[#1C1917] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1C1917]"
            >
              New lesson
            </Link>
          </div>
        </section>

        {/* Rounded white stage frame overlay: sits above canvas & sections, below nav, zero hairline */}
        <div
          aria-hidden="true"
          style={{
            borderRadius: `${stageRadius}px`,
            boxShadow: "0 0 0 9999px #FFFFFF",
          }}
          className="pointer-events-none absolute inset-0 z-30"
        />

        {/* ============================================================== */}
        {/*  FIXED NAVIGATION BAR (above stage frame overlay)              */}
        {/* ============================================================== */}
        <nav
          ref={navRef}
          aria-label="Landing navigation"
          style={{
            top: `${Math.max(14, (tall ? 18 : 26) * u)}px`,
            left: `${Math.max(16, (tall ? 18 : 34) * u)}px`,
            right: `${Math.max(16, (tall ? 18 : 34) * u)}px`,
          }}
          className="absolute z-40 flex items-center justify-between"
        >
          {/* Left Wordmark */}
          <button
            type="button"
            onClick={() => navigateToSection(0)}
            className="inline-flex cursor-pointer items-center gap-2.5 rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#B84A27]"
            aria-label="Aralin home"
          >
            <AralinLogo showWordmark={false} size={tall ? "sm" : "md"} />
            <span
              style={{
                fontSize: `${navWordmarkPx}px`,
                fontWeight: 500,
                letterSpacing: "-0.04em",
              }}
              className="font-display leading-none text-[#1C1917]"
            >
              Aralin
            </span>
          </button>

          {/* Centered Section Links (Wide / Short only) */}
          {!tall && (
            <div
              style={{ gap: `${48 * u}px` }}
              className="absolute left-1/2 flex -translate-x-1/2 items-center"
            >
              {SECTION_LABELS.map((label, idx) => {
                const isActive = activeSection === idx;
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => navigateToSection(idx as SectionIndex)}
                    aria-current={isActive ? "step" : undefined}
                    style={{ fontSize: `${navLinkPx}px` }}
                    className={`cursor-pointer font-medium tracking-[-0.015em] text-[#1C1917] transition-opacity duration-200 hover:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#B84A27] ${
                      isActive ? "opacity-100" : "opacity-75"
                    }`}
                  >
                    <span className="relative">
                      {label}
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className="absolute -bottom-1.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-[#B84A27]"
                        />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Top-right Pill + Round Menu Button */}
          <div
            ref={menuContainerRef}
            className="relative flex items-center gap-2"
          >
            <Link
              href="/dashboard"
              style={{
                height: `${navPillHeight}px`,
                fontSize: `${Math.max(12, (tall ? 13 : 15.5) * u)}px`,
                paddingLeft: `${Math.max(14, (tall ? 16 : 22) * u)}px`,
                paddingRight: `${Math.max(14, (tall ? 16 : 22) * u)}px`,
              }}
              className="inline-flex items-center justify-center whitespace-nowrap rounded-full bg-white font-medium text-[#1C1917] transition-colors duration-250 hover:bg-[#1C1917] hover:text-[#FAF8F3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B84A27]"
            >
              Open library
            </Link>

            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              aria-label="Open section menu"
              style={{
                width: `${navMenuW}px`,
                height: `${navMenuH}px`,
              }}
              className="inline-flex cursor-pointer flex-col items-center justify-center gap-[5px] rounded-full bg-white text-[#1C1917] transition-colors duration-250 hover:bg-[#1C1917] hover:text-[#FAF8F3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B84A27]"
            >
              <span className="block h-[2px] w-[16px] rounded-full bg-current" />
              <span className="block h-[2px] w-[13px] -translate-x-[2px] rounded-full bg-current" />
            </button>

            {/* Dropdown Menu (230px, radius 20px, 8px padding, fade + drop 8px in 0.25s) */}
            <div
              role="menu"
              aria-hidden={!menuOpen}
              className={`absolute right-0 top-[calc(100%+10px)] w-[230px] rounded-[20px] bg-white p-[8px] shadow-[0_20px_48px_-14px_rgba(28,25,23,0.22)] transition-all duration-250 ${
                menuOpen
                  ? "pointer-events-auto translate-y-0 opacity-100"
                  : "pointer-events-none -translate-y-[8px] opacity-0"
              }`}
            >
              <div className="flex flex-col gap-0.5">
                {SECTION_LABELS.map((label, idx) => {
                  const isActive = activeSection === idx;
                  return (
                    <button
                      key={label}
                      type="button"
                      role="menuitem"
                      tabIndex={menuOpen ? 0 : -1}
                      onClick={() => navigateToSection(idx as SectionIndex)}
                      className={`flex w-full cursor-pointer items-center justify-between rounded-[13px] px-3.5 py-2.5 text-left text-[14px] font-medium text-[#1C1917] transition-colors ${
                        isActive ? "bg-[#F2EEE6]" : "hover:bg-[#F2EEE6]/60"
                      }`}
                    >
                      <span>{label}</span>
                      <span className="font-mono text-[11px] text-[#7A6A5B]">
                        0{idx + 1}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="my-1.5 border-t border-[#E6DFD3]" />

              <div className="flex flex-col gap-0.5">
                <Link
                  href="/new"
                  role="menuitem"
                  tabIndex={menuOpen ? 0 : -1}
                  className="flex items-center justify-between rounded-[13px] px-3.5 py-2.5 text-[14px] font-medium text-[#B84A27] transition-colors hover:bg-[#F2EEE6]/70"
                >
                  <span>New lesson</span>
                  <span aria-hidden="true">→</span>
                </Link>
                <Link
                  href="/dashboard"
                  role="menuitem"
                  tabIndex={menuOpen ? 0 : -1}
                  className="flex items-center justify-between rounded-[13px] px-3.5 py-2.5 text-[14px] font-medium text-[#1C1917] transition-colors hover:bg-[#F2EEE6]/70"
                >
                  <span>Open library</span>
                  <span aria-hidden="true">→</span>
                </Link>
              </div>
            </div>
          </div>
        </nav>

        {/* Subtle section progress indicator dots on tall mobile for instant orientation */}
        {tall && (
          <div
            aria-hidden="true"
            style={{
              left: `${18 * u}px`,
              bottom: `${305 * u}px`,
            }}
            className="pointer-events-none absolute z-20 flex flex-col gap-1.5"
          >
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className={`block w-1.5 rounded-full transition-all duration-300 ${
                  activeSection === i
                    ? "h-5 bg-[#B84A27]"
                    : "h-1.5 bg-[#1C1917]/25"
                }`}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
