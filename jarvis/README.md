# 🤖 K.LINKO JARVIS

Our own voice AI assistant — the main brain for work. Built from scratch, 100% ours.

**Open:** https://khalil203.github.io/khalil203/jarvis/ (phone or laptop, installable as an app)

## Interface, eyes and hands
- **Holographic core**: a particle sphere that breathes when idle, opens up when listening, swirls when thinking, ripples with its voice and turns toward you. Clock ring, live voice meter, and side panels show weather, vision, tasks and system status. Text controls only.
- **Real-time voice**: streams answers sentence by sentence. Talk over it to interrupt (best with headphones), or make a fist.
- **Face ID**: say "learn my face". It greets you by name and says "welcome back" when you come back to the screen.
- **Emotion reading**: reads your facial emotion, mirrors it on its face and softens its tone when you look tired or sad.
- **Look with camera**: "What am I holding?" or "How do I look?" takes a photo and uses Groq vision AI.
- **Hand control** (camera hidden, no preview): point and move the cursor · pinch = click · ✋ hold = mic on/off · ✊ = stop talking · 👍/👎 = yes/no · ✌ = chat · 🤟 = love you.
- **Natural voice** (optional): Kokoro neural voice for English, 90 MB download, one time.

Open-source parts: [Human](https://github.com/vladmandic/human) (MIT) for face, emotion and age · [MediaPipe](https://github.com/google-ai-edge/mediapipe) (Apache-2.0) for hand gestures · [Kokoro](https://github.com/hexgrad/kokoro) / kokoro-js (Apache-2.0) for the voice · Groq Whisper and LLMs for the brain.
Face data never leaves the device.

## Start
1. Get a free key at [console.groq.com](https://console.groq.com) → API Keys.
2. Open JARVIS → ⚙ Settings → paste the key.
3. Tap **Wake JARVIS**, allow mic and camera, and just talk, in Thai or English. Tap the face to stop it talking.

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
`index.html` UI · `core.js` holographic core · `app.js` brain, real-time voice loop · `vision.js` face and hands · `voice-hd.js` neural voice · `tools.js` tools · `bridge/jarvis_bridge.py` laptop bridge.
Brain data stays in your browser — use ⚙ Export brain to back it up or move it to another device.

## Install on every device
- **Phone / tablet / laptop browser**: Menu → Install app (iPhone: Share → Add to Home Screen; Mac Safari: File → Add to Dock).
- **Desktop app (Mac, Windows, Linux)** with full computer access built in, no Python needed:
  [download here](https://github.com/khalil203/khalil203/releases/tag/jarvis-desktop).
  Mac first launch: right-click JARVIS → Open (it is not signed by Apple). Runs in the menu bar; Cmd+Shift+J shows it.
- **Folders in the browser** (Chrome/Edge on Mac/Windows): Menu → Connect a folder. JARVIS can then list, read, write and search files there.

## Cloud (no computer needed)
- **Brain sync**: Settings → Cloud → GitHub token + passphrase. Your whole brain is encrypted (AES-256) into a private GitHub Gist and follows you to any device. New device: boot screen → "Restore my JARVIS from the cloud".
- **Cloud computers** (Settings → Cloud → Set up my cloud computers):
  - Hugging Face Space: always-on server (sleeps after ~2 idle days; JARVIS and the GitHub worker keep it awake).
  - GitHub Actions: private repo `jarvis-cloud`, fresh Ubuntu with sudo for installs and long jobs, hourly schedules.
  - Oracle Cloud Always Free VM (optional, 24/7): `cloud/oracle-install.sh`.
- **Free AI chain**: Groq → Cerebras → Mistral → Gemini → OpenRouter free → keyless backup, switching automatically when one runs out.
