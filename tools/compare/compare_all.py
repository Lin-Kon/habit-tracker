"""Run every fixture against two builds and print one line for each.
Usage: python3 compare_all.py BEFORE_DIR AFTER_DIR [--only a,b] [--skip x,y]
It starts a server for each directory, makes the files the fixtures read from /tmp, and runs each fixture on the before build and then the after
build, back to back (some screens show a countdown). When a fixture differs it runs the before build once more, to say whether the fixture is
stable. Exit code 1 if any fixture differs. The sync fixture takes about two minutes for each build, so use --skip sync for a quick pass."""
import json, os, socket, subprocess, sys, time
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from diff_json import compare

FIXTURES = ["dom_html", "computed_styles", "fixture_rich_log", "fixture_log_cards", "fixture_log_edits", "fixture_timers", "fixture_goals", "fixture_chrome", "fixture_seams", "fixture_reports",
            "fixture_habits", "fixture_habit_edits", "fixture_calendar", "fixture_settings", "fixture_settings_edits", "fixture_guide", "fixture_guide_edits", "fixture_profile", "fixture_lock", "fixture_pickers", "fixture_sync"]


def free_port():
    s = socket.socket(); s.bind(("127.0.0.1", 0)); p = s.getsockname()[1]; s.close(); return p


def serve(d):
    port = free_port()
    proc = subprocess.Popen(["node", os.path.join(d, "tools", "serve.mjs"), str(port)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(50):
        try:
            socket.create_connection(("127.0.0.1", port), timeout=0.2).close(); return proc, port
        except OSError:
            time.sleep(0.1)
    raise SystemExit(f"server for {d} did not start")


def prerequisites(after_dir):
    open("/tmp/dom_js.txt", "w", encoding="utf8").write(open(os.path.join(HERE, "normalise.js"), encoding="utf8").read().strip())
    subprocess.run(["node", "-e", 'import("./tests/e2e/seed.js").then(m=>require("fs").writeFileSync("/tmp/seed.json",JSON.stringify(m.seedState())))'], cwd=after_dir, check=True)


def run(name, port, out):
    if os.path.exists("/tmp/ts_now.txt"):
        pass
    r = subprocess.run([sys.executable, os.path.join(HERE, name + ".py"), out, str(port)], capture_output=True, text=True, timeout=900)
    if r.returncode != 0 or not os.path.exists(out):
        raise RuntimeError((r.stderr or r.stdout)[-400:])
    return json.load(open(out, encoding="utf8"))


def main():
    args = sys.argv[1:]
    opt = lambda f: (args[args.index(f) + 1].split(",") if f in args else [])
    only, skip = opt("--only"), opt("--skip")
    dirs = [a for a in args if os.path.isdir(a)]
    if len(dirs) != 2:
        raise SystemExit(__doc__)
    before, after = (os.path.abspath(d) for d in dirs)
    names = [n for n in FIXTURES if (not only or any(o in n for o in only)) and not any(s in n for s in skip)]
    pb, portb = serve(before); pa, porta = serve(after)
    os.makedirs("/tmp/compare_out", exist_ok=True)
    prerequisites(after)
    worst = 0
    try:
        for n in names:
            t0 = time.time()
            try:
                if os.path.exists("/tmp/ts_now.txt"):
                    os.remove("/tmp/ts_now.txt")
                a = run(n, portb, f"/tmp/compare_out/{n}_before.json")
                b = run(n, porta, f"/tmp/compare_out/{n}_after.json")
            except Exception as e:
                print(f"{n:20s} ERROR  {str(e).strip()[-200:]}"); worst = 1; continue
            total, sn, sr, bad = compare(a, b)
            if not bad:
                print(f"{n:20s} OK     {total} states identical ({time.time() - t0:.0f}s)"); continue
            worst = 1
            a2 = run(n, portb, f"/tmp/compare_out/{n}_before2.json")
            stable = not compare(a, a2)[3]
            print(f"{n:20s} DIFF   {len({k for k, _, _ in bad})} of {total} states differ; the before build is {'stable' if stable else 'NOT stable (fixture is flaky)'}")
            for k, f, d in bad[:3]:
                print(f"   {k} [{f}] {d[:220]}")
    finally:
        pb.terminate(); pa.terminate()
    sys.exit(worst)


main()
