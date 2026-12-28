"""The learner's eyes: raw pixels in, plain measurements out.

Nothing here knows a word or a category. It only separates things from the
background and measures them, the way a newborn can see before it can name.
"""
import numpy as np

# Each sense and how many numbers it produces. "relation" and "compare" are
# measured between two things, in the order a sentence mentions them.
SENSES = {"color": 3, "kind": 10, "size": 1, "place": 2, "count": 1}
PAIR_SENSES = {"relation": 2, "compare": 1}


def to_lab(rgb):
    c = rgb.astype(float) / 255
    c = np.where(c > 0.04045, ((c + 0.055) / 1.055) ** 2.4, c / 12.92)
    m = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
    xyz = c @ m.T / np.array([0.9505, 1.0, 1.089])
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]),
                     200 * (f[..., 1] - f[..., 2])], -1)


def _shift_or(mask):
    p = np.pad(mask, 1)
    return p[1:-1, 1:-1] | p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:]


def _components(mask):
    h, w = mask.shape
    todo = mask.copy()
    found = []
    for sy, sx in zip(*np.nonzero(mask)):
        if not todo[sy, sx]:
            continue
        todo[sy, sx] = False
        stack, pixels = [(sy, sx)], []
        while stack:
            y, x = stack.pop()
            pixels.append((y, x))
            for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if 0 <= ny < h and 0 <= nx < w and todo[ny, nx]:
                    todo[ny, nx] = False
                    stack.append((ny, nx))
        part = np.zeros_like(mask)
        ys, xs = np.array(pixels).T
        part[ys, xs] = True
        found.append(part)
    return found


def _measure(lab, mask):
    h, w = mask.shape
    ys, xs = np.nonzero(mask)
    area = len(ys)
    cy, cx = ys.mean(), xs.mean()
    inner = ~_shift_or(~mask) & mask
    if inner.sum() < 10:
        inner = mask
    pix = lab[inner]
    mean = pix.mean(0)

    # Outline: distance to the edge in every direction. Fourier magnitudes
    # ignore rotation, so a tilted square still looks like a square.
    r = np.hypot(ys - cy, xs - cx) + 0.5
    bins = ((np.arctan2(ys - cy, xs - cx) + np.pi) / (2 * np.pi) * 48).astype(int) % 48
    outline = np.zeros(48)
    np.maximum.at(outline, bins, r)
    waves = np.abs(np.fft.rfft(outline / outline.mean())) / 48
    fill = area / (np.pi * r.max() ** 2)
    ev = np.linalg.eigvalsh(np.cov(np.stack([ys, xs])) + np.eye(2) * 0.1)
    # Inside: is it flat, patterned, multicoloured?
    gy, gx = np.gradient(lab[..., 0])
    texture = np.hypot(gy, gx)[inner].mean() / 5
    spread = pix.std(0)
    kind = [*(waves[2:7] * 14), fill * 4, np.sqrt(ev[0] / ev[1]) * 2,
            spread[0] / 15, np.hypot(spread[1], spread[2]) / 15, texture]
    return {
        "color": [mean[0] / 30, mean[1] / 40, mean[2] / 40],
        "kind": [float(k) for k in kind],
        "size": [float(np.log2(area / (h * w)))],
        "place": [(cx / w - 0.5) * 3, (cy / h - 0.5) * 3],
        "box": [xs.min() / w, ys.min() / h, (xs.max() + 1) / w, (ys.max() + 1) / h],
    }


def look(rgb):
    """rgb: HxWx3 uint8. Returns a list of things; alike things are grouped
    and counted. A busy photo is seen as one single thing."""
    lab = to_lab(rgb)
    h, w = lab.shape[:2]
    border = np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])
    ground = np.median(border, 0)
    plain = (np.linalg.norm(border - ground, axis=1) < 10).mean() > 0.75
    parts = []
    if plain:
        mask = np.linalg.norm(lab - ground, axis=2) > 10
        parts = [p & mask for p in _components(_shift_or(mask))]
        parts = [p for p in parts if p.sum() > h * w * 0.003]
    if not plain or len(parts) > 12:
        parts = [np.ones((h, w), bool)]
    groups = []
    for m in (_measure(lab, p) for p in parts):
        for g in groups:
            a = g[0]
            near = lambda s: np.linalg.norm(np.subtract(a[s], m[s]))
            if near("color") < 0.45 and near("kind") < 1.0 and near("size") < 0.8:
                g.append(m)
                break
        else:
            groups.append([m])
    out = []
    for g in groups:
        thing = {s: [float(v) for v in np.mean([m[s] for m in g], 0)]
                 for s in ("color", "kind", "size", "place")}
        thing["count"] = [float(min(len(g), 7))]
        thing["boxes"] = [[float(v) for v in m["box"]] for m in g]
        out.append(thing)
    out.sort(key=lambda t: -t["size"][0])
    return out[:5]


def between(a, b):
    d = np.subtract(a["place"], b["place"])
    return {"relation": d / (np.linalg.norm(d) + 1e-6),
            "compare": np.subtract(a["size"], b["size"])}
