// Spell areas on the grid, using the 5e rule that a square is affected when its centre is inside the shape.
export const CONE_HALF = Math.atan(0.5); // a 5e cone is as wide as it is long

/** Squares whose centre is inside a closed shape (used to reveal or hide fog). */
export function cellsInPolygon(map, pts) {
  const cells = [];
  if (!pts || pts.length < 3) return cells;
  for (let y = 0; y < map.h; y++)
    for (let x = 0; x < map.w; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      let inside = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const a = pts[i];
        const b = pts[j];
        if (a.y > py !== b.y > py && px < ((b.x - a.x) * (py - a.y)) / (b.y - a.y) + a.x) inside = !inside;
      }
      if (inside) cells.push(y * map.w + x);
    }
  return cells;
}

/** Shape of a spell template and the squares it covers (a square counts when its centre is inside). */
export function templateGeom(d, map) {
  const a = d.a;
  const dx = d.b.x - a.x;
  const dy = d.b.y - a.y;
  const ang = Math.atan2(dy, dx);
  let len;
  let box = null;
  if (d.kind === 'square') {
    len = Math.max(1, Math.round(Math.max(Math.abs(dx), Math.abs(dy))));
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) len = 0;
    box = { x: dx < 0 ? a.x - len : a.x, y: dy < 0 ? a.y - len : a.y, w: len, h: len };
  } else len = Math.round(Math.hypot(dx, dy));
  const cells = [];
  if (len >= 1) {
    const x0 = Math.max(0, Math.floor(a.x - len - 1));
    const y0 = Math.max(0, Math.floor(a.y - len - 1));
    const x1 = Math.min(map.w - 1, Math.ceil(a.x + len + 1));
    const y1 = Math.min(map.h - 1, Math.ceil(a.y + len + 1));
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const cx = x + 0.5 - a.x;
        const cy = y + 0.5 - a.y;
        let inside = false;
        if (d.kind === 'circle') inside = Math.hypot(cx, cy) <= len;
        else if (d.kind === 'cone') {
          const dist = Math.hypot(cx, cy);
          let da = Math.abs(Math.atan2(cy, cx) - ang);
          if (da > Math.PI) da = 2 * Math.PI - da;
          inside = dist <= len && da <= CONE_HALF + 1e-6;
        } else if (d.kind === 'line') {
          const along = cx * Math.cos(ang) + cy * Math.sin(ang);
          const across = Math.abs(-cx * Math.sin(ang) + cy * Math.cos(ang));
          inside = along >= 0 && along <= len && across <= 0.5;
        } else if (d.kind === 'square') inside = x + 0.5 > box.x && x + 0.5 < box.x + box.w && y + 0.5 > box.y && y + 0.5 < box.y + box.h;
        if (inside) cells.push(y * map.w + x);
      }
  }
  return { kind: d.kind, a, len, ang, box, cells };
}

