"""The learner's eyes: raw pixels in, plain measurements out.

Nothing here knows a word or a category. It only separates things from the
background and measures them, the way a newborn can see before it can name.
"""
import numpy as np

# Each sense and how many numbers it produces. "relation" and "compare" are
# measured between two things, in the order a sentence mentions them.
SENSES = {"color": 3, "kind": 10, "size": 1, "place": 2, "count": 1, "motion": 7}
PAIR_SENSES = {"relation": 2, "compare": 1}
STILL = [0.0] * SENSES["motion"]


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


def _around(part, y, x):
    """Is there something of this part nearly all around a spot?"""
    h, w = part.shape
    hits = 0
    for a in np.arange(8) * np.pi / 4:
        q = np.arange(1, h + w)
        ys, xs = np.round(y + np.sin(a) * q).astype(int), np.round(x + np.cos(a) * q).astype(int)
        ok = (ys >= 0) & (ys < h) & (xs >= 0) & (xs < w)
        hits += part[ys[ok], xs[ok]].any()
    return hits >= 7


def _belong(parts):
    """Eyes drawn inside a face are part of the face, not things of their own."""
    parts = sorted(parts, key=lambda p: -p.sum())
    spots = [[v.mean() for v in np.nonzero(p)] for p in parts]
    box = [[v.min() for v in np.nonzero(p)] + [v.max() for v in np.nonzero(p)] for p in parts]
    out, owner = list(parts), list(range(len(parts)))
    for i in range(len(parts)):
        for j in range(len(parts)):
            a, b = box[j], box[i]
            inside = a[0] <= b[0] and a[1] <= b[1] and a[2] >= b[2] and a[3] >= b[3]
            if i != j and inside and _around(parts[j], *spots[i]):
                owner[i] = j
                break
    for i in reversed(range(len(parts))):
        j = i
        for _ in parts:
            j = owner[j]
        if j != i:
            out[j] = out[j] | parts[i]
            out[i] = None
    return [p for p in out if p is not None]


def _main_color(pix):
    """The color most of it has. A red house with black lines is red."""
    if np.hypot(*pix.std(0)[1:]) < 6 and pix[:, 0].std() < 8:
        return pix.mean(0)
    bins = np.round(pix / [20, 25, 25]).astype(int)
    _, which, n = np.unique(bins, axis=0, return_inverse=True, return_counts=True)
    means = np.stack([np.bincount(which.ravel(), pix[:, k]) / n for k in range(3)], 1)
    top = means[n.argmax()]
    vivid = (np.hypot(means[:, 1], means[:, 2]) > 25) | (means[:, 0] > 93)
    if top[0] < 40 and np.hypot(top[1], top[2]) < 20 and (n * vivid).sum() > .12 * n.sum():
        top = means[(n * vivid).argmax()]       # black lines only say where it ends
    return pix[np.linalg.norm(pix - top, axis=1) < 25].mean(0)


def _inside(mask):
    """What a drawing closes in. Small gaps in its lines do not matter."""
    wall = np.pad(_shift_or(mask), 1)
    out = np.zeros_like(wall)
    out[0] = out[-1] = out[:, 0] = out[:, -1] = True
    while True:
        more = _shift_or(out) & ~wall
        if (more == out).all():
            break
        out = more
    return ~(_shift_or(out)[1:-1, 1:-1] | mask)


def _measure(lab, mask):
    h, w = mask.shape
    ys, xs = np.nonzero(mask)
    # A house drawn in lines is as much a house as a painted one: what the
    # lines close in counts too. Windows and eyes are too small for that.
    hollow = _inside(mask) if not mask.all() else ~mask
    share = hollow.sum() / (hollow.sum() + len(ys))
    solid = mask + hollow * np.clip((share - .3) / .12, 0, 1)
    sy, sx = np.nonzero(solid)
    weight = solid[sy, sx]
    area = weight.sum()
    cy, cx = np.average(sy, weights=weight), np.average(sx, weights=weight)
    inner = ~_shift_or(~mask) & mask
    if inner.sum() < 10:
        inner = mask
    pix = lab[inner]
    mean = _main_color(pix)

    # Outline: distance to the edge in every direction. Fourier magnitudes
    # ignore rotation, so a tilted square still looks like a square.
    r = np.hypot(ys - cy, xs - cx) + 0.5
    bins = ((np.arctan2(ys - cy, xs - cx) + np.pi) / (2 * np.pi) * 48).astype(int) % 48
    outline = np.zeros(48)
    np.maximum.at(outline, bins, r)
    edge = np.flatnonzero(outline)       # tiny things leave some directions empty
    rim = np.interp(np.arange(48), edge, outline[edge], period=48)
    waves = np.abs(np.fft.rfft(outline / outline.mean())) / 48
    fill = area / (np.pi * r.max() ** 2)
    ev = np.linalg.eigvalsh(np.cov(np.stack([sy, sx]), aweights=weight) + np.eye(2) * 0.1)
    # Inside: is it flat, patterned, multicoloured?
    gy, gx = np.gradient(lab[..., 0])
    texture = np.hypot(gy, gx)[inner].mean() / 5
    spread = pix.std(0)
    kind = [*(waves[2:7] * 14), fill * 4, np.sqrt(ev[0] / ev[1]) * 2,
            spread[0] / 15, np.hypot(spread[1], spread[2]) / 15, texture]
    if not mask.all():                   # black lines around it change little
        kind[7:] = [.5 * np.tanh(v / .5) for v in kind[7:]]
    return {
        "color": [mean[0] / 30, mean[1] / 40, mean[2] / 40],
        "kind": [float(k) for k in kind],
        "size": [float(np.log2(area / (h * w)))],
        "place": [(cx / w - 0.5) * 3, (cy / h - 0.5) * 3],
        "box": [xs.min() / w, ys.min() / h, (xs.max() + 1) / w, (ys.max() + 1) / h],
        "rim": rim / rim.mean(),
    }


def _turned(a, b):
    """Degrees the outline turned from a to b. Round things never seem to."""
    if min(a.std(), b.std()) < .06:
        return 0.0
    match = np.fft.irfft(np.conj(np.fft.rfft(a)) * np.fft.rfft(b), 48)
    near = np.arange(-5, 6)              # further than that, a star looks alike again
    i = near[match[near].argmax()]
    lo, mid, hi = match[i - 1], match[i], match[(i + 1) % 48]
    bend = lo - 2 * mid + hi
    return 7.5 * float(i + (.5 * (lo - hi) / bend if bend < 0 else 0))


def _motion(thing, frames):
    """Follow one thing through the frames and sum up how it moved."""
    track, now = [], thing
    for seen in frames:
        far = lambda m: (np.linalg.norm(np.subtract(m["color"], now["color"]))
                         + np.linalg.norm(np.subtract(m["place"], now["place"])))
        best = min(seen, key=far, default=None)
        if best is not None and far(best) < 1.2:
            now = best
            track.append(best)
    if len(track) < 3:
        return STILL
    # Where it is and how big, over the whole time and not just at the start.
    before = {s: thing[s] for s in ("place", "size")}
    for s in before:
        thing[s] = list(np.mean([m[s] for m in track], 0))
    xy = np.array([m["place"] for m in track]) / 3      # share of the picture
    net = xy[-1] - xy[0]
    # How far it went only to come back, and whether that was up or down.
    extra = np.maximum(np.abs(np.diff(xy, axis=0)).sum(0) - np.abs(net) - .02, 0)
    arch = xy[:, 1].mean() - xy[[0, -1], 1].mean()
    grown = track[-1]["size"][0] - track[0]["size"][0]
    turn = abs(sum(_turned(a["rim"], b["rim"]) for a, b in zip(track, track[1:])))
    soft = lambda v, full: float(2 * np.tanh(v / full))   # which way matters more than how far
    out = [soft(net[0], .12), soft(net[1], .12), soft(extra[0], .2), soft(extra[1], .2),
            soft(arch, .1), soft(grown, .8), soft(max(turn - 15, 0), 60)]
    if np.linalg.norm(out) < .5:        # it only seemed to move
        thing.update(before)
        return STILL
    return out


def _parts(rgb, least=.003):
    """Everything that stands out from a plain background, measured.
    Returns None for a busy picture."""
    lab = to_lab(rgb)
    h, w = lab.shape[:2]
    border = np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])
    ground = np.median(border, 0)
    if (np.linalg.norm(border - ground, axis=1) < 10).mean() <= 0.75:
        return None
    mask = np.linalg.norm(lab - ground, axis=2) > 10
    parts = _belong([p & mask for p in _components(_shift_or(mask))])
    parts = [p for p in parts if p.sum() > h * w * least]
    return [_measure(lab, p) for p in parts] if len(parts) <= 12 else None


def look(rgb, frames=None):
    """rgb: HxWx3 uint8. Returns a list of things; alike things are grouped
    and counted. A busy photo is seen as one single thing. frames: the same
    picture at later moments, if it moves (may be smaller)."""
    parts = _parts(rgb)
    if parts is None:
        parts, frames = [_measure(to_lab(rgb), np.ones(rgb.shape[:2], bool))], None
    later = [f for f in (_parts(f, .001) for f in frames or []) if f]
    for m in parts:
        m["motion"] = _motion(m, later) if later else STILL
    groups = []
    for m in parts:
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
                 for s in ("color", "kind", "size", "place", "motion")}
        thing["count"] = [float(min(len(g), 7))]
        thing["boxes"] = [[float(v) for v in m["box"]] for m in g]
        out.append(thing)
    out.sort(key=lambda t: -t["size"][0])
    return out[:5]


def between(a, b):
    d = np.subtract(a["place"], b["place"])
    return {"relation": d / (np.linalg.norm(d) + 1e-6),
            "compare": np.subtract(a["size"], b["size"])}
