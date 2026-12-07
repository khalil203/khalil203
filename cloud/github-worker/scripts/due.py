"""Hourly: run recurring JARVIS jobs that are due, and ping other JARVIS clouds so they stay awake."""
import base64, json, subprocess, time, urllib.request
cfg = json.load(open("jobs.json"))
for url in cfg.get("ping", []):
    try: urllib.request.urlopen(url, timeout=20)
    except Exception as e: print("ping failed", url, e)
for j in cfg.get("jobs", []):
    if time.time() - j.get("last", 0) >= j["every_minutes"] * 60 - 120:
        p = subprocess.run(["bash", "-c", base64.b64decode(j["script"]).decode()], capture_output=True, text=True, timeout=3000)
        open(f"results/{j['name']}-latest.txt", "w").write((p.stdout + p.stderr)[-20000:] + f"\nexit {p.returncode}\n")
        j["last"] = time.time()
json.dump(cfg, open("jobs.json", "w"), indent=1)
