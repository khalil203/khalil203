# 🤖 K.LINKO JARVIS

Our own voice AI assistant — the main brain for work. Built from scratch, 100% ours.

**Open:** https://khalil203.github.io/khalil203/jarvis/ (phone or laptop, installable as an app)

## Start
1. Get a free key at [console.groq.com](https://console.groq.com) → API Keys.
2. Open JARVIS → ⚙ Settings → paste the key.
3. Tap the glowing core and talk — Thai or English. Tap again to stop.

## What it does
| Power | Say |
|---|---|
| Live info | "Weather in Bangkok", "Latest solar news in Thailand", "Search …", "Read this link …" |
| Memory | "Remember my client X pays on the 5th" |
| Notes & tasks | "Note: idea for New Stitches ad …", "Add a task: send quote tomorrow 10am" |
| Reminders | "Remind me in 20 minutes to call Mae Kung" |
| Connect anything | "Save my Make webhook post_facebook: https://hook.eu2.make.com/…" then "Post this on Facebook" |
| Any API | "Save connection supabase_yanisa with base URL … and key …" |
| **Builds its own tools** | "Build a tool that converts THB to USD", "Build a tool that writes 3 Thai captions and sends them to my post_facebook webhook" |
| **Trains itself** | "From now on, every caption ends with #KLINKOX", "When I say 'daily report', check tasks, weather and solar news" |
| Laptop control | "Open Canva on my laptop", "List my Downloads folder", "Run …" (needs the bridge) |

Built tools can call other tools as sub-tools. Everything it learns is in 🧠 Brain, where you can see the code and delete anything.

## Laptop bridge (PC control)
On the laptop (Python 3 installed):
```
python jarvis_bridge.py
```
Paste the printed URL and token into ⚙ Settings → Laptop bridge → Test bridge. Use Chrome or Edge.
Only runs on 127.0.0.1, needs the token, and JARVIS asks before running commands.

## Files
`index.html` UI · `app.js` brain, agent loop, voice · `tools.js` tools · `bridge/jarvis_bridge.py` laptop bridge.
Brain data stays in your browser — use ⚙ Export brain to back it up or move it to another device.
