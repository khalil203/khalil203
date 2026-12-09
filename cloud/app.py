"""K.LINKO JARVIS cloud worker — an always-on computer JARVIS can use from anywhere.
Runs commands, installs tools, keeps scheduled jobs. Same code on Hugging Face Spaces and an Oracle Cloud VM.
Every call (except /health) needs the X-Jarvis-Token header = env JARVIS_TOKEN."""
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
    embeddings: list
    live: float = 0
    real: float = 0

@app.post("/vault/seal")
def vault_seal(s: Seal):
    if not VAULT_KEY: raise HTTPException(503, "vault not configured")
    iv = secrets.token_bytes(12)
    data = _aes().encrypt(iv, json.dumps({"faces": s.faces, "brainKey": s.brainKey, "gistId": s.gistId}).encode(), None)
    _vault_cache["v"] = None
    return {"blob": json.dumps({"v": 1, "iv": base64.b64encode(iv).decode(), "data": base64.b64encode(data).decode()})}

@app.post("/vault/unlock")
def vault_unlock(u: Unlock, request: Request):
    ip = request.headers.get("x-forwarded-for", request.client.host if request.client else "?").split(",")[0]
    now = time.time(); hits = [t for t in _hits.get(ip, []) if now - t < 60]; _hits[ip] = hits + [now]
    if len(hits) >= 6 or sum(1 for e in _events if now - e["t"] < 3600 and not e["ok"]) >= 30: raise HTTPException(429, "Too many tries. Wait a minute.")
    if not VAULT_KEY or not GIST_ID: raise HTTPException(503, "Face login is not set up yet.")
    if u.live < 0.4 or u.real < 0.4: raise HTTPException(403, "Live face not confirmed.")
    v = load_vault(); best = 0.0
    for e in u.embeddings[:5]:
        for f in v["faces"]: best = max(best, human_similarity(e, f))
    ok = best >= 0.55                                                  # same bar as on the device
    _events.append({"t": now, "ok": ok, "score": best, "ip": ip}); del _events[:-200]
    if not ok: raise HTTPException(403, "Face not recognised.")
    owner = os.environ.get("JARVIS_GIST_OWNER", "khalil203")
    return {"brainKey": v["brainKey"], "gistId": v["gistId"], "raw": f"https://gist.githubusercontent.com/{owner}/{v['gistId']}/raw/", "score": best}

@app.get("/vault/events")
def vault_events(): return _events[-50:]

@app.middleware("http")
async def auth(request: Request, call_next):
    given = request.headers.get("x-jarvis-token", "")
    ok = secrets.compare_digest(hashlib.sha256(given.encode()).hexdigest(), TOKEN_SHA) if TOKEN_SHA else secrets.compare_digest(given, TOKEN)
    if request.method != "OPTIONS" and request.url.path not in ("/", "/health", "/vault/unlock") and not ok:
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
