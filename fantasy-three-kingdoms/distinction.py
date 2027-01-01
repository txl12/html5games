"""A live, per-template distinction computed inside the caller's SQLite transaction.

Only intrinsic qualities participate. Historical matches use their own snapshots.
"""
import json
from pathlib import Path
import secrets

ROOT = Path(__file__).resolve().parent
RULE = json.loads((ROOT / "distinction.json").read_text(encoding="utf-8"))
TEMPLATES = {d["id"]: d["stats"] for d in
             json.loads((ROOT / "rules.json").read_text(encoding="utf-8"))["deputies"]}
ATTRS = RULE["attributes"]


def roll():
    """Independent growth and five aptitude draws. Only for new deputy instances."""
    def sample(bounds):
        lo, hi = bounds
        return lo + secrets.randbelow(hi - lo + 1)

    rates = {k: sample(RULE["aptitudeRange"]) for k in ATTRS}
    return dict(aptitude=round(sum(rates.values()) / len(ATTRS), 1), aptitudes=rates,
                growthRate=sample(RULE["growthRange"]))


def ensure(p):
    """Retain old stat factors before replacing the historical manual flag."""
    for d in p.get("deputyData", {}).values():
        default = RULE["legacy"]["perfect" if d.get("trueGeneral") else "normal"]
        d.setdefault("aptitude", default["aptitude"])
        d.setdefault("growthRate", default["growthRate"])
        d.setdefault("aptitudes", dict.fromkeys(ATTRS, d["aptitude"]))
    return p


def rank(kind, d, weights=None):
    """Lexicographic order guarantees growth wins regardless of the tie-break score."""
    weights = weights if weights is not None else RULE["weights"]
    bases = TEMPLATES[kind]
    legacy = RULE["legacy"]["perfect" if d.get("trueGeneral") else "normal"]
    common = d.get("aptitude", legacy["aptitude"])
    rates = d.get("aptitudes", {})
    score = sum(int(bases[k] * rates.get(k, common) // 100) * weights[k] for k in ATTRS)
    return d.get("growthRate", legacy["growthRate"]), score


def refresh(conn, owner, p):
    """Compare only by template. Return no rival accounts, counts or foreign records.

    A read observes the caller's SQLite snapshot. A write uses the pending player
    rather than the stale row in SQLite. No other account is modified or copied.
    """
    if p is None:
        return
    ensure(p)
    deputies = p["deputyData"]
    own = {k: rank(k, d) for k, d in deputies.items() if k in TEMPLATES}
    top = own.copy()
    for row in conn.execute("SELECT player FROM accounts WHERE id<>? AND player IS NOT NULL",
                            (owner,)):
        # v1 gave every account the same complete set, before explicit deputyData.
        roster = json.loads(row[0]).get("deputyData")
        for kind in own:
            if roster is not None and kind not in roster:
                continue
            candidate = rank(kind, roster[kind] if roster else {})
            top[kind] = max(top[kind], candidate)
    for kind, value in own.items():
        best = top[kind]
        match = value == best
        reason = ("同类最优，完全并列也属于真副将" if match else
                  "有同类副将的成长更高" if value[0] < best[0] else
                  "成长并列，综合初值分较低")
        deputies[kind].update(
            trueGeneral=match,
            distinction=dict(version=RULE["version"], scope=RULE["scope"],
                             score=value[1], matched=match, reason=reason)
        )
    return p
