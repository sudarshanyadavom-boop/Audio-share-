<p align="center">
  <img src="docs/icon-256.png" width="128" alt="Audio Share icon">
</p>

<h1 align="center">Audio Share 🍿</h1>
<p align="center"><b>Movie night on your own headphones.</b><br>
Stream your laptop's sound to every phone on your Wi-Fi, so each person listens on their own headphones or phone speaker, with low delay and the picture still in sync.</p>

<p align="center">
  <img src="docs/screenshots/host-live-chat.png" width="860" alt="Host page with QR code, listeners and chat">
</p>

---

## 🤔 Have you ever…

…wanted a late-night movie with your partner or friends, but **the speakers are too loud for the neighbours**, or the neighbours are too loud for you?

You could use headphones, but **one laptop connects to only one pair of headphones**.

Nowadays **everyone already has a phone and their own earphones**. Audio Share turns each phone into a personal speaker:

- 🎧 Want earphones? Plug them into your phone.
- 🔊 Prefer the speaker? Unplug, and your phone's speaker plays it.
- 🔉 Too soft or too loud? Everyone has their **own volume slider**.

Everyone watches the same screen. **Up to 9 people** (6 by default) listen on their own phones. No app to install: friends just **scan a QR code**.

<p align="center">
  <img src="docs/screenshots/phone-screens.png" width="860" alt="Phone screens: waiting room, listening, chat">
</p>

---

## ✨ Features

**Sound**
- 🎵 **Live laptop sound to phones** over your home Wi-Fi (WebRTC, Opus **stereo**, 128 kbps, 10 ms packets)
- ⚡ **Low delay:** about 70–90 ms on the network, which is not noticeable for movies (YouTube, VLC, Netflix in Chrome…)
- 🎚️ **Fast** sound path (Web Audio) and **Normal** path, switchable on the phone
- 🤝 **Phone matching:** faster phones wait a little so everyone hears the same moment. One very slow phone can't drag everyone down.
- 📊 Live **delay meter** per phone, on the phone and on the host page

**Joining and security**
- 📱 **QR code** plus a **4-digit room code** (new random code on every start; **Shuffle** or **Set** your own)
- ✅ The host **approves every person** (Allow / Deny / **Allow all**) and can **Remove** anyone
- 🔒 5 wrong codes = that device is blocked for 60 s; the host page only opens **on the laptop itself**
- 🧱 Works only on your **local network**: no internet, no accounts, no cloud, nothing saved
- 📤 **Share link** under the QR (WhatsApp, Email, any app, Copy)

**Chat (like a meeting chat, audio-only)**
- 💬 **Group chat** and **private messages** to one person or the host
- 🙏 One-tap Hinglish quick messages: *"Bhai andar daal de 🙏", "Knock knock, tera baap aaya 😎", "Popcorn ready hai? 🍿"…*
- 🚪 People in the **waiting room** can knock, and the host can reply to them
- 👑 Host powers: **chat On/Off**, **Mute** a person
- 🫧 **Nothing is stored:** when the server stops, every message is gone

**Helpful and fun**
- 🩺 **Sound check** on every phone: *"Good going!"*, or a clear fix (Wi-Fi, Bluetooth, battery saver, blocked autoplay…)
- 🏥 **Health check** on the host page for every phone
- 🍿 A cast of popcorn characters:
  - waiting room: *"Ram Ram Bhai Sarya ne!"*
  - removed: *"Hat saale! 🥾"*
  - movie over: *"Chal ghar ja ab! 🏠"*
  - code changed: *"Itne mein itna hi milega!"*
  - left the room: *"Tussi ja rahe ho?"*
  - Wi-Fi trouble: *"Bhai iska koi Wi-Fi theek karao…"*
- 🪟 **One-click Windows app** (`AudioShare.exe`) with its own icon, plus a **Stop** button that shuts everything down

| Waiting for approval | Removed by host | Movie over |
|---|---|---|
| <img src="docs/screenshots/host-requests.png" width="300"> | <img src="docs/screenshots/hat-saale.png" width="300"> | <img src="docs/screenshots/chal-ghar-ja.png" width="300"> |

| Code changed / left the room | Wi-Fi trouble |
|---|---|
| <img src="docs/screenshots/itne-mein-and-tussi.png" width="420"> | <img src="docs/screenshots/wifi-joke.png" width="420"> |

---

## 🧠 How it works

```
 ┌──────────────── Laptop (Windows) ────────────────┐
 │  Movie (VLC / YouTube / Netflix)                 │
 │        │ system sound                            │
 │        ▼                                         │
 │  Host page in Chrome ──getDisplayMedia()──►      │
 │        │  WebRTC (Opus stereo)                   │        Phones on the same Wi-Fi
 │        ├──────────────────────────────────────────────►  📱 Ram   (headphones)
 │        ├──────────────────────────────────────────────►  📱 Priya (speaker)
 │        └──────────────────────────────────────────────►  📱 Arjun (earphones)
 │                                                  │
 │  Node.js server (server.js)                      │
 │   • serves the pages + QR code                   │
 │   • WebSocket "signaling": room code, approvals, │
 │     connection setup, chat relay                 │
 └──────────────────────────────────────────────────┘
```

- **server.js:** a small Node.js server (`http` plus `ws`). It never touches the audio itself. It only introduces the laptop to each phone, checks the room code, passes chat messages along, and serves the pages.
- **public/host.html:** runs in Chrome on the laptop. It captures the system sound and opens one WebRTC connection per phone.
- **public/listen.html:** the phone page: join, waiting room, live sound, chat and Sound check.

---

## 🚀 Quick start

**You need:** a Windows laptop with **Chrome**, **Node.js 25 or newer** ([nodejs.org](https://nodejs.org)), and phones on the **same Wi-Fi** (5 GHz is best).

```powershell
git clone https://github.com/<your-username>/audio-share.git
cd audio-share
npm install
npm start
```

1. Chrome opens the **host page**. Click **Start sharing**, choose **Entire screen**, and turn on **Also share system audio**.
2. Friends **scan the QR code** (or open the link), type their name, and wait.
3. Click **Allow**, then play your movie. 🍿

### 🔥 Allow phones through the Windows Firewall (one time)

If phones show `ERR_CONNECTION_TIMED_OUT`, open **PowerShell as Administrator** and run:

```powershell
New-NetFirewallRule -DisplayName "Audio Share (port 3000)" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow -Profile Private
```

This opens port 3000 **on Private (home) networks only**, never on public Wi-Fi.
To undo it: `Remove-NetFirewallRule -DisplayName "Audio Share (port 3000)"`

If Windows asks about **Private / Public** networks for `AudioShare.exe`, tick **Private only**.

### 🪟 Build the one-click `AudioShare.exe`

```powershell
npm run build
```

This bundles the server ([esbuild](https://esbuild.github.io)) and builds a [Node Single Executable Application](https://nodejs.org/api/single-executable-applications.html) with the pages inside. It also stamps the icon onto a **copy** of your `node.exe`: `scripts/make-icon-node.js` only *reads* your Node install. Copy `AudioShare.exe` anywhere and double-click it.

---

## 🩺 Troubleshooting

| Problem | Fix |
|---|---|
| `npm` says *"running scripts is disabled"* | `Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned` (undo with `-ExecutionPolicy Undefined`), or use `npm.cmd` |
| Phone: *site can't be reached / TIMED_OUT* | Add the firewall rule above; make sure the phone is on the **same Wi-Fi** (not mobile data) |
| Laptop shows **two addresses** | Pick the Wi-Fi one in the dropdown under the QR code (the QR already prefers Wi-Fi) |
| One phone is **way behind** (200–400 ms) | Usually a **USB-C headphone adapter** or **Bluetooth**. Use the 3.5 mm jack or the phone speaker |
| Sound late on one phone | Turn off sound effects (Dolby Atmos, Mi Sound…) and **Battery saver**, and move closer to the router |
| No sound, bars not moving | Tap **Tap to start sound** (autoplay was blocked) and check the phone isn't on silent |
| Phone disconnects when the screen turns off | Set **Screen timeout to 30 min / Never** and keep the page open |
| Picture and sound slightly off in VLC | VLC: *Tools → Track Synchronization → Audio delay* (we measured about +200 ms end to end in a flash-and-beep test) |
| Friends hear **other apps** (VLC + YouTube) | Windows shares *all* system sound. Movie in Chrome? Pick **Chrome Tab** (only that tab's sound). Using VLC? Mute other apps in **Volume mixer** (right-click 🔊) |
| Shared link isn't blue in WhatsApp | WhatsApp doesn't make **local** addresses clickable. Copy it into Chrome, or scan the QR |
| Build error *"Cannot read single executable configuration"* | Run the build from the project folder (`npm run build` handles the full path for you) |

---

## 📚 Lessons learned while building it

This was a **learning project**. These are the real problems we hit and what fixed them:

1. **Firewall pop-up never appeared**, so phones just timed out. Fixed with an explicit inbound rule, *Private profile only*.
2. **Two network adapters** (Wi-Fi plus a virtual one) meant the QR pointed at the wrong address. Now the server ranks Wi-Fi addresses first and lets you switch.
3. **"Low delay" isn't just the network.** The meter said 66–86 ms, but a **flash-and-beep test video** showed about 200 ms end to end (capture plus phone output). Humans notice late sound at about **125 ms** ([ITU-R BT.1359](https://www.itu.int/rec/R-REC-BT.1359)), so we shortened Opus packets to **10 ms**, added a **Web Audio "Fast" path**, and made phones **match** each other.
4. **A USB-C headphone adapter** on one phone added 230–400 ms and swallowed short beeps, because its chip sleeps on silence. The 3.5 mm jack fixed it instantly.
5. **One slow phone shouldn't slow everyone down.** Phones over 200 ms are left out of matching and get a fix-it tip instead.
6. **Muting the laptop still streams sound**, because Windows captures before the volume control. That's handy for a silent room.
7. **Stereo turned out to be mono!** The laptop asked to *send* stereo, but the phone never asked to *receive* it. Both sides must ask (`stereo=1` in each side's SDP), and the track is marked as **music** so it isn't handled like a voice call. We proved the fix with a left-ear-only test tone.
8. **The exe kept old code** because only the second build step was re-run. Now `npm run build` always bundles first.
9. **"Stop" only worked while sharing**, because the WebSocket opens on Start. Added a laptop-only `POST /shutdown` fallback.
10. **The waiting room didn't get "Everyone" messages.** Host broadcasts now reach waiting people too, while friends still can't message them.
11. **CSS `display:flex` beats the `hidden` attribute.** Several "hidden" boxes kept showing until we added explicit `[hidden]{display:none}` rules.

---

## 🔐 Security and privacy

- Runs only on **your local network**. Nothing is sent to the internet, and there are no accounts, tracking or cloud.
- Random **room code** every start, a **lockout** after 5 wrong tries, and **host approval** for every person.
- The host page, QR code and Stop only work **from the laptop itself**.
- Only the app's own pages are served. Names and messages are shown as **plain text** (no HTML injection), with length limits and spam limits.
- **Chat is never saved.** It lives in memory and disappears when the server stops.

---

## 🛠️ Built with

Node.js · [ws](https://github.com/websockets/ws) · [qrcode](https://github.com/soldair/node-qrcode) · WebRTC · Web Audio API · Opus · esbuild · Node SEA · [resedit](https://github.com/jet2jet/resedit-js)

## 🗺️ Ideas for later

- 🎬 Cinema mode (virtual surround for headphones)
- 📱 Android "phone as host" app (cast a phone's movie to everyone)
- 📶 Wi-Fi join QR on the host page

## 📄 License

[MIT](LICENSE) © 2026 Lakshmi Yadav

<p align="center"><i>Made with 🍿 for movie nights, built step by step as a learning project with the help of Claude (Anthropic).</i></p>
