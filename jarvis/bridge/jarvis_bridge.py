"""K.LINKO JARVIS — laptop bridge.

Lets the JARVIS web app control this computer: run commands, open apps/files/URLs,
read/write files, clipboard. Python 3.8+ standard library only. No install needed.

    python jarvis_bridge.py            # then paste the printed token into JARVIS ⚙ Settings

Security: listens on 127.0.0.1 only, requires the secret token on every call,
and only answers pages from ALLOWED_ORIGINS.
"""
import json, os, platform, secrets, shutil, subprocess, sys, time, webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

PORT = int(os.environ.get("JARVIS_PORT", "8765"))
ALLOWED_ORIGINS = {"https://khalil203.github.io", "http://localhost:8000", "http://127.0.0.1:8000"}
TOKEN_FILE = Path.home() / ".jarvis_bridge_token"
TOKEN = TOKEN_FILE.read_text().strip() if TOKEN_FILE.exists() else secrets.token_urlsafe(24)
TOKEN_FILE.write_text(TOKEN)
MAX = 8000


def _clip(s):
    s = s or ""
    return s if len(s) <= MAX else s[:MAX] + "\n...[cut]"


def _open(target):
    if target.startswith(("http://", "https://")):
        webbrowser.open(target)
    elif sys.platform == "win32":
        os.startfile(target)  # file, folder or app name registered with Windows
    elif sys.platform == "darwin":
        subprocess.Popen(["open", target] if os.path.exists(target) else ["open", "-a", target])
    else:
        subprocess.Popen(["xdg-open", target] if os.path.exists(target) else [target])
    return f"Opened {target}"


def _clipboard(text=None):
    if sys.platform == "win32":
        cmd_get, cmd_set = ["powershell", "-NoProfile", "Get-Clipboard"], ["clip"]
    elif sys.platform == "darwin":
        cmd_get, cmd_set = ["pbpaste"], ["pbcopy"]
    else:
        cmd_get, cmd_set = ["xclip", "-o", "-selection", "clipboard"], ["xclip", "-selection", "clipboard"]
    if text is None:
        return subprocess.run(cmd_get, capture_output=True, text=True, timeout=10).stdout
    subprocess.run(cmd_set, input=text, text=True, timeout=10, check=True)
    return "Clipboard set."


def handle(action, arg, content):
    if action == "info":
        return (f"Connected to {platform.node()} — {platform.system()} {platform.release()}, "
                f"Python {platform.python_version()}, home {Path.home()}, "
                f"free disk {shutil.disk_usage(Path.home()).free // 2**30} GB")
    if action == "run":
        p = subprocess.run(arg, shell=True, capture_output=True, text=True, timeout=120, cwd=Path.home())
        return _clip(f"exit {p.returncode}\n{p.stdout}\n{p.stderr}".strip())
    if action == "open":
        return _open(arg)
    if action == "read_file":
        return _clip(Path(arg).expanduser().read_text(errors="replace"))
    if action == "write_file":
        f = Path(arg).expanduser()
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(content)
        return f"Wrote {len(content)} chars to {f}"
    if action == "list_dir":
        d = Path(arg or "~").expanduser()
        return _clip("\n".join(("[dir] " if x.is_dir() else "") + x.name for x in sorted(d.iterdir())))
    if action == "delete":   # moved to ~/JARVIS-Trash, so it can be recovered
        src = Path(arg).expanduser().resolve()
        if src in (Path.home().resolve(), Path("/")) or not src.exists(): return f"Not deleted: {src} does not exist or is protected."
        trash = Path.home() / "JARVIS-Trash"; trash.mkdir(exist_ok=True)
        dest = trash / f"{int(time.time())}-{src.name}"; shutil.move(str(src), dest)
        return f"Moved {src} to {dest} (recoverable)."
    if action == "move":
        dst = Path(content).expanduser(); dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.move(str(Path(arg).expanduser()), dst); return f"Moved to {dst}"
    if action == "copy":
        src, dst = Path(arg).expanduser(), Path(content).expanduser(); dst.parent.mkdir(parents=True, exist_ok=True)
        (shutil.copytree if src.is_dir() else shutil.copy2)(src, dst); return f"Copied to {dst}"
    if action == "mkdir":
        Path(arg).expanduser().mkdir(parents=True, exist_ok=True); return f"Folder ready: {arg}"
    if action == "search":   # arg = folder, content = part of the name
        root, q, out = Path(arg or "~").expanduser(), (content or "").lower(), []
        for dp, dns, fns in os.walk(root):
            dns[:] = [d for d in dns if not d.startswith(".") and d not in ("node_modules", "Library")]
            out += [os.path.join(dp, n) for n in dns + fns if q in n.lower()]
            if len(out) >= 100: break
        return _clip("\n".join(out[:100]) or "No matches.")
    if action == "clipboard_get":
        return _clip(_clipboard())
    if action == "clipboard_set":
        return _clipboard(content)
    return f"Unknown action {action}"


class Bridge(BaseHTTPRequestHandler):
    def _cors(self):
        origin = self.headers.get("Origin", "")
        if origin in ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Jarvis-Token")
            self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
            self.send_header("Access-Control-Allow-Private-Network", "true")

    def _reply(self, code, text):
        body = text.encode()
        self.send_response(code)
        self._cors()
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_POST(self):
        if self.path != "/cmd":
            return self._reply(404, "not found")
        if not secrets.compare_digest(self.headers.get("X-Jarvis-Token", ""), TOKEN):
            return self._reply(401, "Bad token. Copy it from the bridge window into JARVIS settings.")
        try:
            data = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
            print(f"> {data.get('action')} {str(data.get('arg', ''))[:80]}")
            self._reply(200, handle(data.get("action", ""), data.get("arg", ""), data.get("content", "")))
        except subprocess.TimeoutExpired:
            self._reply(200, "Command timed out after 120 s.")
        except Exception as e:  # report every failure back to JARVIS instead of crashing
            self._reply(200, f"Error: {e}")

    def log_message(self, *a):
        pass


if __name__ == "__main__":
    print("JARVIS bridge online")
    print(f"  URL:   http://127.0.0.1:{PORT}")
    print(f"  Token: {TOKEN}")
    print("Paste both into JARVIS > Settings > Laptop bridge. Ctrl+C to stop.")
    ThreadingHTTPServer(("127.0.0.1", PORT), Bridge).serve_forever()
