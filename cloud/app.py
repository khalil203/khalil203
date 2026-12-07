"""K.LINKO JARVIS cloud worker — an always-on computer JARVIS can use from anywhere.
Runs commands, installs tools, keeps scheduled jobs. Same code on Hugging Face Spaces and an Oracle Cloud VM.
Every call (except /health) needs the X-Jarvis-Token header = env JARVIS_TOKEN."""
import hashlib, json, os, secrets, subprocess, threading, time, uuid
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

@app.middleware("http")
async def auth(request: Request, call_next):
    given = request.headers.get("x-jarvis-token", "")
    ok = secrets.compare_digest(hashlib.sha256(given.encode()).hexdigest(), TOKEN_SHA) if TOKEN_SHA else secrets.compare_digest(given, TOKEN)
    if request.method != "OPTIONS" and request.url.path not in ("/", "/health") and not ok:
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
if not os.environ.get("JARVIS_TOKEN") and not TOKEN_SHA: print("JARVIS cloud token:", TOKEN, flush=True)
