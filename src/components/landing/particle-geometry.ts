import * as THREE from "three";

/**
 * Deterministic fast PRNG (Mulberry32) so particle silhouettes render identically offline
 * with zero external asset fetches.
 */
function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * Shared attribute bundle for a particle object normalized in [-0.5, 0.5] x [-0.5, 0.5]
 * local object space (y pointing DOWN to match screen space neatly when mapped in shader).
 *
 * Attributes:
 * - position: (nx, ny, 0) normalized object coordinates
 * - aTone: brightness 0..1 mapped to the 6-stop warm archival ramp
 * - aFormOrder: 0..1 forming sequence (top-down for Obj 1 & 2, bottom-up for Obj 3)
 * - aLeaveOrder: 0..1 leaving sequence (edges/tips first -> 0, core last -> 1)
 * - aMeta: (grainSizeScale 0..1, looseDriftPx, phase 0..6.28, pushMult 0.3..1.6)
 * - aSeed: (randA, randB, sparkleGate, isRim)
 */
export function buildBookParticleGeometry(
  count: number
): THREE.BufferGeometry {
  const rand = createSeededRng(189601);
  const positions = new Float32Array(count * 3);
  const aTone = new Float32Array(count);
  const aFormOrder = new Float32Array(count);
  const aLeaveOrder = new Float32Array(count);
  const aMeta = new Float32Array(count * 4);
  const aSeed = new Float32Array(count * 4);

  for (let i = 0; i < count; i++) {
    const pick = rand();
    let nx = 0;
    let ny = 0;
    let tone = 0.5;
    let rimScore = 0;

    if (pick < 0.78) {
      // Main sculpted open-book left & right curved pages
      const side = rand() < 0.5 ? -1 : 1;
      // Bias slightly denser near spine and rims for crisp architectural silhouette
      const rawU = rand();
      const u = rawU < 0.14 ? Math.pow(rand(), 2.2) : rawU > 0.88 ? 1 - Math.pow(rand(), 2.2) : rawU;
      const v = rand(); // 0 = top edge of page, 1 = bottom edge

      // Perspective page width tapers slightly at top
      const topTaper = 0.89 + 0.11 * v;
      const pageHalfWidth = 0.435 * topTaper;
      const xLocal = side * (0.012 + u * pageHalfWidth);

      // Gentle upward arch of open pages dipping into the central spine crease
      const pageArch = -Math.sin(u * Math.PI) * 0.068 + Math.pow(u, 1.8) * 0.018;
      const spineDip = Math.exp(-u * 9.5) * 0.048;
      const yTop = -0.34 + pageArch + spineDip;
      const yBottom = 0.25 + pageArch * 0.92 + spineDip * 1.15;
      const yLocal = yTop + v * (yBottom - yTop);

      nx = xLocal;
      ny = yLocal;

      // Shading: deep espresso in central spine crease, subtle horizontal text bands, frosted rims
      const spineShadow = Math.exp(-u * 7.2) * 0.62;
      const rightLightBoost = side > 0 ? 0.14 : -0.05;
      const archHighlight = Math.sin(u * Math.PI) * 0.22;
      const textLinePattern =
        u > 0.14 && u < 0.86 && v > 0.12 && v < 0.86
          ? Math.sin(v * 76) > 0.45
            ? -0.14
            : 0.04
          : 0;
      const edgeRim =
        Math.max(
          Math.exp(-(1 - u) * 18),
          Math.exp(-v * 20),
          Math.exp(-(1 - v) * 20)
        ) * 0.32;

      tone = clamp01(
        0.54 +
          rightLightBoost +
          archHighlight -
          spineShadow +
          textLinePattern +
          edgeRim +
          (rand() - 0.5) * 0.12
      );

      rimScore = Math.max(
        1 - Math.min(u, 1 - u) * 6,
        1 - Math.min(v, 1 - v) * 6
      );
      rimScore = clamp01(rimScore);
    } else if (pick < 0.93) {
      // Fanned bottom sheet edges & hard cover bevel beneath the open pages
      const side = rand() < 0.5 ? -1 : 1;
      const u = rand();
      const layer = Math.floor(rand() * 7) / 6; // 7 fanned page sheets
      const pageHalfWidth = 0.452 - layer * 0.015;
      const xLocal = side * (0.008 + u * pageHalfWidth);
      const pageArch = -Math.sin(u * Math.PI) * 0.062;
      const spineDip = Math.exp(-u * 9.0) * 0.055;
      const yBase = 0.25 + pageArch + spineDip;
      const yLocal = yBase + layer * 0.088 + (rand() - 0.5) * 0.006;

      nx = xLocal;
      ny = yLocal;
      // Alternating dark sheet valleys and bright sheet edges
      const sheetStripe = Math.sin(layer * Math.PI * 10) * 0.16;
      tone = clamp01(
        0.24 + (1 - layer) * 0.34 + sheetStripe + (side > 0 ? 0.08 : -0.04)
      );
      rimScore = layer > 0.65 || u > 0.9 ? 0.9 : 0.35;
    } else {
      // Spine core + subtle arched bookmark ribbon at bottom center
      const isRibbon = rand() < 0.35;
      if (isRibbon) {
        const t = rand();
        nx = 0.018 + Math.sin(t * Math.PI * 1.4) * 0.028 + (rand() - 0.5) * 0.022;
        ny = 0.27 + t * 0.16;
        tone = clamp01(0.42 + (1 - t) * 0.18 + (rand() - 0.5) * 0.1);
        rimScore = 0.85;
      } else {
        const v = rand();
        nx = (rand() - 0.5) * 0.036;
        ny = -0.29 + v * 0.64;
        tone = clamp01(0.06 + Math.abs(nx) * 6 + (rand() - 0.5) * 0.08);
        rimScore = v < 0.08 || v > 0.92 ? 0.7 : 0.15;
      }
    }

    const loose = rimScore > 0.55 && rand() < 0.24 ? 1 : rand() < 0.07 ? 1 : 0;
    const driftPx = loose ? 2 + 34 * Math.pow(rand(), 2.2) : 0.8;

    positions[i * 3] = nx;
    positions[i * 3 + 1] = ny;
    positions[i * 3 + 2] = 0;

    aTone[i] = tone;
    // Top-down forming
    aFormOrder[i] = clamp01((ny + 0.44) / 0.9 + (rand() - 0.5) * 0.06);
    // Edges peel first when leaving (0 at rim -> 1 at center spine)
    const distFromCenter = Math.hypot(nx / 0.46, (ny + 0.02) / 0.42);
    aLeaveOrder[i] = clamp01(1 - distFromCenter * 0.88 + (rand() - 0.5) * 0.12);

    aMeta[i * 4] = rand();
    aMeta[i * 4 + 1] = driftPx;
    aMeta[i * 4 + 2] = rand() * Math.PI * 2;
    aMeta[i * 4 + 3] = 0.3 + rand() * 1.3;

    aSeed[i * 4] = rand();
    aSeed[i * 4 + 1] = rand();
    aSeed[i * 4 + 2] = rand() < 0.015 ? 1 : 0;
    aSeed[i * 4 + 3] = loose;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("aTone", new THREE.BufferAttribute(aTone, 1));
  geo.setAttribute("aFormOrder", new THREE.BufferAttribute(aFormOrder, 1));
  geo.setAttribute("aLeaveOrder", new THREE.BufferAttribute(aLeaveOrder, 1));
  geo.setAttribute("aMeta", new THREE.BufferAttribute(aMeta, 4));
  geo.setAttribute("aSeed", new THREE.BufferAttribute(aSeed, 4));
  return geo;
}

/**
 * Object 2 (Flashcards): Fanned stack of 6 layered, slightly rotated rounded index cards
 * with printed prompt lines rendered via grain density and tonal depth.
 */
export function buildCardsParticleGeometry(
  count: number
): THREE.BufferGeometry {
  const rand = createSeededRng(202602);
  const positions = new Float32Array(count * 3);
  const aTone = new Float32Array(count);
  const aFormOrder = new Float32Array(count);
  const aLeaveOrder = new Float32Array(count);
  const aMeta = new Float32Array(count * 4);
  const aSeed = new Float32Array(count * 4);

  const cards = [
    { cx: -0.105, cy: 0.06, rot: -0.34, w: 0.48, h: 0.31, baseTone: 0.24, weight: 0.11 },
    { cx: -0.065, cy: 0.035, rot: -0.22, w: 0.49, h: 0.315, baseTone: 0.34, weight: 0.13 },
    { cx: -0.025, cy: 0.012, rot: -0.11, w: 0.50, h: 0.32, baseTone: 0.46, weight: 0.15 },
    { cx: 0.015, cy: -0.012, rot: -0.02, w: 0.51, h: 0.325, baseTone: 0.58, weight: 0.17 },
    { cx: 0.052, cy: -0.032, rot: 0.08, w: 0.515, h: 0.33, baseTone: 0.70, weight: 0.19 },
    { cx: 0.082, cy: -0.052, rot: 0.17, w: 0.52, h: 0.335, baseTone: 0.82, weight: 0.25 },
  ];

  // Cumulative card pick weights
  const cumWeights: number[] = [];
  let acc = 0;
  for (const c of cards) {
    acc += c.weight;
    cumWeights.push(acc);
  }

  for (let i = 0; i < count; i++) {
    const p = rand() * acc;
    let cIdx = cards.length - 1;
    for (let k = 0; k < cumWeights.length; k++) {
      if (p <= cumWeights[k]) {
        cIdx = k;
        break;
      }
    }
    const card = cards[cIdx];
    const hw = card.w * 0.5;
    const hh = card.h * 0.5;
    const cornerR = 0.044;

    // Sample rounded rectangle point (with higher density near edges and ruled prompt lines)
    let lx = 0;
    let ly = 0;
    let isEdge = false;

    const mode = rand();
    if (mode < 0.22) {
      // Perimeter rim grain for razor-crisp card outlines
      isEdge = true;
      const sidePick = rand();
      if (sidePick < 0.5) {
        lx = (rand() * 2 - 1) * (hw - cornerR * 0.35);
        ly = (rand() < 0.5 ? -1 : 1) * (hh - rand() * 0.012);
      } else {
        lx = (rand() < 0.5 ? -1 : 1) * (hw - rand() * 0.012);
        ly = (rand() * 2 - 1) * (hh - cornerR * 0.35);
      }
    } else if (cIdx === cards.length - 1 && mode < 0.42) {
      // Printed prompt lines + top-left tag badge on the frontmost card
      const lineIdx = Math.floor(rand() * 5);
      if (lineIdx === 0) {
        // Tag badge top-left
        lx = -hw + 0.055 + rand() * 0.11;
        ly = -hh + 0.048 + (rand() - 0.5) * 0.018;
      } else {
        // Horizontal ruled prompt bars
        const barWidth = lineIdx === 4 ? 0.21 : 0.34;
        lx = -hw + 0.055 + rand() * barWidth;
        ly = -hh + 0.115 + (lineIdx - 1) * 0.045 + (rand() - 0.5) * 0.008;
      }
    } else {
      // Interior surface point rejected outside rounded corners
      for (let attempt = 0; attempt < 6; attempt++) {
        const tx = (rand() * 2 - 1) * hw;
        const ty = (rand() * 2 - 1) * hh;
        const dx = Math.max(0, Math.abs(tx) - (hw - cornerR));
        const dy = Math.max(0, Math.abs(ty) - (hh - cornerR));
        if (dx * dx + dy * dy <= cornerR * cornerR) {
          lx = tx;
          ly = ty;
          break;
        }
      }
    }

    // Rotate into world object space
    const cosR = Math.cos(card.rot);
    const sinR = Math.sin(card.rot);
    const nx = card.cx + lx * cosR - ly * sinR;
    const ny = card.cy + lx * sinR + ly * cosR;

    // Tone: layered depth + drop shadow on cards underneath + crisp dark ink lines on front card + bright rim
    const isInkLine =
      cIdx === cards.length - 1 && mode >= 0.22 && mode < 0.42;
    const gradient = ((lx / hw) * 0.5 + 0.5) * 0.14 - ((ly / hh) * 0.5 + 0.5) * 0.1;
    let tone = card.baseTone + gradient + (rand() - 0.5) * 0.1;
    if (isEdge) {
      tone = cIdx >= cards.length - 2 ? 0.92 + rand() * 0.08 : 0.12 + cIdx * 0.1;
    }
    if (isInkLine) {
      tone = 0.08 + rand() * 0.16;
    }
    // Subtle dark cast shadow near left-lower overlap on deeper cards
    if (cIdx < cards.length - 1 && lx > -0.05 && ly < 0.05) {
      tone -= 0.18;
    }
    tone = clamp01(tone);

    const loose =
      (isEdge && rand() < 0.28) || (!isEdge && rand() < 0.05) ? 1 : 0;
    const driftPx = loose ? 2 + 34 * Math.pow(rand(), 2.2) : 0.8;

    positions[i * 3] = nx;
    positions[i * 3 + 1] = ny;
    positions[i * 3 + 2] = 0;

    aTone[i] = tone;
    // Top-down forming
    aFormOrder[i] = clamp01((ny + 0.42) / 0.84 + (rand() - 0.5) * 0.06);
    // Outer card corners peel first
    const dist = Math.hypot(nx / 0.45, ny / 0.36);
    aLeaveOrder[i] = clamp01(1 - dist * 0.85 + (rand() - 0.5) * 0.12);

    aMeta[i * 4] = rand();
    aMeta[i * 4 + 1] = driftPx;
    aMeta[i * 4 + 2] = rand() * Math.PI * 2;
    aMeta[i * 4 + 3] = 0.3 + rand() * 1.3;

    aSeed[i * 4] = rand();
    aSeed[i * 4 + 1] = rand();
    aSeed[i * 4 + 2] = rand() < 0.015 ? 1 : 0;
    aSeed[i * 4 + 3] = loose;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("aTone", new THREE.BufferAttribute(aTone, 1));
  geo.setAttribute("aFormOrder", new THREE.BufferAttribute(aFormOrder, 1));
  geo.setAttribute("aLeaveOrder", new THREE.BufferAttribute(aLeaveOrder, 1));
  geo.setAttribute("aMeta", new THREE.BufferAttribute(aMeta, 4));
  geo.setAttribute("aSeed", new THREE.BufferAttribute(aSeed, 4));
  return geo;
}

/**
 * Object 3 (Quizzes & Mastery): Sculpted branching knowledge tree / filament crown
 * growing organically bottom-up from a slender base stem.
 */
interface BranchSeg {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  w0: number;
  w1: number;
  depth: number;
  weight: number;
}

export function buildTreeParticleGeometry(
  count: number
): THREE.BufferGeometry {
  const rand = createSeededRng(303603);

  // Build deterministic recursive branch skeleton (y goes UP toward -0.44 from stem base +0.44)
  const branches: BranchSeg[] = [];
  const tipClusters: Array<{ x: number; y: number; r: number }> = [];

  const grow = (
    x: number,
    y: number,
    angle: number,
    len: number,
    width: number,
    depth: number
  ) => {
    const x1 = x + Math.cos(angle) * len;
    const y1 = y + Math.sin(angle) * len;
    branches.push({
      x0: x,
      y0: y,
      x1,
      y1,
      w0: width,
      w1: width * 0.66,
      depth,
      weight: len * (width * 22 + 0.45),
    });

    if (depth >= 5) {
      tipClusters.push({ x: x1, y: y1, r: 0.048 + rand() * 0.045 });
      return;
    }

    const spread = depth === 0 ? 0.38 : 0.34 + rand() * 0.18;
    const childCount = depth === 0 ? 3 : depth === 1 ? 3 : 2;
    for (let c = 0; c < childCount; c++) {
      const frac = (c / (childCount - 1)) * 2 - 1;
      const nextAngle =
        angle + frac * spread + (rand() - 0.5) * 0.16;
      const nextLen = len * (0.68 + rand() * 0.16);
      grow(x1, y1, nextAngle, nextLen, width * 0.64, depth + 1);
    }
  };

  // Start stem at bottom center (0, 0.44), pointing straight up (-PI/2)
  grow(0, 0.44, -Math.PI / 2, 0.25, 0.022, 0);

  const cumBranches: number[] = [];
  let totalBranchW = 0;
  for (const b of branches) {
    totalBranchW += b.weight;
    cumBranches.push(totalBranchW);
  }

  const positions = new Float32Array(count * 3);
  const aTone = new Float32Array(count);
  const aFormOrder = new Float32Array(count);
  const aLeaveOrder = new Float32Array(count);
  const aMeta = new Float32Array(count * 4);
  const aSeed = new Float32Array(count * 4);

  for (let i = 0; i < count; i++) {
    let nx = 0;
    let ny = 0;
    let tone = 0.5;
    let rimness = 0;

    if (rand() < 0.58) {
      // Sample along branches & curved organic bark filaments
      const pick = rand() * totalBranchW;
      let bIdx = branches.length - 1;
      for (let k = 0; k < cumBranches.length; k++) {
        if (pick <= cumBranches[k]) {
          bIdx = k;
          break;
        }
      }
      const br = branches[bIdx];
      const t = rand();
      const dx = br.x1 - br.x0;
      const dy = br.y1 - br.y0;
      const segLen = Math.hypot(dx, dy) || 0.001;
      const perpX = -dy / segLen;
      const perpY = dx / segLen;

      // Subtle organic bend along each limb
      const curve = Math.sin(t * Math.PI) * 0.012 * (br.depth % 2 === 0 ? 1 : -1);
      const halfThick = br.w0 + (br.w1 - br.w0) * t;
      const offset = (rand() * 2 - 1) * halfThick;

      nx = br.x0 + dx * t + perpX * (offset + curve);
      ny = br.y0 + dy * t + perpY * (offset + curve);

      const radialNorm = Math.abs(offset) / (halfThick || 0.001);
      // Darker core trunk, brighter luminous upper limbs
      tone = clamp01(
        0.08 +
          (br.depth / 5) * 0.58 +
          radialNorm * 0.22 +
          (rand() - 0.5) * 0.1
      );
      rimness = br.depth >= 4 ? 0.85 : radialNorm > 0.72 ? 0.65 : 0.15;
    } else {
      // Luminous crown filament clusters / leaf-like knowledge nodes around outer tips
      const cluster = tipClusters[Math.floor(rand() * tipClusters.length)];
      const angle = rand() * Math.PI * 2;
      const rad = cluster.r * Math.pow(rand(), 0.62);
      nx = cluster.x + Math.cos(angle) * rad * 1.18;
      ny = cluster.y + Math.sin(angle) * rad * 0.88;

      const edgeFrac = rad / (cluster.r || 0.01);
      // Bright airy highlights on the crown canopy
      tone = clamp01(
        0.54 +
          (0.44 - ny) * 0.35 +
          edgeFrac * 0.25 +
          (rand() - 0.5) * 0.18
      );
      rimness = edgeFrac > 0.58 ? 0.92 : 0.4;
    }

    const loose =
      (rimness > 0.6 && rand() < 0.25) || rand() < 0.06 ? 1 : 0;
    const driftPx = loose ? 2 + 34 * Math.pow(rand(), 2.2) : 0.8;

    positions[i * 3] = nx;
    positions[i * 3 + 1] = ny;
    positions[i * 3 + 2] = 0;

    aTone[i] = tone;
    // Bottom-up growth from base stem (ny = +0.44 -> order 0, ny = -0.45 -> order 1)
    aFormOrder[i] = clamp01((0.46 - ny) / 0.92 + (rand() - 0.5) * 0.05);
    // Outer canopy tips peel away first when leaving (0 at crown edge -> 1 at stem base)
    const distFromBase = Math.hypot(nx * 1.1, (0.44 - ny) * 0.95);
    aLeaveOrder[i] = clamp01(1 - distFromBase * 0.95 + (rand() - 0.5) * 0.1);

    aMeta[i * 4] = rand();
    aMeta[i * 4 + 1] = driftPx;
    aMeta[i * 4 + 2] = rand() * Math.PI * 2;
    aMeta[i * 4 + 3] = 0.3 + rand() * 1.3;

    aSeed[i * 4] = rand();
    aSeed[i * 4 + 1] = rand();
    aSeed[i * 4 + 2] = rand() < 0.015 ? 1 : 0;
    aSeed[i * 4 + 3] = loose;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("aTone", new THREE.BufferAttribute(aTone, 1));
  geo.setAttribute("aFormOrder", new THREE.BufferAttribute(aFormOrder, 1));
  geo.setAttribute("aLeaveOrder", new THREE.BufferAttribute(aLeaveOrder, 1));
  geo.setAttribute("aMeta", new THREE.BufferAttribute(aMeta, 4));
  geo.setAttribute("aSeed", new THREE.BufferAttribute(aSeed, 4));
  return geo;
}

/**
 * Forming thread for Object 3: 5,200 particles forming a thin 2.4u curved filament
 * descending from the top edge (27% width) down to the stem base of the tree.
 */
export function buildThreadParticleGeometry(
  count: number = 5200
): THREE.BufferGeometry {
  const rand = createSeededRng(404604);
  const positions = new Float32Array(count * 3);
  const aT = new Float32Array(count);
  const aSpread = new Float32Array(count * 3); // (perpOffset, tone, sizeScale)

  for (let i = 0; i < count; i++) {
    const t = rand();
    positions[i * 3] = t;
    positions[i * 3 + 1] = (rand() - 0.5) * 2;
    positions[i * 3 + 2] = rand();

    aT[i] = t;
    aSpread[i * 3] = (rand() - 0.5) * 2.4; // +/- 1.2u thickness around thread spine
    aSpread[i * 3 + 1] = clamp01(0.28 + t * 0.44 + (rand() - 0.5) * 0.22);
    aSpread[i * 3 + 2] = 0.8 + rand() * 0.9;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("aT", new THREE.BufferAttribute(aT, 1));
  geo.setAttribute("aSpread", new THREE.BufferAttribute(aSpread, 3));
  return geo;
}
