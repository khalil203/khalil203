"""K.LINKO JARVIS cloud worker — an always-on computer JARVIS can use from anywhere.
Runs commands, installs tools, keeps scheduled jobs. Same code on Hugging Face Spaces and an Oracle Cloud VM.
Every call (except /health) needs the X-Jarvis-Token header = env JARVIS_TOKEN."""
import urllib.error
import base64, hashlib, json, math, os, secrets, subprocess, threading, time, urllib.request, uuid
from pathlib import Path
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

TOKEN = os.environ.get("JARVIS_TOKEN") or secrets.token_urlsafe(24)
TOKEN_SHA = os.environ.get("JARVIS_TOKEN_SHA256", "").lower()   # store only a fingerprint of the token on the host
STATE = Path(os.environ.get("JARVIS_STATE", "/data/jarvis-state.json" if Path("/data").is_dir() else "jarvis-state.json"))
WORK = Path(os.environ.get("JARVIS_WORK", Path.home() / "work")); WORK.mkdir(parents=True, exist_ok=True)
MAX = 12000
app = FastAPI(title="JARVIS cloud")
app.add_middleware(CORSMiddleware, allow_origins=["https://khalil203.github.io"], allow_methods=["*"], allow_headers=["*"])
lock = threading.Lock()
state = {"jobs": {}, "schedules": {}}
try: state.update(json.loads(STATE.read_text()))
except Exception: pass

def save():
    with lock:
        state["jobs"] = dict(list(state["jobs"].items())[-50:])        # keep the last 50 results
        STATE.write_text(json.dumps(state))

def clip(s): return s if len(s) <= MAX else s[:3000] + "\n...[cut]...\n" + s[-(MAX - 3000):]

def execute(script, timeout):
    try:
        p = subprocess.run(["bash", "-lc", script], cwd=WORK, capture_output=True, text=True, timeout=timeout)
        return {"exit": p.returncode, "output": clip((p.stdout + "\n" + p.stderr).strip())}
    except subprocess.TimeoutExpired as e:
        return {"exit": -1, "output": clip(f"Timed out after {timeout}s\n{e.stdout or ''}")}

class Run(BaseModel):
    script: str
    timeout: int = 600
    background: bool = False

class Schedule(BaseModel):
    name: str
    every_minutes: int
    script: str

# ── Face vault: lets JARVIS open on a NEW device with Linko's face only ──────────────
# The vault (face templates + the key that unlocks the encrypted brain) is sealed with JARVIS_VAULT_KEY,
# stored as vault.enc.json in the private brain gist, and only opened here, after a face match.
VAULT_KEY = (base64.b64decode(os.environ["JARVIS_VAULT_KEY"]) if os.environ.get("JARVIS_VAULT_KEY")
             else hashlib.sha256(b"jarvis-vault:" + TOKEN_SHA.encode()).digest() if TOKEN_SHA else None)   # derived from the server-only fingerprint
GIST_ID = os.environ.get("JARVIS_GIST_ID", "")
_vault_cache, _hits, _events = {"t": 0, "v": None}, {}, []
_challenges = {}

def _aes():
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    return AESGCM(VAULT_KEY)

def human_similarity(a, b, multiplier=25, lo=0.2, hi=0.8):          # same formula as the Human face library
    if len(a) != len(b): return 0.0
    dist = round(100 * multiplier * sum((x - y) ** 2 for x, y in zip(a, b))) / 100
    if dist == 0: return 1.0
    norm = (1 - math.sqrt(dist) / 100 - lo) / (hi - lo)
    return round(100 * max(min(norm, 1), 0)) / 100

def load_vault():
    if _vault_cache["v"] and time.time() - _vault_cache["t"] < 300: return _vault_cache["v"]
    owner = os.environ.get("JARVIS_GIST_OWNER", "khalil203")            # raw file links are not rate-limited like the API
    url = f"https://gist.githubusercontent.com/{owner}/{GIST_ID}/raw/vault.enc.json?t={int(time.time())}"
    try: raw = urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "jarvis-cloud"}), timeout=20).read().decode()
    except Exception: raise HTTPException(503, "Face login is not ready yet. Open JARVIS once on a signed-in device.")
    e = json.loads(raw)
    v = json.loads(_aes().decrypt(base64.b64decode(e["iv"]), base64.b64decode(e["data"]), None))
    _vault_cache.update(t=time.time(), v=v); return v

class Seal(BaseModel):
    faces: list
    brainKey: str
    gistId: str

class Unlock(BaseModel):
    challengeId: str
    embeddings: list[list[float]]
    live: float = 0
    real: float = 0

def _client_ip(request: Request):
    return request.headers.get("x-forwarded-for", request.client.host if request.client else "?").split(",")[0].strip()

@app.post("/vault/challenge")
def vault_challenge(request: Request):
    """Issue a short-lived, single-use nonce to prevent replaying a captured unlock request."""
    ip = _client_ip(request); now = time.time()
    bucket = {k: expiry for k, expiry in _challenges.get(ip, {}).items() if expiry > now}
    if len(bucket) >= 5: raise HTTPException(429, "Too many pending face challenges.")
    challenge_id = secrets.token_urlsafe(24)
    bucket[challenge_id] = now + 60
    _challenges[ip] = bucket
    return {"challengeId": challenge_id, "expiresIn": 60}

@app.post("/vault/seal")
def vault_seal(s: Seal):
    if not VAULT_KEY: raise HTTPException(503, "vault not configured")
    iv = secrets.token_bytes(12)
    data = _aes().encrypt(iv, json.dumps({"faces": s.faces, "brainKey": s.brainKey, "gistId": s.gistId}).encode(), None)
    _vault_cache["v"] = None
    return {"blob": json.dumps({"v": 1, "iv": base64.b64encode(iv).decode(), "data": base64.b64encode(data).decode()})}

@app.post("/vault/unlock")
def vault_unlock(u: Unlock, request: Request):
    ip = _client_ip(request)
    now = time.time(); hits = [t for t in _hits.get(ip, []) if now - t < 60]; _hits[ip] = hits + [now]
    if len(hits) >= 6 or sum(1 for e in _events if now - e["t"] < 3600 and not e["ok"]) >= 30:
        raise HTTPException(429, "Too many tries. Wait a minute.")
    if not VAULT_KEY or not GIST_ID: raise HTTPException(503, "Face login is not set up yet.")
    issued = _challenges.get(ip, {}).pop(u.challengeId, None)
    if not issued or issued < now: raise HTTPException(403, "Face challenge expired or already used. Start a new scan.")
    samples = u.embeddings
    if not 2 <= len(samples) <= 5: raise HTTPException(400, "Two to five fresh face samples are required.")
    size = len(samples[0])
    if not 64 <= size <= 4096 or any(len(e) != size or not all(math.isfinite(x) for x in e) for e in samples):
        raise HTTPException(400, "Invalid face sample data.")
    if any(sum((a - b) ** 2 for a, b in zip(samples[i], samples[j])) <= 1e-10
           for i in range(len(samples)) for j in range(i + 1, len(samples))):
        raise HTTPException(403, "Repeated face frame rejected. Please scan again.")
    if not math.isfinite(u.live) or not math.isfinite(u.real) or u.live < 0.55 or u.real < 0.55: raise HTTPException(403, "Live face not confirmed.")
    v = load_vault(); best = 0.0; verified = False
    for face in v["faces"]:
        scores = [human_similarity(sample, face) for sample in samples]
        matched = [score for score in scores if score >= 0.55]
        if len(matched) >= 2:
            verified = True
            best = max(best, min(matched))  # both independent frames must match the same enrolled face
    _events.append({"t": now, "ok": verified, "score": best, "ip": ip}); del _events[:-200]
    if not verified: raise HTTPException(403, "Face not recognised in both fresh samples.")
    owner = os.environ.get("JARVIS_GIST_OWNER", "khalil203")
    return {"brainKey": v["brainKey"], "gistId": v["gistId"], "raw": f"https://gist.githubusercontent.com/{owner}/{v['gistId']}/raw/", "score": best}

@app.get("/vault/events")
def vault_events(): return _events[-50:]

@app.middleware("http")
async def auth(request: Request, call_next):
    given = request.headers.get("x-jarvis-token", "")
    ok = secrets.compare_digest(hashlib.sha256(given.encode()).hexdigest(), TOKEN_SHA) if TOKEN_SHA else secrets.compare_digest(given, TOKEN)
    if request.method != "OPTIONS" and request.url.path not in ("/", "/health", "/vault/challenge", "/vault/unlock") and not ok:
        from fastapi.responses import PlainTextResponse
        return PlainTextResponse("Bad token", status_code=401)
    return await call_next(request)

@app.get("/")
@app.get("/health")
def health():
    return {"ok": True, "name": "JARVIS cloud", "time": time.time(), "schedules": len(state["schedules"])}

@app.post("/run")
def run(r: Run):
    if not r.background: return execute(r.script, min(r.timeout, 3600))
    jid = uuid.uuid4().hex[:8]; state["jobs"][jid] = {"status": "running", "started": time.time()}; save()
    def go():
        state["jobs"][jid] = {"status": "done", **execute(r.script, min(r.timeout, 6 * 3600))}; save()
    threading.Thread(target=go, daemon=True).start()
    return {"job": jid, "status": "running"}

# ── Device relay: control any linked computer or phone from any other device.
# A device with local control (desktop app, Android app) waits here for commands; any JARVIS can send it one.
_devices, _queues, _results, _relay_cv = {}, {}, {}, threading.Condition()
class Hello(BaseModel): device: str; platform: str = ""
class Cmd(BaseModel): device: str; action: str; arg: str = ""; content: str = ""
class Result(BaseModel): id: str; out: str

@app.post("/relay/hello")
def relay_hello(h: Hello):
    _devices[h.device[:40]] = {"platform": h.platform[:60], "seen": time.time()}; return {"ok": True}

@app.get("/relay/devices")
def relay_devices():
    t = time.time(); return [{"device": d, "platform": v["platform"], "online": t - v["seen"] < 90} for d, v in _devices.items() if t - v["seen"] < 7 * 86400]

@app.get("/relay/next")
def relay_next(device: str, wait: int = 25):
    device = device[:40]; _devices.setdefault(device, {"platform": "", "seen": 0})["seen"] = time.time(); end = time.time() + min(wait, 25)
    with _relay_cv:
        while not _queues.get(device) and time.time() < end: _relay_cv.wait(end - time.time())
        return _queues[device].pop(0) if _queues.get(device) else {}

@app.post("/relay/result")
def relay_result(r: Result):
    with _relay_cv: _results[r.id] = r.out[:20000]; _relay_cv.notify_all()
    return {"ok": True}

@app.post("/relay/cmd")
def relay_cmd(c: Cmd):
    d = _devices.get(c.device[:40])
    if not d or time.time() - d["seen"] > 90: raise HTTPException(404, f"{c.device} is offline. Open JARVIS on it (desktop or Android app).")
    cid = uuid.uuid4().hex[:10]; end = time.time() + 75
    with _relay_cv:
        _queues.setdefault(c.device[:40], []).append({"id": cid, "action": c.action, "arg": c.arg, "content": c.content}); _relay_cv.notify_all()
        while cid not in _results and time.time() < end: _relay_cv.wait(end - time.time())
        out = _results.pop(cid, None)
    if out is None: raise HTTPException(504, f"{c.device} did not answer in time.")
    return {"out": out}

# ── Web access for JARVIS research (browsers cannot read most sites directly)
import html as _html, re as _re, urllib.parse as _up
_UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36", "Accept-Language": "en-US,en;q=0.9,th;q=0.8"}
def _get(url, data=None, timeout=20):
    req = urllib.request.Request(url, data=data, headers=_UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        raw = r.read(3_000_000); ctype = r.headers.get("content-type", "")
    m = _re.search(r"charset=([\w-]+)", ctype); return raw.decode(m.group(1) if m else "utf-8", "replace"), ctype
def _text(h):
    h = _re.sub(r"(?is)<(script|style|noscript|svg|nav|footer|header|form|iframe)[^>]*>.*?</\1>", " ", h)
    h = _re.sub(r"(?i)<br\s*/?>|</(p|div|li|h[1-6]|tr|section|article)>", "\n", h)
    h = _re.sub(r"(?i)<a [^>]*href=\"(https?://[^\"]+)\"[^>]*>(.*?)</a>", lambda m: f"{m.group(2)} ({m.group(1)})" if len(m.group(2)) < 120 else m.group(2), h)
    t = _html.unescape(_re.sub(r"<[^>]+>", " ", h))
    return "\n".join(l.strip() for l in _re.sub(r"[ \t\r\f\v]+", " ", t).split("\n") if l.strip())

@app.get("/web/search")
def web_search(q: str, n: int = 10):
    out = []
    try:
        h, _ = _get("https://html.duckduckgo.com/html/", _up.urlencode({"q": q, "kl": "wt-wt"}).encode())
        for m in _re.finditer(r'(?s)class="result__a" href="([^"]+)"[^>]*>(.*?)</a>.*?class="result__snippet"[^>]*>(.*?)</a>', h):
            u = m.group(1); u = _up.parse_qs(_up.urlparse(u).query).get("uddg", [u])[0]
            out.append({"title": _text(m.group(2)), "url": u, "snippet": _text(m.group(3))})
    except Exception: pass
    if not out:
        try:
            h, _ = _get("https://www.bing.com/search?" + _up.urlencode({"q": q}))
            for chunk in h.split('<li class="b_algo"')[1:]:
                a = _re.search(r'(?s)<h2[^>]*>\s*<a[^>]*href="(https?://[^"]+)"[^>]*>(.*?)</a>', chunk); p = _re.search(r'(?s)<p[^>]*>(.*?)</p>', chunk)
                if not a: continue
                u = _html.unescape(a.group(1)); enc = _up.parse_qs(_up.urlparse(u).query).get("u", [""])[0]
                if enc.startswith("a1"):
                    try: u = base64.urlsafe_b64decode(enc[2:] + "=" * (-len(enc[2:]) % 4)).decode()
                    except Exception: pass
                out.append({"title": _text(a.group(2)), "url": u, "snippet": _text(p.group(1)) if p else ""})
        except Exception: pass
    return out[:max(1, min(n, 20))]

@app.get("/web/read")
def web_read(url: str):
    if not _re.match(r"^https?://", url) or _re.match(r"^https?://(localhost|127\.|10\.|192\.168\.|169\.254\.)", url): raise HTTPException(400, "Bad url")
    try: h, ctype = _get(url)
    except Exception as e: raise HTTPException(502, f"Could not open the page: {e}")
    title = _re.search(r"(?is)<title[^>]*>(.*?)</title>", h)
    return {"url": url, "title": _html.unescape(title.group(1).strip()) if title else "", "text": (_text(h) if "html" in ctype or "<html" in h[:500].lower() else h)[:60000]}

class Proxy(BaseModel): url: str; method: str = "GET"; headers: dict = {}; body: str | None = None
@app.post("/web/fetch")
def web_fetch(p: Proxy):
    """Lets JARVIS's own tools call any web API the browser blocks (CORS)."""
    if not _re.match(r"^https?://", p.url) or _re.match(r"^https?://(localhost|127\.|0\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)", p.url): raise HTTPException(400, "Bad url")
    req = urllib.request.Request(p.url, data=p.body.encode() if p.body is not None else None, method=p.method.upper(), headers={**_UA, **{k: v for k, v in p.headers.items() if k.lower() not in ("host", "content-length")}})
    try:
        with urllib.request.urlopen(req, timeout=30) as r: status, hdrs, raw = r.status, dict(r.headers), r.read(5_000_000)
    except urllib.error.HTTPError as e: status, hdrs, raw = e.code, dict(e.headers), e.read(1_000_000)
    except Exception as e: raise HTTPException(502, str(e))
    ctype = hdrs.get("Content-Type", hdrs.get("content-type", ""))
    text = _re.search(r"text|json|xml|javascript|csv|html", ctype) is not None
    return {"status": status, "contentType": ctype, "body": raw.decode("utf-8", "replace") if text else base64.b64encode(raw).decode(), "base64": not text}

@app.get("/jobs/{jid}")
def job(jid: str):
    if jid not in state["jobs"]: raise HTTPException(404, "no such job")
    return state["jobs"][jid]

@app.get("/schedules")
def schedules(): return state["schedules"]

@app.post("/schedules")
def add_schedule(s: Schedule):
    state["schedules"][s.name] = {"every_minutes": max(1, s.every_minutes), "script": s.script, "last": 0, "result": None}; save()
    return {"ok": True}

@app.delete("/schedules/{name}")
def del_schedule(name: str):
    state["schedules"].pop(name, None); save(); return {"ok": True}

def scheduler():
    while True:
        for name, s in list(state["schedules"].items()):
            if time.time() - s.get("last", 0) >= s["every_minutes"] * 60:
                s["last"] = time.time(); s["result"] = execute(s["script"], 1800); s["ran_at"] = time.time(); save()
        time.sleep(30)

threading.Thread(target=scheduler, daemon=True).start()

def stay_awake():   # free Render servers sleep after 15 idle minutes; a ping through the public URL every 10 minutes keeps it on
    url = os.environ.get("RENDER_EXTERNAL_URL")
    while url:
        time.sleep(600)
        try: urllib.request.urlopen(url + "/health", timeout=30).read()
        except Exception: pass
threading.Thread(target=stay_awake, daemon=True).start()
if not os.environ.get("JARVIS_TOKEN") and not TOKEN_SHA: print("JARVIS cloud token:", TOKEN, flush=True)
