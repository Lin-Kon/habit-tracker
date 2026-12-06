import { QR, QRScan } from "./qr.js";
import { html, markup } from "./template.js";

/* sync-ui.js: events for the Profile tab and the Send and Receive screens. Loaded after app.js.
   Uses its own data attributes (data-pa, data-pcol, data-ov) and ids (pf-*, ov-*) so it never collides with app.js. It uses no <form>,
   because app.js treats every form submit as "add a habit". */
let CODE_PREFIX, DEVICE, HEX, deviceList, ensureAccount, forgetDevice, frameAssembler, planText, saveDevice, syncApply, syncFrames, syncPayloadFor, syncPlan, syncUnpack;
let host = {
    commit: () => {},
    toast: () => {},
    destroy: (fn) => fn(),
    today: () => new Date().toISOString().slice(0, 10),
    setAvatarImg: () => {},
    clearAvatarImg: () => {},
    onAction: () => {},
    onInput: () => {},
    render: () => {},
    runOverlayClosers: () => {},
    selectBox: () => "",
};
let handlersRegistered = false;
export function initSyncUI(adapter) {
    host = { ...host, ...adapter };
    if (adapter.core) {
        ({ CODE_PREFIX, DEVICE, HEX, deviceList, ensureAccount, forgetDevice, frameAssembler, planText, saveDevice, syncApply, syncFrames, syncPayloadFor, syncPlan, syncUnpack } = adapter.core);
    }
    if (!handlersRegistered) {
        handlersRegistered = true;
        registerSyncHandlers();
    }
}

export let ov = null, ovOpener = null, sendS = null, curPlan = null, viaLan = false;
let ovTimer = null, recvFin = null, ovStop = null;
export function setViaLan(v) { viaLan = !!v; }
export function setRecvFin(fn) { recvFin = fn; }
export function setOvStop(fn) { ovStop = fn; }
export function setOvTimer(id) { clearInterval(ovTimer); ovTimer = id; }
export const DENS = { s: 220, m: 380, l: 620 };
export function closeOv(restoreFocus = true) {
    host.runOverlayClosers();
    clearInterval(ovTimer);
    ovTimer = null;
    recvFin = null;
    if (ovStop) {
        ovStop();
        ovStop = null;
    }
    if (ov) {
        if (ov.open && ov.close)
            ov.close();
        ov.remove();
        ov = null;
    }
    if (restoreFocus && ovOpener && ovOpener.isConnected && ovOpener.focus)
        ovOpener.focus();
    if (restoreFocus)
        ovOpener = null;
}
/* The sheet. openOv and ovHtml take a template result, or a string of markup built elsewhere; both are set as innerHTML. */
export function openOv(content) {
    if (!ov)
        ovOpener = document.activeElement;
    closeOv(false);
    ov = document.createElement("dialog");
    ov.className = "ov";
    ov.innerHTML = html`<div class="ovc">${markup(content)}</div>`;
    ov.addEventListener("cancel", e => {
        e.preventDefault();
        closeOv();
    });
    document.body.appendChild(ov);
    if (ov.showModal)
        ov.showModal();
    return ov;
}
export const ovHtml = content => { if (ov)
    ov.firstChild.innerHTML = html`${markup(content)}`; };
export const ovq = s => ov && ov.querySelector(s);
export const setAcct = fn => { fn(ensureAccount()); host.commit(); };
/* ---- Send. target: a trusted device id (encrypted), "new" (plain, and both devices remember each other once it merges) or "plain". */
export let backTo = null;
export async function openSend(target) {
    const L = deviceList();
    if (target !== "new" && target !== "plain" && !DEVICE.devices[target])
        target = L.length ? L[0].id : "new";
    const me = openOv(html`<h2>Send to another device</h2><p class="meta">Preparing your data…</p><button class="btn" data-ov="close">Cancel</button>`);
    await prepSend(me, target);
}
export async function prepSend(me, target) {
    try {
        const payload = await syncPayloadFor(target === "plain" ? null : target);
        if (ov !== me)
            return;
        sendS = { payload, target, i: 0, paused: false, frames: [] };
        drawSend();
    }
    catch (e) {
        if (ov === me)
            ovHtml(html`<h2>Could not prepare your data</h2><p class="err">${e.message}</p><button class="add" data-ov="close">Close</button>`);
    }
}
const sendTargets = S => html`<select id="ov-target" aria-label="Send to">${deviceList().map(d => html`<option value="${d.id}"${S.target === d.id ? " selected" : ""}>${d.name} · encrypted</option>`)}<option value="new"${S.target === "new" ? " selected" : ""}>A new device · remember it</option><option value="plain"${S.target === "plain" ? " selected" : ""}>Anyone · plain, not remembered</option></select>`;
const sendHint = (S, dev) => dev ? "Encrypted for " + dev.name + ". Only that device can open it, so you can send it by any app." : S.target === "new" ? "Not encrypted. Show it only to the device you are pairing. When it merges, both devices remember each other and later codes are encrypted." : "Not encrypted. Show it only to a device you hold.";
export function drawSend() {
    const S = sendS, o = DEVICE.opts, dev = DEVICE.devices[S.target], enc = !!dev;
    S.frames = syncFrames(S.payload, DENS[o.density] || 380);
    S.i = 0;
    ovHtml(html`<h2>Send to another device</h2>${sendTargets(S)}<p class="hint">${sendHint(S, dev)}</p><p class="meta">Scan the code with the other device (Profile, then Receive), or use Copy, Share or Save file and open it there. QR frames can be scanned in any order.</p><canvas id="qrcv" class="qrcv" aria-label="Sync QR code"></canvas><div class="meta" id="qrinfo"></div><div class="cols"><div>${host.selectBox("ov-dens", [["s", "Small"], ["m", "Medium"], ["l", "Large"]], o.density)}</div><div>${host.selectBox("ov-speed", [[2, "2 a second"], [4, "4 a second"], [6, "6 a second"]], o.speed)}</div></div><div class="row wrap"><button class="btn" data-ov="pause">Pause</button><button class="btn" data-ov="copy">Copy code</button>${navigator.share ? html`<button class="btn" data-ov="share">Share</button>` : ""}<button class="btn" data-ov="file">Save file</button></div><details id="ov-codebox"><summary>Show code as text</summary><textarea id="ov-code" readonly aria-label="Sync code">${CODE_PREFIX + S.payload}</textarea></details><div class="row wrap"><button class="btn" data-ov="swap">Now receive from it</button><button class="add" data-ov="close">Done</button></div>`);
    const cv = ovq("#qrcv"), info = ovq("#qrinfo");
    const show = () => { try {
        QR.draw(cv, S.frames[S.i], 440, 0);
    }
    catch (e) {
        info.textContent = e.message;
        return;
    } info.textContent = "Frame " + (S.i + 1) + " of " + S.frames.length + (S.paused ? " · paused" : " · repeating"); };
    show();
    clearInterval(ovTimer);
    ovTimer = setInterval(() => { if (!document.getElementById("qrcv")) {
        clearInterval(ovTimer);
        return;
    } if (S.paused)
        return; S.i = (S.i + 1) % S.frames.length; show(); }, 1000 / (+o.speed || 4));
}
/* ---- Receive */
/* Only handheld devices use the camera. Laptops and desktops receive by Paste or file (or drag a file in), so they never need a camera or a scanner. */
export const isHandheld = () => { const u = navigator.userAgent || ""; return /Android|iPhone|iPad|iPod|Mobile/i.test(u) || (typeof matchMedia === "function" && matchMedia("(pointer:coarse)").matches && navigator.maxTouchPoints > 1); };
export const CODE_RE = /^(LOSYNC1:)?[zre][\w-]{40,}$/;
/* The paste box, shared by the Receive screens: reads by itself as soon as a valid code is pasted. */
export const pasteBox = open => html`<details${open ? " open" : ""}><summary>${open ? "Paste a code or open a file" : "Paste a code or open a file instead"}</summary><textarea id="ov-paste" placeholder="Paste the sync code here (Ctrl+V or Cmd+V)" aria-label="Sync code"></textarea><div class="row wrap"><button class="btn" data-ov="read">Read pasted code</button><label class="btn">Open file<input id="ov-file" type="file" accept=".txt,text/plain" hidden></label></div><p class="hint">You can also drop the file onto this window.</p></details>`;
export async function openReceive() {
    const cam = isHandheld();
    const me = openOv(html`<h2>Receive from a device</h2>${cam ? html`<div class="vid"><video id="ov-video" muted playsinline></video></div>` : ""}<p class="meta" id="ov-status">${cam ? "Starting the camera…" : "On the other device choose Copy code, Share or Save file, then paste or open it here."}</p>${cam ? html`<div class="meter" style="--c:var(--moss)"><i id="ov-bar" style="width:0%"></i></div>` : ""}${pasteBox(!cam)}<button class="btn" data-ov="close">Cancel</button>`);
    const as = frameAssembler(), st = ovq("#ov-status"), bar = ovq("#ov-bar");
    let finished = false;
    recvFin = async (payload) => {
        if (finished)
            return;
        finished = true;
        if (ovStop) {
            ovStop();
            ovStop = null;
        }
        try {
            showReview(syncPlan(await syncUnpack(payload)));
        }
        catch (e) {
            finished = false;
            if (ov === me)
                st.textContent = e.message + " Try again.";
        }
    };
    if (!cam) {
        const t = ovq("#ov-paste");
        if (t)
            t.focus();
        return;
    }
    const onText = t => {
        if (finished)
            return;
        if (CODE_RE.test(String(t).trim())) {
            recvFin(t);
            return;
        }
        const r = as.add(t);
        if (r.bad === "checksum") {
            st.textContent = "A frame was misread. Starting this code again.";
            bar.style.width = "0%";
            return;
        }
        if (r.bad)
            return;
        bar.style.width = Math.round(100 * r.got / r.n) + "%";
        st.textContent = "Got " + r.got + " of " + r.n + " frames" + (r.got < r.n ? ". Keep the camera on the code." : ".");
        if (r.fresh && navigator.vibrate)
            navigator.vibrate(8);
        if (r.done)
            recvFin(r.done);
    };
    const stop = await QRScan.start(ovq("#ov-video"), onText, m => { if (ov === me) {
        st.textContent = m;
        const v = ovq(".vid");
        if (v)
            v.hidden = true;
        const d = ovq("details");
        if (d)
            d.open = true;
    } });
    if (ov !== me || finished) {
        stop();
        return;
    }
    ovStop = stop;
    if (ovq(".vid") && !ovq(".vid").hidden)
        st.textContent = "Point the camera at the sending device.";
}
export function showReview(plan) {
    curPlan = plan;
    const f = plan.from, mm = plan.acct.mismatch, me = ensureAccount(), rem = plan.pairNew || plan.promote;
    ovHtml(html`<h2>Review before merging</h2><p><b>From:</b> ${f.name}${plan.trusted ? " · trusted device" : ""}${plan.acct.name ? " · account “" + plan.acct.name + "”" : ""}</p>${mm ? html`<p class="cycbox">This device has a different account${me.name ? " (“" + me.name + "”)" : ""}. Merging links this device to the sender’s account and combines both sets of habits.</p>` : ""}<p>${planText(plan)}</p>${rem ? html`<p class="hint">Merging also saves “${rem.name}” as a trusted device. After that you can exchange encrypted codes with it by any app.</p>` : ""}<p class="hint">Nothing changes until you choose Merge, and you can undo it afterwards.</p><div class="row wrap">${plan.changes || mm || rem ? html`<button class="add" data-ov="apply">${mm ? "Link accounts and merge" : "Merge"}</button>` : ""}<button class="btn" data-ov="close">${plan.changes || mm || rem ? "Cancel" : "Close"}</button></div>`);
}
/* ---- clicks */
export function ovAction(a) {
    if (a === "close") {
        closeOv();
        return;
    }
    if (a === "pause" && sendS) {
        sendS.paused = !sendS.paused;
        const b = ovq('[data-ov="pause"]');
        if (b)
            b.textContent = sendS.paused ? "Resume" : "Pause";
        const i = ovq("#qrinfo");
        if (i)
            i.textContent = i.textContent.replace(/ · .*$/, "") + (sendS.paused ? " · paused" : " · repeating");
        return;
    }
    if (a === "copy" && sendS) {
        const text = CODE_PREFIX + sendS.payload;
        (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => host.toast("Sync code copied. Paste it on the other device under Receive.")).catch(() => { const d = ovq("#ov-codebox"); if (d)
            d.open = true; const t = ovq("#ov-code"); if (t) {
            t.focus();
            t.select();
        } host.toast("Copy was blocked. Select the code below and copy it by hand."); });
        return;
    }
    if (a === "share" && sendS) {
        const text = CODE_PREFIX + sendS.payload;
        (async () => {
            try {
                const f = new File([text], "life-os-sync-" + host.today() + ".txt", { type: "text/plain" });
                if (navigator.canShare && navigator.canShare({ files: [f] }))
                    await navigator.share({ files: [f], title: "Life OS sync" });
                else
                    await navigator.share({ text });
            }
            catch (e) {
                if (e && e.name !== "AbortError")
                    host.toast("Sharing is not available here. Use Copy code or Save file.");
            }
        })();
        return;
    }
    if (a === "file" && sendS) {
        try {
            const bl = new Blob([CODE_PREFIX + sendS.payload], { type: "text/plain" }), l = document.createElement("a");
            l.href = URL.createObjectURL(bl);
            l.download = "life-os-sync-" + host.today() + ".txt";
            document.body.appendChild(l);
            l.click();
            l.remove();
            URL.revokeObjectURL(l.href);
            host.toast("File saved. On the other device choose Receive, then Open file.");
        }
        catch (e) {
            host.toast("Saving a file is not available here. Use Copy code.");
        }
        return;
    }
    if (a === "swap") {
        openReceive();
        return;
    }
    if (a === "sendback") {
        openSend(backTo || "new");
        return;
    }
    if (a === "read" && recvFin) {
        const t = ovq("#ov-paste").value;
        if (t.trim())
            recvFin(t);
        return;
    }
    if (a === "apply" && curPlan) {
        const plan = curPlan, n = plan.changes;
        curPlan = null;
        backTo = null;
        host.destroy(() => { syncApply(plan); }, "Merged from " + plan.from.name + ": " + n + (n === 1 ? " change" : " changes") + ".");
        backTo = DEVICE.devices[plan.from.id] ? plan.from.id : null;
        ovHtml(html`<h2>Merged</h2><p>${plan.from.name} is now merged into this device (${n}${n === 1 ? " change" : " changes"}). You can undo this from the message at the bottom for a few seconds.</p>${viaLan ? html`<p class="meta">Both devices sent each other their data over Wi-Fi, so there is nothing to send back. Merge on the other device too.</p><div class="row wrap"><button class="add" data-ov="close">Done</button></div>` : html`<p class="meta">If the other device should receive what only this one has, send it back now${backTo ? " (encrypted for " + plan.from.name + ")" : ""}.</p><div class="row wrap"><button class="add" data-ov="sendback">Send mine back</button><button class="btn" data-ov="close">Done</button></div>`}`);
    }
}
if (typeof document !== "undefined") {
    document.addEventListener("keydown", e => { if (e.key === "Escape" && ov)
        closeOv(); });
}
/* ---- changes */
export function shrinkPhoto(file) {
    return new Promise((ok, no) => {
        const url = URL.createObjectURL(file), img = new Image();
        img.onload = () => {
            try {
                const s = 96, cv = document.createElement("canvas"), m = Math.min(img.width, img.height);
                cv.width = cv.height = s;
                cv.getContext("2d").drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, s, s);
                URL.revokeObjectURL(url);
                ok(cv.toDataURL("image/jpeg", .72));
            }
            catch (x) {
                no(x);
            }
        };
        img.onerror = () => { URL.revokeObjectURL(url); no(new Error("bad image")); };
        img.src = url;
    });
}
if (typeof document !== "undefined") {
    document.addEventListener("paste", e => {
        const t = e.target;
        if (!t || t.id !== "ov-paste")
            return;
        setTimeout(() => { const v = t.value.trim(); if (recvFin && CODE_RE.test(v))
            recvFin(v); }, 30);
    });
    document.addEventListener("dragover", e => { if (ov)
        e.preventDefault(); });
    document.addEventListener("drop", e => {
        if (!ov || !recvFin)
            return;
        e.preventDefault();
        const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (!f)
            return;
        const r = new FileReader();
        r.onload = () => recvFin(String(r.result || ""));
        r.onerror = () => host.toast("The file could not be read.");
        r.readAsText(f);
    });
}

/* ---- sync sheet: the account avatar, the devices, sending and receiving, and the sheet's own buttons.
   data-pa is shared with lan-sync.js, so each handler declines the values it does not own. */
export const PAIR_ACTIONS = {
    emoji(el) { setAcct(a => { a.avatar.emoji = el.dataset.v; a.avatar.photo = false; }) },
    nophoto() { setAcct(a => { a.avatar.photo = false; host.clearAvatarImg(); }) },
    send() { openSend() },
    sendto(el) { openSend(el.dataset.dev) },
    forget(el) {
        const d = DEVICE.devices[el.dataset.dev];
        if (d && confirm("Forget “" + d.name + "”? You can pair again later with a new send.")) {
            forgetDevice(el.dataset.dev);
            host.toast("Forgot " + d.name + ". Also forget this device on " + d.name + " if you want to fully unpair.");
            host.render();
        }
    },
    receive() { openReceive() },
};
function registerSyncHandlers() {
    host.onAction("data-pa", el => {
    const run = PAIR_ACTIONS[el.dataset.pa];
    if (!run) return false;
    run(el);
});
    host.onAction("data-pcol", el => {
    if (!HEX.test(el.dataset.pcol)) return false;
    setAcct(a => { a.avatar.color = el.dataset.pcol; });
});
    host.onAction("data-ov", el => ovAction(el.dataset.ov));

    host.onInput("ov-target", el => prepSend(ov, el.value));
    host.onInput("pf-name", el => setAcct(a => { a.name = el.value.trim().slice(0, 40); }));
    host.onInput("pf-dev", el => { DEVICE.name = el.value.trim().slice(0, 30); saveDevice() });
    ["pf-dens", "ov-dens"].forEach(id => host.onInput(id, el => {
    DEVICE.opts.density = el.value;
    saveDevice();
    if (id === "ov-dens" && sendS) drawSend(); else host.render();
}));
    ["pf-speed", "ov-speed"].forEach(id => host.onInput(id, el => {
    DEVICE.opts.speed = +el.value;
    saveDevice();
    if (id === "ov-speed" && sendS) drawSend(); else host.render();
}));
    host.onInput("pf-photosync", el => { DEVICE.opts.photo = el.checked; saveDevice() });
    host.onInput("pf-photo", async el => {
    if (!(el.files && el.files[0])) return;
    try {
        const img = await shrinkPhoto(el.files[0]);
        host.setAvatarImg(img);
        setAcct(a => { a.avatar.photo = true; });
    } catch (x) {
        host.toast("That file could not be used as a photo.");
    }
});
    host.onInput("ov-file", el => {
        if (!(el.files && el.files[0] && recvFin)) return;
        const r = new FileReader();
        r.onload = () => recvFin(String(r.result || ""));
        r.onerror = () => host.toast("The file could not be read.");
        r.readAsText(el.files[0]);
    });
}
