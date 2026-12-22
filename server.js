// server.js  -  Step 7: works as a normal script AND as one double-click AudioShare.exe
const http = require('http');                 // built-in: answers web requests
const fs = require('fs');                     // built-in: reads files from disk
const path = require('path');                 // built-in: builds file paths safely
const os = require('os');                     // built-in: finds this laptop's network addresses
const crypto = require('crypto');             // built-in: makes truly random room codes
const { WebSocketServer } = require('ws');    // from npm: a live two-way line to each browser
const QRCode = require('qrcode');             // from npm: draws QR codes

const { spawn } = require('child_process');  // built-in: lets us open Chrome

// When running inside AudioShare.exe, the two pages are stored INSIDE the .exe ("assets").
// When running with "node server.js", they are read from the public folder as before.
let sea = null;
try { sea = require('node:sea'); } catch {}
const IN_EXE = !!(sea && sea.isSea());

const PORT = 3000;
const PUBLIC = path.join(__dirname, 'public');
let MAX_LISTENERS = 6;          // the host page can change this (1 to 9)

// A fresh random 4-digit room code every time the server starts
let ROOM_CODE = '';
ROOM_CODE = randomCode();
function randomCode() {
  let c;
  do { c = String(crypto.randomInt(0, 10000)).padStart(4, '0'); } while (c === ROOM_CODE);  // never the same as before
  return c;
}

// Only these exact addresses are served. Nothing else on your disk can be reached.
const PAGES = {
  '/': 'listen.html',    // what phones see
  '/host': 'host.html',  // the control page, laptop only
};

// This laptop's addresses on the local network, best guess for Wi-Fi first
function lanAddresses() {
  const found = [];
  for (const [adapter, list] of Object.entries(os.networkInterfaces())) {
    for (const a of list) {
      if (a.family !== 'IPv4' || a.internal) continue;
      let score = 0;
      if (/wi-?fi|wlan|wireless/i.test(adapter)) score += 2;   // named like a Wi-Fi adapter
      if (a.address.startsWith('192.168.')) score += 1;        // typical home network
      if (/vethernet|virtual|vmware|vbox|wsl|hyper-v/i.test(adapter)) score -= 3; // virtual, phones can't reach it
      found.push({ address: a.address, adapter, score });
    }
  }
  return found.sort((x, y) => y.score - x.score);
}

// True when the request comes from this laptop itself (not from a phone)
function isLaptop(req) {
  const ip = req.socket.remoteAddress;
  return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
}

const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  console.log(`${new Date().toLocaleTimeString()}  ${req.socket.remoteAddress} asked for ${url}`);

  // The QR code picture, laptop only (it contains the room code)
  if (url === '/qr' && isLaptop(req)) {
    const ip = new URL(req.url, 'http://x').searchParams.get('ip');
    if (!lanAddresses().some(a => a.address === ip)) {      // only our own addresses
      res.writeHead(400, { 'Content-Type': 'text/plain' });
      return res.end('Unknown address');
    }
    return QRCode.toString(`http://${ip}:${PORT}/?code=${ROOM_CODE}`, { type: 'svg', margin: 2, width: 260 }, (err, svg) => {
      if (err) { res.writeHead(500); return res.end(); }
      res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store' });
      res.end(svg);
    });
  }

  // "Stop Audio Share" from the host page, even before sharing has started.
  // Laptop only, and it needs a special header: other websites open in your browser
  // can't add that header to a request to this server, so they can't switch it off.
  if (url === '/shutdown' && req.method === 'POST' && isLaptop(req) && req.headers['x-audio-share'] === 'stop') {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('Stopping');
    return shutDown();
  }

  const file = PAGES[url];
  if (!file) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    return res.end('Not found');
  }
  if (url === '/host' && !isLaptop(req)) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    return res.end('The host page only opens on the laptop.');
  }
  readPage(file, (err, data) => {
    if (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain' });
      return res.end('Could not read ' + file);
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(data);
  });
});

function readPage(file, done) {
  if (IN_EXE) {
    try { done(null, Buffer.from(sea.getAsset(file))); } catch (e) { done(e); }
  } else {
    fs.readFile(path.join(PUBLIC, file), done);
  }
}

// ---------- Live chat ----------
// The server only passes messages along. Nothing is written to disk or kept:
// when the server stops, every message is gone.
// Host's chat powers: turn the whole chat on/off, and mute one person.
let chatOn = true;
function chatState() {
  send(host, { type: 'chat-state', on: chatOn, muted: [...listeners].filter(([, l]) => l.muted).map(([id]) => id) });
  for (const l of listeners.values()) if (l.approved) send(l.ws, { type: 'chat-state', on: chatOn, muted: !!l.muted });
}
// Phones only see people who are in. The host also sees who is waiting, to chat with them.
function roster(forHost) {
  const people = [{ id: 'host', name: 'Host 🎬' }];
  for (const [id, l] of listeners) if (l.approved || forHost) people.push({ id, name: l.name, waiting: !l.approved });
  return people;
}
function broadcastRoster() {
  const m = { type: 'roster', people: roster() };
  send(host, { type: 'roster', people: roster(true) });
  for (const l of listeners.values()) if (l.approved) send(l.ws, m);
}
function relayMessage(senderWs, fromId, fromName, msg) {
  const now = Date.now();
  if (senderWs.lastMsg && now - senderWs.lastMsg < 700) return send(senderWs, { type: 'msg-slow' });  // no spamming
  const text = String(msg.text || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 300);
  if (!text) return;
  senderWs.lastMsg = now;
  const base = { type: 'msg', from: fromId, fromName, text, ts: now };
  if (msg.to === 'all') {
    const out = { ...base, to: 'all', toName: 'Everyone' };
    send(host, out);
    // A host message to Everyone also reaches people still waiting; phones only reach people who are in
    for (const l of listeners.values()) if (l.approved || senderWs === host) send(l.ws, out);
  } else if (msg.to === 'host') {
    if (senderWs === host) return;
    const out = { ...base, to: 'host', toName: 'Host 🎬' };
    send(host, out); send(senderWs, out);
  } else {
    const r = listeners.get(Number(msg.to));
    // Phones can only message people who are in; the host can also message people still waiting
    if (!r || r.ws === senderWs || (!r.approved && senderWs !== host)) return;
    const out = { ...base, to: Number(msg.to), toName: r.name };
    send(r.ws, out); send(senderWs, out);
  }
}

// Tell every phone that movie night is over, then quit
function shutDown() {
  console.log('Stopped from the host page. Bye!');
  for (const l of listeners.values()) send(l.ws, { type: 'host-stopped' });
  setTimeout(() => process.exit(0), 300);
}

// ---------- Security: slow down anyone guessing the room code ----------
// After 5 wrong codes, that device must wait 60 seconds before trying again.
const wrongTries = new Map();   // ip -> { count, blockedUntil }
function isBlocked(ip) {
  const t = wrongTries.get(ip);
  return t && t.blockedUntil > Date.now();
}
function noteWrongCode(ip) {
  const t = wrongTries.get(ip) || { count: 0, blockedUntil: 0 };
  t.count++;
  if (t.count >= 5) { t.blockedUntil = Date.now() + 60_000; t.count = 0; }
  wrongTries.set(ip, t);
}

// ---------- Signaling + the guest list ----------
const wss = new WebSocketServer({ server, maxPayload: 64 * 1024 }); // refuse huge messages
wss.on('error', () => {});   // startup errors are reported by server.on('error') below
let host = null;
const listeners = new Map();   // id -> { ws, name, ip, approved }
let nextId = 1;

function send(ws, msg) {
  if (ws && ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
}
function approvedCount() {
  let n = 0;
  for (const l of listeners.values()) if (l.approved) n++;
  return n;
}
function cleanName(name) {
  // Keep names short and plain; the pages also show them only as plain text
  return String(name || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 20) || 'Guest';
}

wss.on('connection', (ws, req) => {
  const fromLaptop = isLaptop(req);
  const ip = req.socket.remoteAddress;

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    if (!msg || typeof msg !== 'object') return;

    // ----- the host page -----
    if (msg.type === 'host-hello') {
      if (!fromLaptop) return ws.close();
      if (host && host !== ws) host.close();
      host = ws;
      ws.role = 'host';
      console.log('Host page is sharing sound');
      send(host, { type: 'room', code: ROOM_CODE, max: MAX_LISTENERS, port: PORT, addresses: lanAddresses() });
      send(host, { type: 'roster', people: roster(true) });
      chatState();
      for (const [id, l] of listeners) {
        if (l.approved) send(host, { type: 'listener-joined', id, name: l.name });
        else send(host, { type: 'join-request', id, name: l.name });
      }
      return;
    }

    if (ws.role === 'host') {
      // New room code: everyone is disconnected and must scan the new QR code
      if (msg.type === 'new-code') {
        const wanted = String(msg.code || '');
        if (wanted && !/^[0-9]{4}$/.test(wanted)) return;   // only exactly 4 digits
        ROOM_CODE = wanted || randomCode();
        console.log(`Room code changed to ${ROOM_CODE}. Disconnecting all phones.`);
        for (const l of listeners.values()) {
          send(l.ws, { type: 'code-changed' });
          l.ws.close();
        }
        listeners.clear();
        broadcastRoster();
        chatState();
        send(host, { type: 'room', code: ROOM_CODE, max: MAX_LISTENERS, port: PORT, addresses: lanAddresses() });
        return;
      }
      // "Stop Audio Share" button on the host page: tell every phone, then quit
      if (msg.type === 'shutdown') return shutDown();
      if (msg.type === 'msg') return relayMessage(ws, 'host', 'Host 🎬', msg);
      if (msg.type === 'chat-on') { chatOn = !!msg.on; console.log(`Chat turned ${chatOn ? 'on' : 'off'}`); return chatState(); }
      if (msg.type === 'mute') {
        const t = listeners.get(Number(msg.id));
        if (t) { t.muted = !!msg.muted; console.log(`${t.name} ${t.muted ? 'muted' : 'unmuted'} in chat`); }
        return chatState();
      }
      if (msg.type === 'set-max') {
        const n = Math.round(Number(msg.max));
        if (n >= 1 && n <= 9) {
          MAX_LISTENERS = n;
          console.log(`Listener limit set to ${n}`);
          send(host, { type: 'room', code: ROOM_CODE, max: MAX_LISTENERS, port: PORT, addresses: lanAddresses() });
        }
        return;
      }
      const l = listeners.get(msg.id ?? msg.to);
      if (!l) return;
      if (msg.type === 'approve' && !l.approved) {
        if (approvedCount() >= MAX_LISTENERS) return send(host, { type: 'full' });
        l.approved = true;
        console.log(`Host approved ${l.name}`);
        send(l.ws, { type: 'approved', id: msg.id });
        send(l.ws, { type: 'chat-state', on: chatOn, muted: !!l.muted });
        send(host, { type: 'listener-joined', id: msg.id, name: l.name });
        broadcastRoster();
      } else if (msg.type === 'deny' || msg.type === 'kick') {
        console.log(`Host ${msg.type === 'deny' ? 'denied' : 'removed'} ${l.name}`);
        send(l.ws, { type: msg.type === 'deny' ? 'denied' : 'kicked' });
        l.ws.close();
      } else if (msg.type === 'align' && l.approved) {
        const extra = Math.max(0, Math.min(300, Number(msg.extra) || 0));
        send(l.ws, { type: 'align', extra });
      } else if (msg.type === 'signal' && l.approved) {
        send(l.ws, { type: 'signal', data: msg.data });
      }
      return;
    }

    // ----- a phone asking to join -----
    if (msg.type === 'join' && !ws.role) {
      if (isBlocked(ip)) return send(ws, { type: 'blocked' });
      if (String(msg.code) !== ROOM_CODE) {
        noteWrongCode(ip);
        console.log(`Wrong room code from ${ip}`);
        return send(ws, { type: 'bad-code' });
      }
      if (approvedCount() >= MAX_LISTENERS) return send(ws, { type: 'full' });
      ws.role = 'listener';
      ws.id = nextId++;
      const name = cleanName(msg.name);
      listeners.set(ws.id, { ws, name, ip, approved: false });
      console.log(`${name} (${ip}) is asking to join`);
      send(ws, { type: 'asked', id: ws.id });
      send(host, { type: 'join-request', id: ws.id, name });
      send(host, { type: 'roster', people: roster(true) });
      return;
    }

    // ----- a message from a phone to the host (allowed while waiting too) -----
    // Plain text only, max 120 characters, at most one message every 3 seconds per phone.
    if (msg.type === 'chat' && ws.role === 'listener') {
      const now = Date.now();
      if (ws.lastChat && now - ws.lastChat < 3000) return send(ws, { type: 'chat-slow' });
      const text = String(msg.text || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 120);
      if (!text) return;
      ws.lastChat = now;
      const l = listeners.get(ws.id);
      console.log(`${l.name} sent you a message`);
      send(host, { type: 'chat', from: ws.id, name: l.name, text, approved: l.approved });
      return send(ws, { type: 'chat-sent' });
    }

    // ----- an approved phone -----
    const me = ws.role === 'listener' ? listeners.get(ws.id) : null;
    if (!me || !me.approved) return;
    if (msg.type === 'msg') {
      // The server checks this, so a phone can't get around it
      if (!chatOn) return send(ws, { type: 'chat-state', on: false, muted: !!me.muted });
      if (me.muted) return send(ws, { type: 'chat-state', on: chatOn, muted: true });
      return relayMessage(ws, ws.id, me.name, msg);
    }
    if (msg.type === 'stats') send(host, { type: 'stats', from: ws.id, data: msg.data });
    if (msg.type === 'signal') send(host, { type: 'signal', from: ws.id, data: msg.data });
  });

  ws.on('close', () => {
    if (ws === host) {
      host = null;
      console.log('Host page stopped sharing');
      for (const l of listeners.values()) send(l.ws, { type: 'host-left' });
    }
    if (ws.role === 'listener') {
      const l = listeners.get(ws.id);
      listeners.delete(ws.id);
      if (l) console.log(`${l.name} left`);
      if (l) broadcastRoster();
      send(host, { type: 'listener-left', id: ws.id });
    }
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('');
  console.log('  🎬  Audio Share is running.   ROOM CODE: ' + ROOM_CODE);
  console.log(`  Host page (this laptop, Chrome): http://localhost:${PORT}/host`);
  for (const a of lanAddresses()) {
    console.log(`  Phones on the same Wi-Fi:        http://${a.address}:${PORT}   (${a.adapter})`);
  }
  console.log('');
  console.log('  Keep this window open during the movie. Close it to stop Audio Share.');
  console.log('');
  if (IN_EXE || process.argv.includes('--open')) openHostPage();
});

// Open the host page in Chrome (needed for "Also share system audio").
// If Chrome isn't installed, fall back to the default browser.
function openHostPage() {
  if (process.platform !== 'win32') return;
  const url = `http://localhost:${PORT}/host`;
  const p = spawn('cmd', ['/c', 'start', '""', 'chrome', url], { windowsHide: true });
  p.on('exit', (code) => {
    if (code !== 0) spawn('cmd', ['/c', 'start', '""', url], { windowsHide: true });
  });
}

// Friendly messages instead of a window that flashes and disappears
server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.log(`\n  Audio Share is already running (port ${PORT} is busy).`);
    console.log('  Opening the host page of the running copy instead...');
    openHostPage();
  } else {
    console.log('\n  Audio Share could not start: ' + err.message);
  }
  waitThenExit();
});
process.on('uncaughtException', (err) => {
  console.log('\n  Something went wrong: ' + (err && err.stack || err));
  waitThenExit();
});
function waitThenExit() {
  if (!IN_EXE) return process.exit(1);
  console.log('\n  Press Enter to close this window.');
  process.stdin.resume();
  process.stdin.once('data', () => process.exit(1));
}
