"""The sync sheet (send, receive, review, merged, and the Wi-Fi pages): two real device pages exchange real codes.
Device A makes a code, device B pastes it and merges, B sends back (encrypted), A receives, and so on.
Usage: python3 fixture_sync.py out.json PORT   (needs /tmp/dom_js.txt only for the other fixtures; this one has its own capture)
Each state is the sheet's own markup ("norm" collapses whitespace, "raw" is exact). Random text is masked: the code in the text box becomes CODE,
and the frame count becomes N, because it follows the length of the code. Names contain < & and quotes on purpose. The clock is frozen,
and timers created after the page loads are switched off, so the animated code does not move between captures."""
import json, re, sys
from datetime import date, datetime, timedelta, timezone
from playwright.sync_api import sync_playwright

out, port = sys.argv[1], sys.argv[2]
NOW = datetime(2026, 11, 18, 12, 0, 0, tzinfo=timezone.utc)
MS = int(NOW.timestamp() * 1000)
TODAY = date(2026, 11, 18)
day = lambda n: (TODAY - timedelta(days=n)).isoformat()
H = lambda **k: dict({"created": day(30), "cycles": 3, "freq": {"t": "daily"}, "done": {}, "notes": {}, "cat": "study"}, **k)
base = {"v5": 1, "weekStart": 6, "weekend": [5, 6], "rollover": 4, "coachOn": False, "promptSeen": True, "goals": []}
acct = lambda i, name: {"id": i, "name": name, "created": MS - 864e5, "avatar": {"emoji": "🦊", "color": "#3b82c4"}}
STATE_A = {"v": 6, "settings": dict(base, account=acct("acctaaa1", 'Sam <S> & "A"')), "cats": None,
           "habits": [H(id="h1", name='Read & <learn>', type="num", unit="pages", target=10, done={day(1): 12, day(2): 8, day(3): 11}),
                      H(id="h2", name="Walk", type="yes", cat="health", done={day(1): 1, day(2): 1}),
                      H(id="h3", name="Only on A", type="yes", done={day(1): 1})]}
STATE_B = {"v": 6, "settings": dict(base, account=acct("acctbbb2", "Kim <K>")), "cats": None,
           "habits": [H(id="h1", name='Read & <learn>', type="num", unit="pages", target=10, done={day(1): 9, day(4): 15}),
                      H(id="h4", name="Only on B", type="yes", cat="health", done={day(2): 1})]}
DEV_A = {"id": "dalpha1", "name": 'Sam\'s <phone> & "tab"', "opts": {"density": "m", "speed": 4, "photo": False}, "last": None, "log": [], "devices": {}}
DEV_B = {"id": "dbeta22", "name": "Kim <tablet>", "opts": {"density": "m", "speed": 4, "photo": False}, "last": None, "log": [], "devices": {}}
MOBILE_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
res, errors, failed = {}, [], []


def mask(s):
    s = re.sub(r'(<textarea id="ov-code"[^>]*>)[^<]*', r"\1CODE", s)
    return re.sub(r"Frame (\d+) of \d+", r"Frame \1 of N", s)


def cap(pg, key):
    pg.wait_for_timeout(120)
    raw = mask(pg.evaluate('() => { const o = document.querySelector(".ov"); return o ? o.outerHTML : "(no sheet)"; }'))
    res[key] = {"norm": re.sub(r"\s+", " ", raw), "raw": raw}


def device(b, name, state, dev, ua=None, share=False, nocrypto=False):
    ctx = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, **({"user_agent": ua} if ua else {}))
    pg = ctx.new_page()
    pg.route("**/fonts.*", lambda r: r.abort())
    pg.on("pageerror", lambda e: errors.append(f"{name}: {e}"))
    pg.on("dialog", lambda d: d.accept())
    pg.clock.set_fixed_time(NOW)
    js = "if(!sessionStorage.getItem('seeded')){localStorage.setItem('habit-tracker-v1',%s);localStorage.setItem('habit-tracker-v1-device',%s);sessionStorage.setItem('seeded','1')}" % (json.dumps(json.dumps(state)), json.dumps(json.dumps(dev)))
    if share:
        js += ";Object.defineProperty(navigator,'share',{value:async()=>{},configurable:true})"
    if nocrypto:
        js += ";Object.defineProperty(crypto,'subtle',{value:undefined,configurable:true})"
    pg.add_init_script(js)
    pg.goto(f"http://127.0.0.1:{port}/")
    pg.wait_for_timeout(700)
    pg.evaluate("() => { window.setInterval = () => 0; }")   # timers made from now on (the animated code) do nothing
    return ctx, pg


def click(pg, sel, key):
    try:
        pg.locator(sel).first.click(timeout=2500)
        return True
    except Exception:
        failed.append(f"{key}: {sel}")
        return False


def profile(pg):
    pg.locator("#avatar").click()
    pg.wait_for_timeout(200)


def wait(pg, sel, key, ms=8000):
    try:
        pg.wait_for_selector(sel, timeout=ms)
    except Exception:
        failed.append(f"{key}: waiting for {sel}")


def code_of(pg):
    return pg.evaluate("() => document.getElementById('ov-code').value")


def paste_and_read(pg, text, key):
    pg.fill("#ov-paste", text)
    click(pg, '[data-ov="read"]', key)
    pg.wait_for_timeout(700)


with sync_playwright() as p:
    b = p.chromium.launch(args=["--disable-features=WebRtcHideLocalIpsWithMdns"])   # lets two pages on one machine find each other
    # ---- device A: sending
    ctxA, A = device(b, "A", STATE_A, DEV_A)
    profile(A)
    click(A, '[data-pa="send"]', "send"); wait(A, "#qrcv", "send"); cap(A, "A|send-new")
    code_new = code_of(A)
    for t in ("plain", "new"):
        A.select_option("#ov-target", t); wait(A, "#qrcv", t); cap(A, f"A|send-{t}-again")
    for sel, v in (("#ov-dens", "l"), ("#ov-dens", "s"), ("#ov-speed", "2"), ("#ov-speed", "6")):
        A.select_option(sel, v); wait(A, "#qrcv", sel); cap(A, f"A|send|{sel[1:]}={v}")
    click(A, '[data-ov="pause"]', "pause"); cap(A, "A|send-paused")
    click(A, '[data-ov="pause"]', "resume"); cap(A, "A|send-resumed")
    click(A, '[data-ov="copy"]', "copy"); A.wait_for_timeout(400); cap(A, "A|send-after-copy")
    click(A, '[data-ov="file"]', "file"); cap(A, "A|send-after-file")
    click(A, '[data-ov="swap"]', "swap"); cap(A, "A|receive-from-send-swap")
    click(A, '[data-ov="close"]', "close"); cap(A, "A|sheet-closed")
    A.keyboard.press("Escape")
    # ---- a device with a share button
    ctxS, S = device(b, "S", STATE_A, DEV_A, share=True)
    profile(S); click(S, '[data-pa="send"]', "share"); wait(S, "#qrcv", "share"); cap(S, "S|send-with-share-button")
    click(S, '[data-ov="share"]', "share-click"); S.wait_for_timeout(300)
    ctxS.close()
    # ---- a device without encryption support: sending to a remembered device fails
    ctxN, N = device(b, "N", dict(STATE_A), dict(DEV_A, devices={"dbeta22": {"id": "dbeta22", "name": "Kim <tablet>", "secret": "xx", "last": None}}), nocrypto=True)
    profile(N); click(N, '[data-pa="sendto"]', "nocrypto"); N.wait_for_timeout(900); cap(N, "N|send-to-remembered-without-crypto")
    ctxN.close()
    # ---- device B: receiving
    ctxB, B = device(b, "B", STATE_B, DEV_B)
    profile(B)
    click(B, '[data-pa="receive"]', "receive"); wait(B, "#ov-paste", "receive"); cap(B, "B|receive-desktop")
    paste_and_read(B, "not a sync code at all", "bad"); cap(B, "B|receive-bad-code")
    paste_and_read(B, code_new, "good")
    wait(B, '[data-ov="apply"]', "review"); cap(B, "B|review-new-device-account-mismatch")
    click(B, '[data-ov="apply"]', "merge"); wait(B, '[data-ov="sendback"]', "merged"); cap(B, "B|merged-with-send-back")
    click(B, '[data-ov="sendback"]', "sendback"); wait(B, "#qrcv", "sendback"); cap(B, "B|send-back-encrypted")
    code_back = code_of(B)
    click(B, '[data-ov="close"]', "done"); cap(B, "B|sheet-closed-after-merge")
    # ---- device A receives the encrypted answer: a trusted device
    A.keyboard.press("Escape")
    click(A, '[data-pa="receive"]', "A-receive"); wait(A, "#ov-paste", "A-receive")
    paste_and_read(A, code_back, "A-paste")
    wait(A, '[data-ov="apply"], [data-ov="close"]', "A-review"); cap(A, "A|review-trusted")
    if A.locator('[data-ov="apply"]').count():
        click(A, '[data-ov="apply"]', "A-merge"); A.wait_for_timeout(700); cap(A, "A|merged-trusted")
    click(A, '[data-ov="close"]', "A-close")
    # ---- A sends again, plain: B is now up to date (nothing to merge)
    click(A, '[data-pa="send"]', "A-send2"); wait(A, "#qrcv", "A-send2")
    A.select_option("#ov-target", "plain"); wait(A, "#qrcv", "A-plain"); code_plain = code_of(A)
    cap(A, "A|send-plain-after-pairing")
    click(A, '[data-ov="close"]', "A-close2")
    profile(B)
    click(B, '[data-pa="receive"]', "B-receive2"); wait(B, "#ov-paste", "B-receive2")
    paste_and_read(B, code_plain, "B-paste2"); wait(B, '[data-ov="close"], [data-ov="apply"]', "B-review2"); cap(B, "B|review-second-time")
    click(B, '[data-ov="close"]', "B-close2")
    ctxA.close(); ctxB.close()
    # ---- a handheld device: the camera view and its fallback
    ctxC, C = device(b, "C", STATE_B, DEV_B, ua=MOBILE_UA)
    profile(C); click(C, '[data-pa="receive"]', "camera"); C.wait_for_timeout(900); cap(C, "C|receive-handheld-no-camera")
    ctxC.close()
    # ---- Wi-Fi pages
    ctxW, W = device(b, "W", STATE_A, DEV_A)
    profile(W)
    click(W, '[data-pa="lanhost"]', "lanhost"); wait(W, "#qrcv", "lanhost", 12000); cap(W, "W|wifi-host-step1")
    click(W, '[data-lan="scananswer"]', "scananswer"); wait(W, "#ov-paste", "scananswer"); cap(W, "W|wifi-host-step2-paste")
    paste_and_read(W, "garbage", "lanbad"); cap(W, "W|wifi-host-step2-bad-code")
    click(W, '[data-ov="close"]', "wclose")
    click(W, '[data-pa="lanjoin"]', "lanjoin"); wait(W, "#ov-paste", "lanjoin"); cap(W, "W|wifi-join-step1-paste")
    paste_and_read(W, "garbage", "lanjoinbad"); cap(W, "W|wifi-join-step1-bad-code")
    ctxW.close()
    # ---- Wi-Fi pairing between two real pages. The short "Connecting" and "Connected" screens last milliseconds, so they are not captured.
    ctxH, HH = device(b, "H", STATE_A, DEV_A)
    ctxJ, JJ = device(b, "J", STATE_B, DEV_B)
    profile(HH); profile(JJ)
    click(HH, '[data-pa="lanhost"]', "H-host"); wait(HH, "#qrcv", "H-host", 12000); offer = code_of(HH)
    click(HH, '[data-lan="scananswer"]', "H-scan"); wait(HH, "#ov-paste", "H-scan")
    click(JJ, '[data-pa="lanjoin"]', "J-join"); wait(JJ, "#ov-paste", "J-join")
    paste_and_read(JJ, offer, "J-paste-offer"); wait(JJ, "#qrcv", "J-answer", 12000); cap(JJ, "J|wifi-join-step2-show-answer")
    answer = code_of(JJ)
    paste_and_read(HH, answer, "H-paste-answer")
    wait(HH, '[data-ov="apply"]', "H-wifi-review", 15000); wait(JJ, '[data-ov="apply"]', "J-wifi-review", 15000)
    cap(HH, "H|wifi-review"); cap(JJ, "J|wifi-review")
    click(HH, '[data-ov="apply"]', "H-merge"); HH.wait_for_timeout(700); cap(HH, "H|wifi-merged")
    click(JJ, '[data-ov="apply"]', "J-merge"); JJ.wait_for_timeout(700); cap(JJ, "J|wifi-merged")
    ctxH.close(); ctxJ.close()
    b.close()
json.dump(res, open(out, "w"))
print("states:", len(res), "| page errors:", len(errors), "| failed:", len(failed))
for e in (errors + failed)[:12]:
    print("  ", e)
