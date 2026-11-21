/**
 * dancer.js: an original shadow-play dancer for the screens, baked into a sprite strip.
 *
 * A figure with a fox mask (the studio's own motif) and a long scarf dances a two-second loop:
 * a bounce on every step, a swaying body, arms that wave in turn, a scarf that trails behind.
 * The dance is worked out from a few sine waves and drawn as a solid silhouette, frame by frame,
 * into one long image while the loading screen shows. On the page it is only played back
 * (css/sides.css steps through the strip), so no drawing happens while you scroll.
 *
 *   bakeDancer(colour) -> Promise<{ url, frames }>
 */
export const FRAMES = 40;              // frames in the loop (2 s at 20 fps)
const FW = 200, FH = 300;              // one frame, in pixels

// a point at distance len from p, in direction ang (0 = straight down, positive = towards +x)
const at = (p, ang, len) => ({ x: p.x + Math.sin(ang) * len, y: p.y + Math.cos(ang) * len });

function drawFrame(ctx, t, ox) {
  const a = t * Math.PI * 2;
  const step = Math.sin(a);                                   // which leg carries the weight
  const hip = { x: ox + 100 + step * 6, y: 196 - Math.abs(Math.sin(a)) * 8 };   // dips on each step
  const lean = step * 0.2;
  const chest = at(hip, Math.PI + lean, 64);
  const neck = at(chest, Math.PI + lean * 1.3, 14);
  const head = at(neck, Math.PI + lean * 1.5, 17);

  const line = (pts, w) => { ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y); pts.slice(1).forEach(p => ctx.lineTo(p.x, p.y)); ctx.stroke(); };

  // scarf: a ribbon from the neck, trailing and rippling behind the turn of the body
  const scarf = [neck];
  for (let i = 1; i <= 9; i++) scarf.push({ x: neck.x - i * 8.5 - step * i * 1.2, y: neck.y + i * 3 + Math.sin(a * 2 - i * 0.8) * (2 + i * 0.9) });
  scarf.forEach((p, i) => { if (i) line([scarf[i - 1], p], 11 - i); });

  // legs: the feet step in turn on the ground line (the free foot lifts and moves), and the knees
  // follow from where hip and foot are (two-bone reach, knees bend forward)
  const GROUND = 286, THIGH = 50, SHIN = 48;
  [1, -1].forEach(side => {
    const s = Math.sin(a + (side > 0 ? 0 : Math.PI));
    const foot = { x: ox + 100 + side * 16 + s * 14, y: GROUND - Math.max(0, s) * 22 };
    const dx = foot.x - hip.x, dy = foot.y - hip.y, d = Math.min(Math.hypot(dx, dy), THIGH + SHIN - 0.5);
    const base = Math.atan2(dx, dy);                                  // hip to foot, 0 = straight down
    const bend = Math.acos((THIGH * THIGH + d * d - SHIN * SHIN) / (2 * THIGH * d));
    const knee = at(hip, base + bend, THIGH);                         // knee pushed forward (+x)
    const end = at(knee, Math.atan2(foot.x - knee.x, foot.y - knee.y), SHIN);
    line([hip, knee], 19); line([knee, end], 15);
    line([end, { x: end.x + 11, y: end.y + 1 }], 9);                  // foot, toes forward
  });
  // body and arms: one arm waves high while the other swings low, then they swap
  line([hip, chest], 32);
  [1, -1].forEach(side => {
    const s = Math.sin(a + (side > 0 ? 0 : Math.PI));
    const upper = Math.PI - side * (0.9 + s * 0.85);
    const elbow = at(chest, upper, 38);
    const hand = at(elbow, upper - side * (0.5 + Math.sin(a * 2 + side) * 0.6), 34);
    line([chest, elbow], 14); line([elbow, hand], 12);
  });
  line([chest, neck], 14);

  // head with the fox mask: round face, two pointed ears, a short snout to one side
  ctx.beginPath(); ctx.arc(head.x, head.y, 16, 0, Math.PI * 2); ctx.fill();
  const tilt = lean * 1.5;
  [[-1, 0.42], [1, 0.42]].forEach(([side, spread]) => {
    const base1 = at(head, Math.PI + tilt + side * (spread + 0.55), 15), base2 = at(head, Math.PI + tilt + side * (spread - 0.35), 15);
    const tip = at(head, Math.PI + tilt + side * spread, 34);
    ctx.beginPath(); ctx.moveTo(base1.x, base1.y); ctx.lineTo(tip.x, tip.y); ctx.lineTo(base2.x, base2.y); ctx.closePath(); ctx.fill();
  });
  const snout = at(head, Math.PI / 2 + tilt + 0.25, 22);
  line([head, snout], 13);
}

export function bakeDancer(colour) {
  return new Promise((resolve, reject) => {
    const c = document.createElement('canvas');
    c.width = FW * FRAMES; c.height = FH;
    const ctx = c.getContext('2d');
    ctx.fillStyle = ctx.strokeStyle = colour;
    ctx.lineCap = ctx.lineJoin = 'round';
    for (let f = 0; f < FRAMES; f++) drawFrame(ctx, f / FRAMES, f * FW);
    c.toBlob(b => (b ? resolve({ url: URL.createObjectURL(b), frames: FRAMES }) : reject(new Error('dancer bake failed'))), 'image/png');
  });
}
