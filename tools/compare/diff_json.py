"""Compare two captures. Usage: python3 diff_json.py before.json after.json
Entries are strings (the normalised HTML), {"norm","raw"} pairs, or any other JSON value (compared as it is). Prints how many states match, and the
first difference of any that do not. Exit code 1 if anything differs, so it can gate a refactor. compare_all.py imports compare() from here."""
import json, sys


def compare(a, b):
    """Returns (number of states, matches by norm, matches by raw, list of (key, field, detail))."""
    keys = sorted(set(a) | set(b))
    same = {"norm": 0, "raw": 0}
    bad = []
    for k in keys:
        x, y = a.get(k), b.get(k)
        if k not in a or k not in b:
            bad.append((k, "missing in " + ("before" if k not in a else "after"), ""))
            continue
        for f in ("norm", "raw"):
            xs, ys = (x[f], y[f]) if isinstance(x, dict) and f in x and isinstance(y, dict) and f in y else (x, y)
            if xs == ys:
                same[f] += 1
                continue
            if isinstance(xs, str) and isinstance(ys, str):
                i = next((i for i, (p, q) in enumerate(zip(xs, ys)) if p != q), min(len(xs), len(ys)))
                bad.append((k, f, f"at {i}: ...{xs[max(0, i - 40):i + 60]!r}  vs  ...{ys[max(0, i - 40):i + 60]!r}"))
            else:
                bad.append((k, f, "values differ"))
    return len(keys), same["norm"], same["raw"], bad


if __name__ == "__main__":
    a, b = (json.load(open(f, encoding="utf8")) for f in sys.argv[1:3])
    n, sn, sr, bad = compare(a, b)
    print(f"{n} states | normalised identical: {sn} | exact identical: {sr}")
    for k, f, d in bad[:10]:
        print("DIFF", k, f, d)
    sys.exit(1 if bad else 0)
