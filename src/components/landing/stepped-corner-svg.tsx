/**
 * Computes the exact white three-step stepped corner block SVG path anchored to either
 * the bottom-right (Sections 1 & 3) or bottom-left (Section 2) edge of the stage.
 *
 * Strictly animates by multiplying step widths by progress `0 -> 1` and redrawing
 * every rounded outer corner, concave inner corner, and stage-edge fillet with
 * segment-clamped quadratic/arc rounding so zero self-intersections ever occur.
 */

export interface SteppedCornerParams {
  stageW: number;
  stageH: number;
  u: number;
  tall: boolean;
  side: "right" | "left";
  progress: number; // 0 to 1
}

interface Pt {
  x: number;
  y: number;
  r: number;
}

function buildRoundedPolygonPath(points: Pt[]): string {
  const n = points.length;
  if (n < 3) return "";

  const parts: string[] = [];

  for (let i = 0; i < n; i++) {
    const prev = points[(i - 1 + n) % n];
    const curr = points[i];
    const next = points[(i + 1) % n];

    const v1x = prev.x - curr.x;
    const v1y = prev.y - curr.y;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const len1 = Math.hypot(v1x, v1y);
    const len2 = Math.hypot(v2x, v2y);

    if (len1 < 0.001 || len2 < 0.001 || curr.r <= 0.05) {
      parts.push(
        i === 0
          ? `M ${curr.x.toFixed(2)} ${curr.y.toFixed(2)}`
          : `L ${curr.x.toFixed(2)} ${curr.y.toFixed(2)}`
      );
      continue;
    }

    const r = Math.min(curr.r, len1 * 0.48, len2 * 0.48);
    const p1x = curr.x + (v1x / len1) * r;
    const p1y = curr.y + (v1y / len1) * r;
    const p2x = curr.x + (v2x / len2) * r;
    const p2y = curr.y + (v2y / len2) * r;

    if (i === 0) {
      parts.push(`M ${p1x.toFixed(2)} ${p1y.toFixed(2)}`);
    } else {
      parts.push(`L ${p1x.toFixed(2)} ${p1y.toFixed(2)}`);
    }
    parts.push(
      `Q ${curr.x.toFixed(2)} ${curr.y.toFixed(2)} ${p2x.toFixed(2)} ${p2y.toFixed(2)}`
    );
  }

  parts.push("Z");
  return parts.join(" ");
}

export function buildSteppedCornerPath({
  stageW,
  stageH,
  u,
  tall,
  side,
  progress,
}: SteppedCornerParams): string {
  const p = Math.max(0, Math.min(1, progress));
  if (p <= 0.002 || stageW <= 0 || stageH <= 0) return "";

  const r = (tall ? 20 : 27) * u;

  // Step dimensions (width from side edge, height from bottom edge)
  const w1 = (tall ? 162 : 292) * u * p;
  const h1 = (tall ? 286 : 354) * u;
  const w2 = (tall ? 318 : 540) * u * p;
  const h2 = (tall ? 226 : 281) * u;
  const w3 = tall ? stageW * p : 789 * u * p;
  const h3 = (tall ? 90 : 119) * u;

  // Small overshoot beyond the outer edge (hidden by stage clip/white frame) so zero hairlines appear
  const pad = 4;

  // Define contour in "right-anchored" coordinates (side edge at x = stageW, bottom at y = stageH)
  // Includes smooth top-edge fillet curving into the side edge and bottom-edge fillet curving into the floor!
  const y1 = stageH - h1;
  const y2 = stageH - h2;
  const y3 = stageH - h3;

  // Right-side polygon traced clockwise from upper-right edge fillet down through the 3 steps
  const rightPts: Pt[] = [
    // Upper edge bleed off stage right
    { x: stageW + pad, y: Math.max(-pad, y1 - r), r: 0 },
    // Concave fillet meeting right stage wall into top of step 1
    { x: stageW, y: Math.max(0, y1 - r), r: 0 },
    { x: stageW, y: y1, r },
    // Step 1 top-left outer corner
    { x: Math.max(0, stageW - w1), y: y1, r },
    // Step 1->2 concave inner corner
    { x: Math.max(0, stageW - w1), y: y2, r },
    // Step 2 top-left outer corner
    { x: Math.max(0, stageW - w2), y: y2, r },
    // Step 2->3 concave inner corner
    { x: Math.max(0, stageW - w2), y: y3, r },
    // Step 3 top-left outer corner (full width on tall layouts)
    ...(tall && p > 0.995
      ? [
          { x: -pad, y: y3, r: 0 },
          { x: -pad, y: stageH + pad, r: 0 },
        ]
      : [
          { x: Math.max(0, stageW - w3), y: y3, r },
          // Concave fillet meeting bottom floor
          { x: Math.max(0, stageW - w3), y: stageH, r },
          { x: Math.max(-pad, stageW - w3 - r), y: stageH, r: 0 },
          { x: Math.max(-pad, stageW - w3 - r), y: stageH + pad, r: 0 },
        ]),
    // Bottom-right corner bleed
    { x: stageW + pad, y: stageH + pad, r: 0 },
  ];

  if (side === "right") {
    return buildRoundedPolygonPath(rightPts);
  }

  // Mirror horizontally across x = stageW / 2 for bottom-left (Section 2)
  const leftPts: Pt[] = rightPts.map((pt) => ({
    x: stageW - pt.x,
    y: pt.y,
    r: pt.r,
  }));

  return buildRoundedPolygonPath(leftPts);
}
