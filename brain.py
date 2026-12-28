"""A learner that starts with no words, no grammar and no language.

It remembers what it saw together with what people said, and keeps asking of
every word: "does hearing this word help me predict what I see?" All meanings,
word order and answers are re-derived from those memories.
"""
import itertools
import json
import math
import os
import re
from collections import Counter, defaultdict

import numpy as np

from eyes import PAIR_SENSES, SENSES, between

ALL = {**SENSES, **PAIR_SENSES}
ANCHORS = ("color", "kind")   # the senses that tell one thing from another
FLOOR = {"color": .02, "kind": .03, "size": .05, "place": .05, "count": .02,
         "relation": .04, "compare": .05}
BLANK = "___"


def words_of(text):
    return re.findall(r"\w+(?:-\w+)*['’]?", text.lower())[:40]


class Brain:
    def __init__(self, path=None):
        self.path = path
        self.memories = []    # {words, things|None, weight, thumb}
        self.rejected = []    # {words, things}: "no, that's wrong"
        self.exchanges = []   # {q, things, a, weight}
        if path and os.path.exists(path):
            with open(path, encoding="utf-8") as f:
                d = json.load(f)
            self.memories, self.rejected, self.exchanges = (
                d["memories"], d["rejected"], d["exchanges"])
        self.learn()

    def save(self):
        if not self.path:
            return
        os.makedirs(os.path.dirname(self.path) or ".", exist_ok=True)
        tmp = self.path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump({"memories": self.memories, "rejected": self.rejected,
                       "exchanges": self.exchanges}, f)
        os.replace(tmp, self.path)

    # ---------------------------------------------------------- experiences
    def hear(self, text, things=None, weight=1.0, thumb=None, learn=True):
        words = words_of(text)
        if words:
            self.memories.append({"words": words, "things": things or None,
                                  "weight": weight, "thumb": thumb})
            if learn:
                self.learn()
        return words

    def reject(self, text, things):
        self.rejected.append({"words": words_of(text), "things": things})
        self.learn()

    def teach_answer(self, question, things, answer, weight=1.0):
        self.exchanges.append({"q": words_of(question), "things": things or None,
                               "a": words_of(answer), "weight": weight})

    # ------------------------------------------------------------- learning
    def learn(self):
        self.lexicon = {}     # word -> {sense, mean, var, n, score, strength}
        seen = [m for m in self.memories if m["things"]]
        self._background(seen)
        for step in range(6):
            evidence, rivals = self._gather(seen)
            contexts = self._contexts() if step else {}
            new = {}
            for w, by_sense in evidence.items():
                entry = self._meaning(w, by_sense, contexts, rivals[w])
                if entry:
                    new[w] = entry
            self.lexicon = new
            # Learning to learn: how loosely do words of each sense apply?
            for s in ALL:
                vs = [e["var"] for e in new.values() if e["sense"] == s and e["n"] >= 3]
                if len(vs) >= 2:
                    self.typical[s] = np.maximum(np.mean(vs, 0), FLOOR[s])
                    if s != "count":
                        self.grain[s] = self.typical[s]
            self._usual = {}
        self.by_sense = defaultdict(list)
        for w, e in self.lexicon.items():
            self.by_sense[e["sense"]].append(w)
        self._blame()
        self._grammar()

    def _background(self, seen):
        """What is usually in view, whatever is being said."""
        self.bg, self.common, self.typical, self.grain, self._usual = {}, {}, {}, {}, {}
        for s, d in ALL.items():
            if s in SENSES:
                x = np.array([t[s] for m in seen for t in m["things"]]).reshape(-1, d)
            else:
                x = np.array([between(a, b)[s] for m in seen
                              for a, b in itertools.permutations(m["things"], 2)]).reshape(-1, d)
            mean = x.mean(0) if len(x) else np.zeros(d)
            prior = .5 if s in ("relation", "kind") else 1.0
            var = (((x - mean) ** 2).sum(0) + 4 * prior) / (len(x) + 4)
            self.bg[s] = (mean, var)
            self.common[s] = x[::max(1, len(x) // 250)]
            self.typical[s] = np.maximum(var * .1, FLOOR[s])
            # Common sights are compared at the grain words use. Numbers are
            # exact, or every word said of single things would mean "one".
            self.grain[s] = np.full(d, FLOOR[s]) if s == "count" else self.typical[s]

    def _logp(self, x, mean, var, d):
        return (-.5 * ((x - mean) ** 2 / var + np.log(var))).sum(-1) * min(1, 3 / d)

    def usual(self, s, x):
        """Log chance of seeing x anyway. Common sights carry little news, so
        a word gets no credit for 'predicting' them."""
        key = (s, x.tobytes())
        if key not in self._usual:
            broad = self._logp(x, *self.bg[s], ALL[s]) + math.log(4)
            refs = self.common[s]
            near = self._logp(refs, x, self.grain[s], ALL[s]) if len(refs) else np.zeros(0)
            self._usual[key] = float(np.logaddexp.reduce(np.append(near, broad))
                                     - math.log(len(refs) + 4))
        return self._usual[key]

    def _gather(self, seen):
        """For each word: what was in view each time it was said, and which
        better-established words in the sentence already carry a meaning."""
        ev = defaultdict(lambda: defaultdict(list))
        rivals = defaultdict(lambda: [0, Counter()])
        for k, m in enumerate(seen):
            things, W, words = m["things"], m["weight"], m["words"]
            a = self.align(words, things) if self.lexicon and len(things) > 1 else None
            for i, w in enumerate(words):
                own = a["owner"][i] if a else None
                for g, t in enumerate(things):
                    # The rest of the sentence hints at which thing is meant.
                    p = 1 / len(things) if own is None else \
                        .85 if g == own else .15 / (len(things) - 1)
                    for s in SENSES:
                        ev[w][s].append((t[s], k, p, W))
                if a and len(a["order"]) >= 2:
                    pair = between(things[a["order"][0]], things[a["order"][1]])
                    for s in PAIR_SENSES:
                        ev[w][s].append((pair[s], k, 1.0, W))
            one = len(things) == 1
            for w in set(words):
                mine = self.lexicon.get(w, {"score": 0, "sense": None})
                taken = {self.lexicon[o]["sense"] for o in set(words) if o != w and o in self.lexicon
                         and (self.lexicon[o]["score"] > mine["score"] or mine["sense"] is None)}
                rivals[w][0] += one
                for s in taken:
                    if one == (s in SENSES):
                        rivals[w][1][s] += 1
                rivals[w][1]["two"] += not one
        return ev, rivals

    def _meaning(self, w, by_sense, contexts, rival):
        votes = self._syntax_votes(w, contexts)
        best = None
        for s, items in by_sense.items():
            d = ALL[s]
            x = np.array([i[0] for i in items], float)
            _, ep = np.unique([i[1] for i in items], return_inverse=True)
            prior = np.array([i[2] for i in items], float)
            W = np.array([i[3] for i in items], float)
            alone = prior > .99
            weight = np.bincount(ep, W * prior)      # one per time it was said
            n = weight.sum()
            v0 = self.typical[s]
            usual = np.array([self.usual(s, v) for v in x])
            r = W * prior * np.where(alone | (alone.sum() < 2), 1, .05)
            for _ in range(4):
                # Leave-one-out: would the *other* uses of the word have
                # predicted this one better than knowing nothing?
                def rest(q):
                    per = np.stack([np.bincount(ep, q[:, j]) for j in range(q.shape[1])], 1)
                    return per.sum(0) - per[ep]
                n1 = np.maximum(rest(r[:, None]), 1e-9)
                m1 = rest(r[:, None] * x) / n1
                sq = np.maximum(rest(r[:, None] * x * x) / n1 - m1 ** 2, 0)
                v1 = np.maximum((sq * n1 + 1.5 * v0) / (n1 + 1.5), FLOOR[s]) * (1 + 1 / np.maximum(n1, .3))
                gain = np.clip(self._logp(x, m1, v1, d) - usual, -3, 4)
                gain = np.where(n1[:, 0] < .3, 0, gain)
                # With several things in view, the word is about one of them.
                like = prior * np.exp(gain)
                per_ep = np.bincount(ep, like)
                r = W * like / per_ep[ep]
            total = float((np.log(per_ep) * weight).sum())
            vote = votes.get(s, 0)
            # Mutual exclusivity: if another word here already means this,
            # this one probably means something else.
            seen_n = rival[1]["two"] if s in PAIR_SENSES else rival[0]
            share = rival[1][s] / seen_n if seen_n else 0
            # A word only ever said about pairs is probably about the pair.
            told = rival[0] + rival[1]["two"]
            if s in SENSES and told >= 3 and rival[1]["two"] / told > .9:
                total *= .6
            score = total * (1 - share) + 2 * vote + .02 * len(w)
            usable = (total / n > .35 and score > 1.0 and share < .7) or (
                vote > .6 and total / n > -.5 and n < 4 and share < .7)
            if usable and (best is None or score > best["score"]):
                rs = r.sum()
                mean = (r[:, None] * x).sum(0) / rs
                var = ((r[:, None] * (x - mean) ** 2).sum(0) + 1.5 * v0) / (rs + 1.5)
                best = {"sense": s, "mean": mean, "var": np.maximum(var, FLOOR[s]),
                        "n": float(n), "score": score,
                        "strength": 1 - math.exp(-max(score, .3) / 4)}
        return best

    def _tag(self, w):
        e = self.lexicon.get(w)
        return "<" + e["sense"] + ">" if e else w

    def _contexts(self):
        ctx = defaultdict(lambda: defaultdict(Counter))
        for m in self.memories:
            tags = ["^"] + [self._tag(w) for w in m["words"]] + ["$"]
            for i, w in enumerate(m["words"]):
                ctx[(tags[i], tags[i + 2])][tags[i + 1]][w] += 1
                ctx[w][(tags[i], tags[i + 2])][w] += 1
        return ctx

    def _syntax_votes(self, w, ctx):
        """Which kind of word usually stands where this one stands?"""
        votes, total = Counter(), 0
        for frame in (ctx.get(w) or {}):
            for tag, who in ctx[frame].items():
                n = sum(c for o, c in who.items() if o != w)
                total += n
                if tag[0] == "<":
                    votes[tag[1:-1]] += n
        return {s: v / (total + .5) for s, v in votes.items()}

    def _blame(self):
        """After a 'no', distrust the word that fitted that picture worst."""
        self.bad = defaultdict(list)
        for rej in self.rejected:
            a = self.align(rej["words"], rej["things"] or [])
            fits = [(self.fit(w, rej["things"][a["owner"][i]]), w, a["owner"][i])
                    for i, w in enumerate(rej["words"])
                    if a and a["owner"][i] is not None and w in self.lexicon]
            if fits:
                _, w, g = min(fits, key=lambda f: f[0])
                self.bad[w].append(np.array(rej["things"][g][self.lexicon[w]["sense"]]))

    # -------------------------------------------------------- understanding
    def fit(self, w, x):
        """How much better the word explains this than knowing nothing."""
        e = self.lexicon[w]
        s = e["sense"]
        x = np.asarray(x[s] if isinstance(x, dict) else x, float)
        score = float(np.clip(self._logp(x, e["mean"], e["var"], ALL[s])
                              - self.usual(s, x), -6, 6))
        for b in getattr(self, "bad", {}).get(w, ()):
            score -= 3 * math.exp(-float(((x - b) ** 2 / e["var"]).mean()) / 2)
        return score

    def in_range(self, w, x):
        e = self.lexicon[w]
        x = np.asarray(x[e["sense"]] if isinstance(x, dict) else x)
        return float(((x - e["mean"]) ** 2 / e["var"]).mean()) < 7

    def applies(self, w, x):
        """True when no rival word of the same sense fits clearly better."""
        rivals = [self.fit(o, x) for o in self.by_sense[self.lexicon[w]["sense"]]]
        return self.in_range(w, x) and self.fit(w, x) > max(rivals) - 1.2

    def mentions(self, words):
        """Split a sentence into the things it mentions. One thing has one
        colour and one kind, so a second one must be about something else."""
        segs, last_anchor = [[]], -1
        for i, w in enumerate(words):
            e = self.lexicon.get(w)
            if not e:
                continue
            s = e["sense"]
            if s in PAIR_SENSES:
                if segs[-1]:
                    segs.append([])
                continue
            used = {self.lexicon[words[j]]["sense"] for j in segs[-1]}
            if s in ANCHORS and s in used:
                move = [j for j in segs[-1] if j > last_anchor and any(
                    self.lexicon[words[k]]["sense"] == self.lexicon[words[j]]["sense"]
                    for k in segs[-1] if k < last_anchor)]
                segs[-1] = [j for j in segs[-1] if j not in move]
                segs.append(move)
            segs[-1].append(i)
            if s in ANCHORS:
                last_anchor = i
        return [s for s in segs if s]

    def align(self, words, things):
        """Match each mention to a thing in view."""
        segs = self.mentions(words)
        if not things or not segs or len(segs) > len(things):
            return None
        rel = [w for w in words if w in self.lexicon and self.lexicon[w]["sense"] in PAIR_SENSES]
        table = [[sum(self.fit(words[i], t) for i in seg) for t in things] for seg in segs]
        best = None
        for order in itertools.permutations(range(len(things)), len(segs)):
            score = sum(table[k][g] for k, g in enumerate(order))
            if rel and len(order) > 1:
                pair = between(things[order[0]], things[order[1]])
                score += sum(self.fit(w, pair) for w in rel)
            if best is None or score > best[0]:
                best = (score, order)
        owner = [None] * len(words)
        for seg, g in zip(segs, best[1]):
            for i in seg:
                owner[i] = g
        return {"score": best[0], "order": list(best[1]), "owner": owner, "rel": rel}

    def understand(self, text, things):
        """Which things is this sentence about, and is it true of them?"""
        words = words_of(text) if isinstance(text, str) else text
        known = [w for w in words if w in self.lexicon]
        if not known or not things:
            return {"known": known, "true": None, "order": []}
        a = self.align(words, things)
        if not a:
            return {"known": known, "true": False, "order": []}
        ok = all(self.applies(w, things[a["owner"][i]])
                 for i, w in enumerate(words) if a["owner"][i] is not None)
        if a["rel"]:
            ok = ok and len(a["order"]) > 1 and all(
                self.applies(w, between(things[a["order"][0]], things[a["order"][1]]))
                for w in a["rel"])
        return {"known": known, "true": ok, "order": a["order"]}

    # ------------------------------------------------------------- speaking
    def _pattern(self, words):
        """'the red ball' -> the <color of 1st thing> <kind of 1st thing>"""
        owner = {i: k for k, seg in enumerate(self.mentions(words)) for i in seg}
        out = []
        for i, w in enumerate(words):
            e = self.lexicon.get(w)
            out.append((e["sense"], owner.get(i, 0)) if e else w)
        return tuple(out)

    def _grammar(self):
        self.follows, self.together, self.said = Counter(), Counter(), Counter()
        self.patterns = Counter()
        self.heard = set()
        for m in self.memories:
            ws, W = m["words"], m["weight"]
            self.heard.add(tuple(ws))
            for a, b in zip(["^"] + ws, ws + ["$"]):
                self.follows[(a, b)] += W
            for w in set(["^"] + ws):
                self.said[w] += W
            for i, b in enumerate(ws):
                for a in ws[max(0, i - 3):i]:
                    self.together[(a, b)] += W
            p = self._pattern(ws)
            if any(isinstance(t, tuple) for t in p):
                n = 1 + max(t[1] for t in p if isinstance(t, tuple))
                groups = len(m["things"]) if m["things"] else n
                self.patterns[(p, n, groups)] += W * (1 if m["things"] else .5)
        self.spoken = sum(self.said.values())

    def _flow(self, prefix, w):
        """How natural is it to say w after these words?"""
        prev = prefix[-1] if prefix else "^"
        if BLANK in (prev, w):
            return -3.0
        habit = 2 * self.said[w] / max(self.spoken, 1)    # common forms first
        s = math.log((self.follows[(prev, w)] + .05 + habit) / (self.said[prev] + 1.5))
        # Agreement reaches past the next word: un carré vert, une étoile verte.
        back = [p for p in prefix[-3:] if p != BLANK] if w != "$" else []
        if back:
            s += sum(math.log((self.together[(p, w)] + .05 + habit) / (self.said[p] + 1.5))
                     for p in back) / len(back)
        return s

    def _choices(self, sense, x, shared):
        good = [(self.fit(w, x), w) for w in self.by_sense[sense] if self.in_range(w, x)]
        good.sort(reverse=True)
        if not good:
            return [(-3.0, BLANK)]
        # When several words share one meaning ("left" + "of"), the vaguer
        # ones are welcome too and word order decides.
        slack, reach = (.25, 8) if shared else (1, 2.5)
        top = good[0][1]
        # Words that mean the same ("vert", "verte") tie: the sentence decides.
        # Only words that truly fit are worth saying: "big" needs a big thing.
        worth = .75 * min(1, max(-3, good[0][0]))
        return [(worth + (0 if self.same_meaning(w, top) else slack * (f - good[0][0])), w)
                for f, w in good[:8] if f > good[0][0] - reach or self.same_meaning(w, top)]

    def same_meaning(self, a, b):
        a, b = self.lexicon[a], self.lexicon[b]
        return a["sense"] == b["sense"] and float(
            ((a["mean"] - b["mean"]) ** 2 / (a["var"] + b["var"])).mean()) < 1

    def _fill(self, pattern, lookup):
        """Best wording of a pattern for what is in view (beam search)."""
        beams = [(0.0, 0.0, [])]
        for t in pattern:
            opts = self._choices(t[0], lookup(t), pattern.count(t) > 1) if isinstance(t, tuple) else [(0, t)]
            beams = [(m + 2 * f, flow + self._flow(ws, w), ws + [w])
                     for m, flow, ws in beams for f, w in opts]
            beams = sorted(beams, key=lambda b: -b[0] - b[1])[:12]
        # "$": does this sound like a finished sentence?
        m, flow, ws = max(((m, fl + self._flow(ws, "$"), ws) for m, fl, ws in beams),
                          key=lambda b: b[0] + b[1])
        return m + 3 * flow / (len(ws) + 1), ws    # per word: long is not bad

    def describe(self, things):
        if not things:
            return None
        banned = {tuple(r["words"]) for r in self.rejected if r["things"] == things}
        best = None
        for (p, n, groups), count in self.patterns.most_common(60):
            if n > len(things) or (n < 2 and any(
                    isinstance(t, tuple) and t[0] in PAIR_SENSES for t in p)):
                continue
            for order in itertools.permutations(range(len(things)), n):
                pair = between(things[order[0]], things[order[1]]) if n > 1 else None
                score, ws = self._fill(
                    p, lambda t: pair if t[0] in PAIR_SENSES else things[order[t[1]]])
                score = (score + .8 * math.log(count)
                         - 4 * (len(things) - n) - 2 * (groups != len(things)))
                if tuple(ws) not in banned and (best is None or score > best[0]):
                    best = (score, ws)
        if not best:
            return None
        return {"text": " ".join(best[1]), "new": tuple(best[1]) not in self.heard,
                "unsure": BLANK in best[1]}

    def curiosity(self, things):
        """High when the picture holds something it has no word for."""
        if not things:
            return 0.0
        score = 0.0
        for t in things:
            for s in ("color", "kind", "size", "count"):
                fits = [min(self.lexicon[w]["n"], 6) / 6 for w in self.by_sense[s] if self.in_range(w, t[s])]
                score += 1 - max(fits, default=0)
        return score / len(things) + .1 * len(things)

    # --------------------------------------------------------- conversation
    def _scene(self, q, things):
        u = self.understand(q, things or [])
        focus = u["order"][0] if u["order"] else 0
        other = next((i for i in range(len(things or [])) if i != focus), None)
        return u["true"], focus, other

    def _answer_pattern(self, ex):
        truth, focus, other = self._scene(ex["q"], ex["things"])
        out = []
        for w in ex["a"]:
            e = self.lexicon.get(w)
            if not e or not ex["things"]:
                out.append(w)
            elif e["sense"] in PAIR_SENSES:
                out.append((e["sense"], 0) if other is not None else w)
            elif self.applies(w, ex["things"][focus]):
                out.append((e["sense"], 0))
            elif other is not None and self.applies(w, ex["things"][other]):
                out.append((e["sense"], 1))
            else:
                out.append(w)
        return truth, tuple(out)

    def reply(self, text, things=None):
        """Answer the way people answered similar questions before."""
        q = words_of(text)
        if not q:
            return None
        rarity = Counter(w for ex in self.exchanges for w in set(map(self._tag, ex["q"])))
        weigh = lambda c: sum(n / math.sqrt(1 + rarity[w]) for w, n in c.items())
        truth, focus, other = self._scene(q, things)
        mine = Counter(map(self._tag, q))
        votes = Counter()
        closest = 0
        for ex in self.exchanges:
            theirs = Counter(map(self._tag, ex["q"]))
            sim = 2 * weigh(mine & theirs) / (weigh(mine) + weigh(theirs))
            ex_truth, pattern = self._answer_pattern(ex)
            if ex_truth != truth:
                sim *= .5
            slots = [t for t in pattern if isinstance(t, tuple)]
            if slots and not things or any(
                    (t[1] or t[0] in PAIR_SENSES) and other is None for t in slots):
                continue
            if sim >= .6:
                votes[pattern] += ex["weight"] * sim ** 6
                closest = max(closest, sim)
        if not votes or votes.most_common(1)[0][1] <= 0:
            return None
        pattern = votes.most_common(1)[0][0]
        if any(isinstance(t, tuple) for t in pattern):
            pair = between(things[focus], things[other]) if other is not None else None
            _, ws = self._fill(pattern, lambda t: pair if t[0] in PAIR_SENSES
                               else things[other if t[1] else focus])
        else:
            ws = list(pattern)
        return {"text": " ".join(ws), "unsure": closest < .8 or BLANK in ws}

    # ----------------------------------------------------------- inspection
    def vocabulary(self):
        heard = Counter(w for m in self.memories for w in m["words"])
        out = []
        for w, n in heard.most_common():
            e = self.lexicon.get(w)
            item = {"word": w, "heard": n, "sense": e["sense"] if e else None}
            if e:
                item["strength"] = e["strength"]
                item["mean"] = [float(v) for v in e["mean"]]
                item["thumb"] = self._example(w)
            out.append(item)
        return out

    def word_orders(self):
        """The most used sentence shapes, e.g. 'the [color] [kind]'."""
        merged = Counter()
        for (p, n, _), c in self.patterns.items():
            merged[" ".join(f"[{t[0]}]" if isinstance(t, tuple) else t for t in p)] += c
        return [{"shape": p, "count": c} for p, c in merged.most_common(6) if c >= 2]

    def links(self):
        """What the learner itself connects, for the 3D graph."""
        out = {}

        def add(a, b, kind, w):
            key = (*sorted((a, b)), kind)
            if a != b and w > out.get(key, 0):
                out[key] = round(float(min(w, 1)), 3)
        near = Counter()
        for (a, b), c in self.follows.items():
            if a != "^" and b != "$":
                near[tuple(sorted((a, b)))] += c
        frames = defaultdict(Counter)
        for frame, tags in self._contexts().items():
            if isinstance(frame, tuple):
                for who in tags.values():
                    for w, c in who.items():
                        frames[w][frame] += c
        words = [w for w, _ in self.said.most_common(251) if w != "^"]
        cos = lambda a, b: sum(a[k] * b[k] for k in a) / math.sqrt(
            sum(v * v for v in a.values()) * sum(v * v for v in b.values()))
        for w in words:
            beside = [(c / math.sqrt(self.said[w] * self.said[p[0] if p[1] == w else p[1]]),
                       p[0] if p[1] == w else p[1]) for p, c in near.items() if w in p]
            for v, o in sorted(beside, reverse=True)[:3]:
                add(w, o, "said together", v)
            alike = [(cos(frames[w], frames[o]), o) for o in words if o != w]
            for v, o in sorted(alike, reverse=True)[:2]:
                if v > .5 and min(self.said[w], self.said[o]) >= 2:
                    add(w, o, "used the same way", v)
            e = self.lexicon.get(w)
            if e:
                for o in self.by_sense[e["sense"]]:
                    if o != w and self.same_meaning(w, o):
                        add(w, o, "mean the same", 1)
        keep = set(words)
        return [{"a": a, "b": b, "kind": k, "w": v} for (a, b, k), v in out.items()
                if a in keep and b in keep]

    def _example(self, w):
        for m in reversed(self.memories):
            if m["thumb"] and w in m["words"] and len(m["things"]) == 1 \
                    and self.lexicon[w]["sense"] in SENSES and self.applies(w, m["things"][0]):
                return m["thumb"]
        return next((m["thumb"] for m in reversed(self.memories)
                     if m["thumb"] and w in m["words"]), None)
