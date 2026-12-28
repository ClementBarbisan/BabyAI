// A small 3D force graph on a 2D canvas. No libraries.
"use strict";
const SENSE_COLOR = {color: "#ff8a73", kind: "#ffc933", size: "#7fd8be", place: "#8fb8ff",
  count: "#f3a6e0", relation: "#c5e86c", compare: "#e8c9a0", motion: "#6fd3f2", none: "#a79fc0"};
const LINK_COLOR = {"said together": "#ffffff", "used the same way": "#ffc933", "mean the same": "#7fd8be"};

function WordGraph(canvas, onPick) {
  const ctx = canvas.getContext("2d");
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const nodes = new Map();
  let links = [], shown = new Set(Object.keys(LINK_COLOR));
  let yaw = .5, pitch = .25, zoom = 1, heat = 0, picked = null, hover = null;
  let touched = false, W = 0, H = 0, dirty = true;

  function set(words, all) {
    const live = new Set();
    words.slice(0, 250).forEach((w, i) => {
      live.add(w.word);
      let n = nodes.get(w.word);
      if (!n) {
        // Start new words on a sphere so the layout can unfold evenly.
        const a = i * 2.4, z = 1 - 2 * ((i * .618) % 1), r = Math.sqrt(1 - z * z);
        n = {x: 90 * r * Math.cos(a), y: 90 * r * Math.sin(a), z: 90 * z, vx: 0, vy: 0, vz: 0};
        nodes.set(w.word, n);
      }
      Object.assign(n, {id: w.word, info: w, r: 5 + 3 * Math.log2(1 + w.heard)});
    });
    for (const id of nodes.keys()) if (!live.has(id)) nodes.delete(id);
    if (picked && !nodes.has(picked)) pick(null);
    links = all.filter(l => nodes.has(l.a) && nodes.has(l.b));
    heat = 1;
    dirty = true;
  }

  function step() {
    const ns = [...nodes.values()];
    for (let i = 0; i < ns.length; i++) {
      const a = ns[i];
      for (let j = i + 1; j < ns.length; j++) {
        const b = ns[j];
        const dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z;
        const f = 1400 / Math.pow(dx * dx + dy * dy + dz * dz + 60, 1.25) * heat * 3;
        a.vx += dx * f; a.vy += dy * f; a.vz += dz * f;
        b.vx -= dx * f; b.vy -= dy * f; b.vz -= dz * f;
      }
      a.vx -= a.x * .012 * heat; a.vy -= a.y * .012 * heat; a.vz -= a.z * .012 * heat;
    }
    for (const l of links) {
      if (!shown.has(l.kind)) continue;
      const a = nodes.get(l.a), b = nodes.get(l.b);
      const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.hypot(dx, dy, dz) + .1;
      const f = (d - 62) / d * .05 * (.4 + l.w) * heat;
      a.vx += dx * f; a.vy += dy * f; a.vz += dz * f;
      b.vx -= dx * f; b.vy -= dy * f; b.vz -= dz * f;
    }
    for (const n of ns) {
      const v = Math.hypot(n.vx, n.vy, n.vz), k = v > 12 ? 12 / v : 1;
      n.x += n.vx * k; n.y += n.vy * k; n.z += n.vz * k;
      n.vx *= .8; n.vy *= .8; n.vz *= .8;
    }
    heat = heat < .02 ? 0 : heat * .985;
  }

  function project() {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    let far = 90;
    for (const n of nodes.values()) far = Math.max(far, Math.hypot(n.x, n.y, n.z));
    const scale = Math.min(W, H) / 2 / (far + 30) * zoom * 1.05, eye = far * 3.2;
    for (const n of nodes.values()) {
      const x = n.x * cy + n.z * sy, z1 = n.z * cy - n.x * sy;
      const y = n.y * cp - z1 * sp, z = z1 * cp + n.y * sp;
      const p = eye / Math.max(eye + z, eye * .2);
      n.sx = W / 2 + x * scale * p; n.sy = H / 2 + y * scale * p;
      n.p = p; n.depth = z / far;
    }
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    project();
    const focus = hover || picked;
    const near = new Set([focus]);
    const visible = links.filter(l => shown.has(l.kind));
    if (focus) for (const l of visible) {
      if (l.a === focus) near.add(l.b);
      if (l.b === focus) near.add(l.a);
    }
    for (const l of visible) {
      const a = nodes.get(l.a), b = nodes.get(l.b);
      const on = !focus || l.a === focus || l.b === focus;
      ctx.globalAlpha = on ? (focus ? .9 : Math.max(.12, .42 - .25 * (a.depth + b.depth) / 2)) : .05;
      ctx.strokeStyle = LINK_COLOR[l.kind];
      ctx.lineWidth = (.6 + 2 * l.w) * (a.p + b.p) / 2;
      ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy); ctx.stroke();
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    for (const n of [...nodes.values()].sort((a, b) => b.depth - a.depth)) {
      const on = !focus || near.has(n.id);
      const r = n.r * n.p;
      ctx.globalAlpha = on ? Math.min(1, Math.max(.45, .85 - .4 * n.depth)) : .15;
      ctx.fillStyle = SENSE_COLOR[n.info.sense || "none"];
      ctx.beginPath(); ctx.arc(n.sx, n.sy, r, 0, 7); ctx.fill();
      if (n.id === picked) { ctx.strokeStyle = "#fff"; ctx.lineWidth = 3; ctx.stroke(); }
      ctx.font = `600 ${Math.max(13, 14 * n.p)}px "Segoe UI", system-ui, sans-serif`;
      ctx.fillStyle = "#fff";
      ctx.fillText(n.id, n.sx, n.sy + r + 2);
    }
    ctx.globalAlpha = 1;
  }

  function frame() {
    const idle = !touched && !still.matches && nodes.size > 1 && !hover && !picked;
    if (heat) step();
    if (idle) yaw += .0022;
    if (heat || idle || dirty) { dirty = false; draw(); }
    requestAnimationFrame(frame);
  }

  function at(e) {
    const box = canvas.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top;
    let best = null, dist = 1e9;
    for (const n of nodes.values()) {
      const d = Math.hypot(n.sx - x, n.sy - y);
      if (d < Math.max(16, n.r * n.p + 6) && d < dist) { best = n.id; dist = d; }
    }
    return best;
  }

  function pick(id) { picked = id; dirty = true; onPick(id, id ? neighbours(id) : []); }
  function neighbours(id) {
    return links.filter(l => l.a === id || l.b === id)
      .map(l => ({word: l.a === id ? l.b : l.a, kind: l.kind, w: l.w})).sort((a, b) => b.w - a.w);
  }
  function zoomBy(f) { zoom = Math.min(8, Math.max(.4, zoom * f)); touched = dirty = true; }

  const down = new Map();
  let moved = 0, pinch = 0;
  canvas.addEventListener("pointerdown", e => {
    canvas.setPointerCapture(e.pointerId);
    down.set(e.pointerId, [e.clientX, e.clientY]);
    moved = pinch = 0;
  });
  canvas.addEventListener("pointermove", e => {
    const last = down.get(e.pointerId);
    if (!last) {
      const h = at(e);
      if (h !== hover) { hover = h; dirty = true; canvas.style.cursor = h ? "pointer" : "grab"; }
      return;
    }
    const dx = e.clientX - last[0], dy = e.clientY - last[1];
    down.set(e.pointerId, [e.clientX, e.clientY]);
    moved += Math.abs(dx) + Math.abs(dy);
    if (down.size === 2) {
      const [a, b] = [...down.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch) zoomBy(d / pinch);
      pinch = d;
    } else {
      yaw -= dx * .008; pitch = Math.max(-1.5, Math.min(1.5, pitch + dy * .008));
      touched = dirty = true;
    }
  });
  const up = e => {
    if (down.delete(e.pointerId) && e.type === "pointerup" && moved < 6) pick(at(e));
  };
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("pointerleave", () => { if (hover) { hover = null; dirty = true; } });
  canvas.addEventListener("wheel", e => { e.preventDefault(); zoomBy(Math.exp(-e.deltaY * .0012)); }, {passive: false});
  canvas.addEventListener("keydown", e => {
    const turn = {ArrowLeft: [.12, 0], ArrowRight: [-.12, 0], ArrowUp: [0, -.12], ArrowDown: [0, .12]}[e.key];
    if (turn) { yaw += turn[0]; pitch = Math.max(-1.5, Math.min(1.5, pitch + turn[1])); touched = dirty = true; }
    else if (e.key === "+" || e.key === "=") zoomBy(1.15);
    else if (e.key === "-") zoomBy(1 / 1.15);
    else if (e.key === "Escape") pick(null);
    else return;
    e.preventDefault();
  });
  const size = new ResizeObserver(() => {
    const d = devicePixelRatio || 1;
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = W * d; canvas.height = H * d;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    dirty = true;
  });
  size.observe(canvas);
  requestAnimationFrame(frame);

  return {set, pick, has: id => nodes.has(id),
    show(kind, on) { on ? shown.add(kind) : shown.delete(kind); heat = Math.max(heat, .5); dirty = true; },
    reset() { yaw = .5; pitch = .25; zoom = 1; touched = false; pick(null); }};
}
