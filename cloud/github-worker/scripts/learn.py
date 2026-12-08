"""JARVIS daily learning — free only: DuckDuckGo search, r.jina.ai page reader, keyless Pollinations AI.
Reads topics from learn.json, writes knowledge/latest.json + a dated copy."""
import datetime, html, json, os, re, time, urllib.parse, urllib.request

UA = {"User-Agent": "Mozilla/5.0 (JARVIS learning bot)"}
def get(url, timeout=25, data=None, headers=None):
    req = urllib.request.Request(url, data=data, headers={**UA, **(headers or {})})
    return urllib.request.urlopen(req, timeout=timeout).read().decode("utf-8", "replace")

def search(q, n=6):
    page = get("https://html.duckduckgo.com/html/?q=" + urllib.parse.quote(q))
    out = []
    for m in re.finditer(r'class="result__a"[^>]*href="([^"]+)"[^>]*>(.*?)</a>.*?class="result__snippet"[^>]*>(.*?)</', page, re.S):
        href = urllib.parse.parse_qs(urllib.parse.urlparse(html.unescape(m.group(1))).query).get("uddg", [html.unescape(m.group(1))])[0]
        out.append({"url": href, "title": re.sub("<.*?>", "", html.unescape(m.group(2))), "snippet": re.sub("<.*?>", "", html.unescape(m.group(3)))})
        if len(out) >= n: break
    return out

def bing(q, n=6):
    page = get("https://www.bing.com/search?setlang=en&q=" + urllib.parse.quote(q))
    out = []
    for m in re.finditer(r'<li class="b_algo".*?<a[^>]+href="(http[^"]+)"[^>]*>(.*?)</a>.*?<p[^>]*>(.*?)</p>', page, re.S):
        out.append({"url": html.unescape(m.group(1)), "title": re.sub("<.*?>", "", html.unescape(m.group(2))), "snippet": re.sub("<.*?>", "", html.unescape(m.group(3)))})
        if len(out) >= n: break
    return out

def find(q):
    for engine in (search, bing):
        try:
            r = engine(q)
            if r: return r
        except Exception as e: print("search engine failed", engine.__name__, e)
    return []

def read(url):
    try: return get("https://r.jina.ai/" + url, timeout=30, headers={"X-Return-Format": "text"})[:4000]
    except Exception: return ""

def ai(prompt):
    body = json.dumps({"model": "openai", "messages": [{"role": "user", "content": prompt}], "temperature": 0.4}).encode()
    for attempt in range(3):
        try:
            r = json.loads(get("https://text.pollinations.ai/openai", timeout=120, data=body, headers={"Content-Type": "application/json"}))
            return r["choices"][0]["message"]["content"]
        except Exception as e:
            print("ai retry", attempt, e); time.sleep(10)
    return ""

def as_json(text):
    m = re.search(r"\{.*\}", text or "", re.S)
    try: return json.loads(m.group(0)) if m else None
    except Exception: return None

cfg = json.load(open("learn.json")) if os.path.exists("learn.json") else {}
topics = [os.environ["TOPIC"]] if os.environ.get("TOPIC") else cfg.get("topics", [])
mission = cfg.get("mission", "Help the owner make money online with zero spending, using only free and open-source tools.")
notes = []
for t in topics:
    try:
        res = find(t + " " + str(datetime.date.today().year))
        pages = [read(r["url"]) for r in res[:2]]
        notes.append({"topic": t, "results": res, "pages": [p[:2500] for p in pages if p]})
        print("researched:", t, len(res))
    except Exception as e:
        print("skip", t, e)

prompt = f"""You are the self-learning module of JARVIS, a personal AI assistant. Mission: {mission}
Today is {datetime.date.today()}. Here is fresh research from the web (titles, snippets, page extracts):
{json.dumps(notes)[:24000]}

Return ONLY JSON with this shape:
{{"briefing": "5 short bullet lines, plain text, the most useful news today",
 "insights": ["durable facts worth remembering (max 8)"],
 "skills": [{{"name": "short-name", "instruction": "a reusable rule or step-by-step playbook JARVIS should follow, concrete and free-only"}}],
 "money_ideas": ["concrete ways to earn online with zero cost (max 5)"],
 "tool_ideas": ["free/open-source tools or features JARVIS could build or use (max 5)"],
 "sources": ["urls you relied on"]}}
Max 4 skills. Never recommend paid services or subscriptions."""
k = as_json(ai(prompt)) or {"briefing": "Learning AI was unavailable today.", "insights": [], "skills": [], "money_ideas": [], "tool_ideas": [], "sources": []}
k["date"] = str(datetime.date.today()); k["topics"] = topics
os.makedirs("knowledge", exist_ok=True)
for f in ("knowledge/latest.json", f"knowledge/{k['date']}.json"):
    json.dump(k, open(f, "w"), indent=1, ensure_ascii=False)
print(json.dumps(k, indent=1, ensure_ascii=False)[:1500])
