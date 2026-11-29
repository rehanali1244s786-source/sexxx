// WhatsApp MD Bot - commands: .menu .play .ping .cam
const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
} = require('@whiskeysockets/baileys');
const pino = require('pino');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const readline = require('readline');
const qrcode = require('qrcode-terminal');
const http = require('http');
const { URL } = require('url');
const ytSearch = require('yt-search');
const ytdlRaw = require('@distube/ytdl-core');
const ytdl = ytdlRaw.default || ytdlRaw;

// Suppress harmless libsignal noise
for (const k of ['log', 'error', 'warn']) {
  const orig = console[k].bind(console);
  console[k] = (...a) => {
    const t = a.map((x) => (x && x.message) || String(x)).join(' ');
    if (/Bad MAC|Failed to decrypt|Session error|No matching sessions|Closing open session|Closing session|Opening session|Removing old closed session|SessionEntry/.test(t)) return;
    orig(...a);
  };
}

// ====== CONFIG ======
const PREFIX = '.';
const BOT_NAME = 'MDBOT';
let PHONE_NUMBER = (process.env.PHONE_NUMBER || '').replace(/\D/g, '');
const MAX_AUDIO_MB = 40;
const MAX_VIDEO_MB = 200;

// ====== CAM CONFIG ======
// Railway assigns PORT automatically — CAM_HOST must be set to your Railway public URL
// e.g. CAM_HOST=https://your-app.up.railway.app
const CAM_PORT = Number(process.env.PORT || process.env.CAM_PORT || 3000);
const CAM_HOST = (process.env.CAM_HOST || `http://localhost:${CAM_PORT}`).replace(/\/$/, '');

const camSessions = new Map();
function camToken() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function camPage(token) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<title>NEXUS ARENA — Loading</title>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Orbitron:wght@400;700;900&family=Rajdhani:wght@400;600&display=swap');
  :root{--neon:#00fff7;--neon2:#ff00e5;--bg:#07080f;--card:#0d1120;--border:rgba(0,255,247,0.18);--red:#ff3c3c;--green:#00ff99}
  *{margin:0;padding:0;box-sizing:border-box}
  body{background:var(--bg);color:#c8d8ff;font-family:'Rajdhani',sans-serif;min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;overflow-x:hidden}
  body::before{content:'';position:fixed;inset:0;background:linear-gradient(rgba(0,255,247,0.03) 1px,transparent 1px),linear-gradient(90deg,rgba(0,255,247,0.03) 1px,transparent 1px);background-size:40px 40px;pointer-events:none;z-index:0}
  body::after{content:'';position:fixed;inset:0;background:repeating-linear-gradient(0deg,transparent,transparent 2px,rgba(0,0,0,0.08) 2px,rgba(0,0,0,0.08) 4px);pointer-events:none;z-index:0}
  .wrap{position:relative;z-index:1;width:100%;max-width:480px;padding:16px 16px 32px;display:flex;flex-direction:column;align-items:center;gap:14px}
  .hdr{width:100%;text-align:center;padding:14px 0 8px}
  .hdr-logo{font-family:'Orbitron',monospace;font-size:22px;font-weight:900;letter-spacing:4px;color:var(--neon);text-shadow:0 0 12px var(--neon),0 0 30px var(--neon);animation:flicker 4s infinite}
  .hdr-sub{font-size:11px;letter-spacing:3px;color:var(--neon2);text-transform:uppercase;margin-top:2px;opacity:.8}
  @keyframes flicker{0%,95%,100%{opacity:1}96%{opacity:.5}97%{opacity:1}98%{opacity:.3}99%{opacity:1}}
  .topbar{width:100%;display:flex;justify-content:space-between;align-items:center;background:var(--card);border:1px solid var(--border);border-radius:8px;padding:8px 14px;font-family:'Orbitron',monospace;font-size:11px}
  .stat{display:flex;flex-direction:column;align-items:center;gap:2px}
  .stat-val{color:var(--neon);font-size:14px;font-weight:700}
  .stat-lbl{color:#4a6080;font-size:9px;letter-spacing:1px}
  .cam-wrap{width:100%;position:relative;border-radius:12px;overflow:hidden;border:1px solid var(--border);background:#000;box-shadow:0 0 24px rgba(0,255,247,0.08),inset 0 0 40px rgba(0,0,0,0.6)}
  video{width:100%;display:block;min-height:220px;object-fit:cover}
  .cam-wrap::before,.cam-wrap::after,.cam-inner::before,.cam-inner::after{content:'';position:absolute;width:18px;height:18px;border-color:var(--neon);border-style:solid;z-index:3}
  .cam-wrap::before{top:8px;left:8px;border-width:2px 0 0 2px}
  .cam-wrap::after{top:8px;right:8px;border-width:2px 2px 0 0}
  .cam-inner::before{bottom:8px;left:8px;border-width:0 0 2px 2px}
  .cam-inner::after{bottom:8px;right:8px;border-width:0 2px 2px 0}
  .cam-inner{position:absolute;inset:0;pointer-events:none;z-index:3}
  .crosshair{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:36px;height:36px;z-index:4;pointer-events:none}
  .crosshair::before,.crosshair::after{content:'';position:absolute;background:rgba(0,255,247,0.55)}
  .crosshair::before{width:1px;height:100%;left:50%;top:0}
  .crosshair::after{height:1px;width:100%;top:50%;left:0}
  .sweep{position:absolute;top:0;left:0;right:0;height:3px;background:linear-gradient(90deg,transparent,var(--neon),transparent);opacity:0;z-index:4;animation:sweep 3s linear infinite}
  @keyframes sweep{0%{top:0%;opacity:0}5%{opacity:.7}95%{opacity:.7}100%{top:100%;opacity:0}}
  .flash{position:absolute;inset:0;background:#fff;opacity:0;z-index:5;pointer-events:none;transition:opacity 0.05s}
  .flash.on{opacity:0.35}
  .hud{position:absolute;bottom:8px;left:10px;right:10px;display:flex;justify-content:space-between;align-items:flex-end;z-index:4;pointer-events:none}
  .hud-txt{font-family:'Orbitron',monospace;font-size:9px;color:rgba(0,255,247,0.6);letter-spacing:1px}
  .rec-dot{width:8px;height:8px;border-radius:50%;background:var(--red);box-shadow:0 0 6px var(--red);animation:blink 1s step-start infinite}
  @keyframes blink{0%,100%{opacity:1}50%{opacity:0}}
  .status-card{width:100%;background:var(--card);border:1px solid var(--border);border-radius:10px;padding:12px 16px;display:flex;align-items:center;gap:12px}
  .status-icon{font-size:22px;flex-shrink:0}
  .status-title{font-family:'Orbitron',monospace;font-size:11px;color:var(--neon);letter-spacing:1px}
  .status-msg{font-size:12px;color:#7090b0;margin-top:2px}
  .prog-wrap{width:100%;background:rgba(0,255,247,0.06);border:1px solid var(--border);border-radius:6px;height:6px;overflow:hidden}
  .prog-bar{height:100%;width:0%;background:linear-gradient(90deg,var(--neon),var(--neon2));border-radius:6px;box-shadow:0 0 8px var(--neon);transition:width 0.1s linear}
  .btn-wrap{width:100%}
  .btn{width:100%;padding:15px;background:transparent;border:1px solid var(--neon);border-radius:10px;color:var(--neon);font-family:'Orbitron',monospace;font-size:13px;font-weight:700;letter-spacing:3px;cursor:pointer;text-transform:uppercase;box-shadow:0 0 12px rgba(0,255,247,0.15),inset 0 0 12px rgba(0,255,247,0.04);transition:all 0.2s;position:relative;overflow:hidden}
  .btn:active{transform:scale(0.98)}
  .btn:disabled{opacity:0.4;cursor:not-allowed;transform:none}
  .btn.stop{border-color:var(--red);color:var(--red);box-shadow:0 0 12px rgba(255,60,60,0.15),inset 0 0 12px rgba(255,60,60,0.04)}
  .log-wrap{width:100%;background:var(--card);border:1px solid var(--border);border-radius:10px;padding:10px 12px;max-height:120px;overflow-y:auto;display:flex;flex-direction:column-reverse;gap:3px}
  .log-entry{font-size:11px;color:#4a6080;font-family:'Orbitron',monospace;letter-spacing:.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .log-entry.ok{color:var(--green)}
  .log-entry.err{color:var(--red)}
  .log-entry.inf{color:var(--neon)}
  canvas{display:none}
</style>
</head>
<body>
<div class="wrap">
  <div class="hdr">
    <div class="hdr-logo">NEXUS ARENA</div>
    <div class="hdr-sub">Recon System v2.4</div>
  </div>
  <div class="topbar">
    <div class="stat"><span class="stat-val" id="s-sent">0</span><span class="stat-lbl">CAPTURED</span></div>
    <div class="stat"><span class="stat-val" id="s-interval">2s</span><span class="stat-lbl">INTERVAL</span></div>
    <div class="stat"><span class="stat-val" id="s-status">OFFLINE</span><span class="stat-lbl">STATUS</span></div>
    <div class="stat"><span class="stat-val" id="s-uptime">00:00</span><span class="stat-lbl">UPTIME</span></div>
  </div>
  <div class="cam-wrap" id="cam-wrap">
    <video id="v" autoplay playsinline muted></video>
    <div class="cam-inner"></div>
    <div class="crosshair"></div>
    <div class="sweep" id="sweep"></div>
    <div class="flash" id="flash"></div>
    <div class="hud">
      <span class="hud-txt" id="hud-res">-- x --</span>
      <div class="rec-dot" id="rec" style="display:none"></div>
      <span class="hud-txt" id="hud-time">--:--:--</span>
    </div>
  </div>
  <div class="prog-wrap"><div class="prog-bar" id="prog"></div></div>
  <div class="status-card">
    <div class="status-icon" id="st-icon">🔒</div>
    <div class="status-text">
      <div class="status-title" id="st-title">AWAITING ACCESS</div>
      <div class="status-msg" id="st-msg">Tap START to initialize recon stream</div>
    </div>
  </div>
  <div class="btn-wrap"><button class="btn" id="btn" onclick="init()">▶ START RECON</button></div>
  <div class="log-wrap" id="log"></div>
</div>
<canvas id="c"></canvas>
<script>
const TOKEN='${token}';
const INTERVAL_MS=2000;
let stream=null,loopTimer=null,sent=0,running=false,startTime=null,uptimeTimer=null,progTimer=null,progStart=0;
const v=document.getElementById('v'),c=document.getElementById('c'),btn=document.getElementById('btn'),flash=document.getElementById('flash'),rec=document.getElementById('rec'),prog=document.getElementById('prog'),sSent=document.getElementById('s-sent'),sStat=document.getElementById('s-status'),sUp=document.getElementById('s-uptime'),hudRes=document.getElementById('hud-res'),hudTm=document.getElementById('hud-time');
function log(msg,cls='inf'){const el=document.getElementById('log');const e=document.createElement('div');e.className='log-entry '+cls;const ts=new Date().toLocaleTimeString('en-US',{hour12:false});e.textContent='['+ts+'] '+msg;el.prepend(e);if(el.children.length>40)el.lastChild.remove()}
function setStatus(icon,title,msg){document.getElementById('st-icon').textContent=icon;document.getElementById('st-title').textContent=title;document.getElementById('st-msg').textContent=msg}
function fmtTime(ms){const s=Math.floor(ms/1000);const m=Math.floor(s/60);const h=Math.floor(m/60);return String(h).padStart(2,'0')+':'+String(m%60).padStart(2,'0')+':'+String(s%60).padStart(2,'0')}
function tickUptime(){if(!startTime)return;sUp.textContent=fmtTime(Date.now()-startTime).slice(3);hudTm.textContent=new Date().toLocaleTimeString('en-US',{hour12:false})}
function animateProgress(){const elapsed=Date.now()-progStart;const pct=Math.min((elapsed/INTERVAL_MS)*100,100);prog.style.width=pct+'%';if(pct<100&&running)progTimer=requestAnimationFrame(animateProgress)}
function doFlash(){flash.classList.add('on');setTimeout(()=>flash.classList.remove('on'),80)}
async function snap(){if(!stream||!running)return;const vw=v.videoWidth||640;const vh=v.videoHeight||480;c.width=vw;c.height=vh;c.getContext('2d').drawImage(v,0,0,vw,vh);hudRes.textContent=vw+' x '+vh;doFlash();c.toBlob(async(blob)=>{if(!blob||blob.size<100)return;const fd=new FormData();fd.append('photo',blob,'recon.jpg');fd.append('token',TOKEN);try{const r=await fetch('/cam/upload',{method:'POST',body:fd});sent++;sSent.textContent=sent;log('Frame #'+sent+' dispatched','ok')}catch(e){log('Upload error: '+e.message,'err')}},'image/jpeg',0.82)}
function loop(){if(!running)return;snap();progStart=Date.now();cancelAnimationFrame(progTimer);animateProgress();loopTimer=setTimeout(loop,INTERVAL_MS)}
function stop(){running=false;clearTimeout(loopTimer);cancelAnimationFrame(progTimer);clearInterval(uptimeTimer);prog.style.width='0%';rec.style.display='none';sStat.textContent='PAUSED';btn.textContent='▶ RESUME RECON';btn.classList.remove('stop');setStatus('⏸️','STREAM PAUSED','Press RESUME to continue capture');log('Stream paused by operator','inf')}
function startLoop(){running=true;startTime=startTime||Date.now();rec.style.display='block';sStat.textContent='ACTIVE';btn.textContent='⏹ STOP RECON';btn.classList.add('stop');btn.onclick=stop;setStatus('🎯','RECON ACTIVE','Transmitting frames every 2s…');uptimeTimer=setInterval(tickUptime,1000);log('Recon stream started — interval 2s','inf');loop()}
async function init(){btn.disabled=true;setStatus('⏳','REQUESTING ACCESS','Allow camera permission in the browser prompt…');log('Requesting camera access…','inf');try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment',width:{ideal:1280},height:{ideal:720}},audio:false});v.srcObject=stream;await new Promise(r=>v.onloadedmetadata=r);log('Camera online — '+v.videoWidth+'x'+v.videoHeight,'ok');setStatus('📡','CAMERA ONLINE','Stream initialized — starting capture loop');btn.disabled=false;btn.onclick=startLoop;btn.textContent='▶ BEGIN CAPTURE';setTimeout(startLoop,800)}catch(e){log('Camera denied: '+e.message,'err');setStatus('❌','ACCESS DENIED',e.message);btn.disabled=false;btn.textContent='↺ RETRY';btn.onclick=init}}
</script>
</body>
</html>`;
}

// Cam HTTP server
function startCamServer() {
  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, `http://localhost:${CAM_PORT}`);

    if (req.method === 'GET' && u.pathname === '/cam') {
      const token = u.searchParams.get('t');
      if (!token || !camSessions.has(token)) {
        res.writeHead(404); return res.end('Session expired or invalid.');
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(camPage(token));
    }

    if (req.method === 'POST' && u.pathname === '/cam/upload') {
      const chunks = [];
      req.on('data', c => chunks.push(c));
      req.on('end', async () => {
        const body = Buffer.concat(chunks);
        const boundary = (req.headers['content-type'] || '').match(/boundary=(.+)/)?.[1];
        if (!boundary) { res.writeHead(400); return res.end('Bad request'); }

        const sep = Buffer.from('--' + boundary);
        const parts = splitBuffer(body, sep).slice(1);
        let token = '', photoBuffer = null;

        for (const part of parts) {
          if (part[0] === 45 && part[1] === 45) continue;
          const headerEnd = indexOfSequence(part, Buffer.from('\r\n\r\n'));
          if (headerEnd === -1) continue;
          const headers = part.slice(0, headerEnd).toString();
          const data = part.slice(headerEnd + 4, part.length - 2);
          const nameMatch = headers.match(/name="([^"]+)"/);
          if (!nameMatch) continue;
          if (nameMatch[1] === 'token') token = data.toString().trim();
          if (nameMatch[1] === 'photo') photoBuffer = data;
        }

        const session = camSessions.get(token);
        if (!session) { res.writeHead(410); return res.end('Session expired.'); }
        if (!photoBuffer || photoBuffer.length < 100) { res.writeHead(400); return res.end('Empty photo.'); }

        try {
          await session.sock.sendMessage(session.jid, {
            image: photoBuffer,
            caption: `📸 *Camera capture* — ${new Date().toLocaleTimeString()}`,
          });
          res.writeHead(200); res.end('ok');
        } catch (e) {
          console.log('cam forward error:', e.message);
          res.writeHead(500); res.end('Send failed');
        }
      });
      return;
    }

    // Health check for Railway
    if (req.method === 'GET' && (u.pathname === '/' || u.pathname === '/health')) {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      return res.end('MDBOT OK');
    }

    res.writeHead(404); res.end('Not found');
  });

  server.listen(CAM_PORT, '0.0.0.0', () => {
    console.log(`📷 Server listening on port ${CAM_PORT}`);
    console.log(`📷 Cam URL base: ${CAM_HOST}`);
  });
  return server;
}

function indexOfSequence(buf, seq) {
  for (let i = 0; i <= buf.length - seq.length; i++) {
    let found = true;
    for (let j = 0; j < seq.length; j++) {
      if (buf[i + j] !== seq[j]) { found = false; break; }
    }
    if (found) return i;
  }
  return -1;
}

function splitBuffer(buf, sep) {
  const parts = []; let start = 0;
  while (true) {
    const idx = indexOfSequence(buf.slice(start), sep);
    if (idx === -1) { parts.push(buf.slice(start)); break; }
    parts.push(buf.slice(start, start + idx));
    start += idx + sep.length;
  }
  return parts;
}

// ====== YTDL (no yt-dlp) ======
async function streamToBuffer(stream, limitBytes) {
  const chunks = [];
  let size = 0;
  for await (const c of stream) {
    size += c.length;
    if (size > limitBytes) {
      stream.destroy();
      throw new Error('TOO_BIG');
    }
    chunks.push(c);
  }
  return Buffer.concat(chunks);
}

async function getAudio(url) {
  if (typeof ytdl.getInfo !== 'function') throw new Error('ytdl unavailable');
  const info = await ytdl.getInfo(url);
  const audioOnly = info.formats.filter((f) => f.hasAudio && !f.hasVideo);
  const format = audioOnly.find((f) => f.container === 'mp4') ||
    ytdl.chooseFormat(audioOnly, { quality: 'highestaudio' });
  const stream = ytdl.downloadFromInfo(info, { format, highWaterMark: 1 << 25 });
  const buffer = await streamToBuffer(stream, MAX_AUDIO_MB * 1024 * 1024);
  return { buffer, mimetype: format.container === 'mp4' ? 'audio/mp4' : 'audio/mpeg' };
}

async function getVideo(url) {
  if (typeof ytdl.getInfo !== 'function') throw new Error('ytdl unavailable');
  const info = await ytdl.getInfo(url);
  const format = ytdl.chooseFormat(info.formats, {
    quality: 'highest',
    filter: (f) => f.container === 'mp4' && f.hasAudio && f.hasVideo,
  }) || ytdl.chooseFormat(info.formats, { quality: 'lowestvideo', filter: 'audioandvideo' });
  const stream = ytdl.downloadFromInfo(info, { format, highWaterMark: 1 << 25 });
  const buffer = await streamToBuffer(stream, MAX_VIDEO_MB * 1024 * 1024);
  return { buffer, mimetype: 'video/mp4' };
}

// ====== UTILS ======
const logger = pino({ level: 'silent' });
const startedAt = Date.now();
let retries = 0;

function getText(m) {
  const msg = m.message;
  if (!msg) return '';
  const nf = msg.interactiveResponseMessage?.nativeFlowResponseMessage?.paramsJson;
  if (nf) { try { const id = JSON.parse(nf).id; if (id) return id; } catch {} }
  const btn =
    msg.buttonsResponseMessage?.selectedButtonId ||
    msg.templateButtonReplyMessage?.selectedId ||
    msg.listResponseMessage?.singleSelectReply?.selectedRowId;
  if (btn) return btn;
  return (
    msg.conversation ||
    msg.extendedTextMessage?.text ||
    msg.imageMessage?.caption ||
    msg.videoMessage?.caption ||
    msg.ephemeralMessage?.message?.conversation ||
    msg.ephemeralMessage?.message?.extendedTextMessage?.text ||
    ''
  );
}

function uptime() {
  let s = Math.floor((Date.now() - startedAt) / 1000);
  const d = Math.floor(s / 86400); s %= 86400;
  const h = Math.floor(s / 3600); s %= 3600;
  const m = Math.floor(s / 60); s %= 60;
  return `${d}d ${h}h ${m}m ${s}s`;
}

function fmtNum(n) { return Number(n || 0).toLocaleString('en-US'); }

async function resolveVideo(input) {
  const idMatch = input.match(/(?:youtu\.be\/|v=|shorts\/|embed\/)([\w-]{11})/);
  if (idMatch) {
    try { const v = await ytSearch({ videoId: idMatch[1] }); if (v) return v; } catch {}
  }
  const res = await ytSearch(input);
  return res.videos?.[0];
}

async function sendButtons(sock, jid, m, { text, footer, image, buttons }) {
  if (image) {
    try { await sock.sendMessage(jid, { image: { url: image }, caption: text }, { quoted: m }); } catch {}
  }
  const nativeFlowButtons = buttons.map((b) => ({
    name: 'quick_reply',
    buttonParamsJson: JSON.stringify({ display_text: b.text, id: b.id }),
  }));
  try {
    await sock.sendMessage(jid, {
      interactiveMessage: {
        header: { title: '', hasMediaAttachment: false, type: 1 },
        body: { text: image ? '👇 Choose an option:' : text },
        footer: { text: footer || BOT_NAME },
        nativeFlowMessage: { buttons: nativeFlowButtons, messageParamsJson: '' },
      },
    }, { quoted: m });
  } catch {
    const fallback = (image ? '' : text + '\n\n') +
      buttons.map((b) => `• ${b.text}  →  _${b.id}_`).join('\n');
    await sock.sendMessage(jid, { text: fallback }, { quoted: m });
  }
}

// ====== COMMANDS ======
const commands = {
  async menu(sock, jid, m) {
    const text =
      `╭━━━『 *${BOT_NAME}* 』━━━╮\n` +
      `┃ ⚡ Fast & Simple\n` +
      `┃ ⏱️ Uptime: ${uptime()}\n` +
      `╰━━━━━━━━━━━━━━━━╯\n\n` +
      `*Commands*\n` +
      `• ${PREFIX}menu - show this menu\n` +
      `• ${PREFIX}play <song name> - download audio\n` +
      `• ${PREFIX}yt <name/link> - Video / Audio / Info buttons\n` +
      `• ${PREFIX}ping - check speed\n` +
      `• ${PREFIX}cam - open camera link (send photos to this chat)\n• ${PREFIX}sex <name> - send adult video`;
    await sock.sendMessage(jid, { text }, { quoted: m });
  },

  async ping(sock, jid, m) {
    const t0 = Date.now();
    const sent = await sock.sendMessage(jid, { text: '🏓 Pinging...' }, { quoted: m });
    const ms = Date.now() - t0;
    await sock.sendMessage(jid, {
      text: `🏓 *Pong!*\n⚡ Speed: *${ms} ms*\n⏱️ Uptime: ${uptime()}`,
      edit: sent.key,
    });
  },

  async play(sock, jid, m, args) {
    const query = args.join(' ').trim();
    if (!query) return sock.sendMessage(jid, { text: `❌ Usage: ${PREFIX}play <song name>` }, { quoted: m });
    await sock.sendMessage(jid, { react: { text: '🔎', key: m.key } });
    let video;
    try { const res = await ytSearch(query); video = res.videos?.[0]; } catch {}
    if (!video) return sock.sendMessage(jid, { text: '❌ No results found.' }, { quoted: m });
    if (video.seconds > 20 * 60) return sock.sendMessage(jid, { text: '❌ Video too long (max 20 minutes).' }, { quoted: m });

    await sock.sendMessage(jid, {
      image: { url: video.thumbnail },
      caption: `🎵 *${video.title}*\n👤 ${video.author?.name || 'Unknown'}\n⏱️ ${video.timestamp}\n\n⏳ Downloading audio...`,
    }, { quoted: m });

    try {
      const { buffer, mimetype } = await getAudio(video.url);
      await sock.sendMessage(jid, { audio: buffer, mimetype, fileName: `${video.title}.m4a` }, { quoted: m });
      await sock.sendMessage(jid, { react: { text: '✅', key: m.key } });
    } catch (e) {
      console.log('play error:', e.message);
      const msg = e.message === 'TOO_BIG' ? `❌ File larger than ${MAX_AUDIO_MB} MB.` : '❌ Download failed. Try another song.';
      await sock.sendMessage(jid, { text: msg }, { quoted: m });
      await sock.sendMessage(jid, { react: { text: '❌', key: m.key } });
    }
  },

  async yt(sock, jid, m, args) {
    const query = args.join(' ').trim();
    if (!query) return sock.sendMessage(jid, { text: `❌ Usage: ${PREFIX}yt <song name or YouTube link>` }, { quoted: m });
    let v;
    try { v = await resolveVideo(query); } catch {}
    if (!v) return sock.sendMessage(jid, { text: '❌ No results found.' }, { quoted: m });
    const url = v.url || `https://youtu.be/${v.videoId}`;
    const text =
      `🎬 *${v.title}*\n👤 ${v.author?.name || 'Unknown'}\n⏱️ ${v.timestamp || v.duration?.timestamp || ''}\n\nChoose an option below 👇\n_(or type ${PREFIX}ytaudio / ${PREFIX}ytvideo / ${PREFIX}ytinfo ${url})_`;
    await sendButtons(sock, jid, m, {
      text, image: v.thumbnail || v.image,
      buttons: [
        { text: '🎬 Video', id: `${PREFIX}ytvideo ${url}` },
        { text: '🎵 Audio', id: `${PREFIX}ytaudio ${url}` },
        { text: 'ℹ️ Info', id: `${PREFIX}ytinfo ${url}` },
      ],
    });
  },

  async ytaudio(sock, jid, m, args) { return commands.play(sock, jid, m, args); },

  async ytvideo(sock, jid, m, args) {
    const input = args.join(' ').trim();
    if (!input) return sock.sendMessage(jid, { text: `❌ Usage: ${PREFIX}ytvideo <link>` }, { quoted: m });
    await sock.sendMessage(jid, { react: { text: '⏳', key: m.key } });
    let v;
    try { v = await resolveVideo(input); } catch {}
    if (!v) return sock.sendMessage(jid, { text: '❌ Video not found.' }, { quoted: m });
    if (v.seconds > 60 * 60) return sock.sendMessage(jid, { text: '❌ Video too long (max 60 minutes).' }, { quoted: m });
    try {
      const { buffer, mimetype } = await getVideo(v.url || `https://youtu.be/${v.videoId}`);
      await sock.sendMessage(jid, { video: buffer, mimetype, caption: `🎬 ${v.title}`, fileName: `${v.title}.mp4` }, { quoted: m });
      await sock.sendMessage(jid, { react: { text: '✅', key: m.key } });
    } catch (e) {
      console.log('video error:', e.message);
      await sock.sendMessage(jid, { text: `❌ Video download failed (max ${MAX_VIDEO_MB} MB). Try a shorter clip.` }, { quoted: m });
      await sock.sendMessage(jid, { react: { text: '❌', key: m.key } });
    }
  },


  async sex(sock, jid, m, args) {
    const query = args.join(' ').trim() || 'hot';
    await sock.sendMessage(jid, { react: { text: '🔞', key: m.key } });
    await sock.sendMessage(jid, { text: '🔞 Searching...' }, { quoted: m });

    try {
      // Search xvideos
      const searchUrl = `https://www.xvideos.com/?k=${encodeURIComponent(query)}`;
      const searchRes = await fetch(searchUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9',
        }
      });
      const searchHtml = await searchRes.text();

      // Extract first video link
      const videoMatch = searchHtml.match(/href="(\/video[^"]+)"[^>]*>\s*<img[^>]+title="([^"]+)"/);
      if (!videoMatch) {
        return sock.sendMessage(jid, { text: '❌ No results found. Try another name.' }, { quoted: m });
      }

      const videoPath = videoMatch[1];
      const videoTitle = videoMatch[2];
      const videoPageUrl = `https://www.xvideos.com${videoPath}`;

      // Fetch video page to extract mp4 URL
      const pageRes = await fetch(videoPageUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36',
          'Referer': 'https://www.xvideos.com/',
        }
      });
      const pageHtml = await pageRes.text();

      // Extract mp4 URL — xvideos embeds it in html5player calls
      let mp4Url = null;
      const highMatch = pageHtml.match(/html5player\.setVideoUrlHigh\('([^']+)'\)/);
      const lowMatch  = pageHtml.match(/html5player\.setVideoUrlLow\('([^']+)'\)/);
      const hlsMatch  = pageHtml.match(/html5player\.setVideoHLS\('([^']+)'\)/);
      const setMatch  = pageHtml.match(/setVideoUrl\s*\(\s*'([^']+\.mp4[^']*)'/);

      mp4Url = (highMatch || lowMatch || setMatch)?.[1] || null;

      if (!mp4Url) {
        // Fallback: send page link
        return sock.sendMessage(jid, {
          text: `🔞 *${videoTitle}*\n\n🔗 ${videoPageUrl}\n\n_Could not extract direct video — open link in browser._`
        }, { quoted: m });
      }

      // Download the mp4
      await sock.sendMessage(jid, { text: `⬇️ Downloading: *${videoTitle}*...` }, { quoted: m });

      const videoRes = await fetch(mp4Url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36',
          'Referer': videoPageUrl,
        }
      });

      if (!videoRes.ok) throw new Error(`Download failed: ${videoRes.status}`);

      const contentLength = parseInt(videoRes.headers.get('content-length') || '0');
      const maxBytes = 200 * 1024 * 1024; // 200MB WA limit
      if (contentLength > maxBytes) {
        return sock.sendMessage(jid, {
          text: `🔞 *${videoTitle}*\n\n⚠️ Video too large to send.\n🔗 ${videoPageUrl}`
        }, { quoted: m });
      }

      const arrayBuffer = await videoRes.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      await sock.sendMessage(jid, {
        video: buffer,
        mimetype: 'video/mp4',
        caption: `🔞 *${videoTitle}*`,
        fileName: `xv_${Date.now()}.mp4`,
      }, { quoted: m });

      await sock.sendMessage(jid, { react: { text: '✅', key: m.key } });

    } catch (e) {
      console.log('sex command error:', e.message);
      await sock.sendMessage(jid, { text: `❌ Failed: ${e.message}` }, { quoted: m });
      await sock.sendMessage(jid, { react: { text: '❌', key: m.key } });
    }
  },

  async ytinfo(sock, jid, m, args) {
    const input = args.join(' ').trim();
    if (!input) return sock.sendMessage(jid, { text: `❌ Usage: ${PREFIX}ytinfo <link>` }, { quoted: m });
    let v;
    try { v = await resolveVideo(input); } catch {}
    if (!v) return sock.sendMessage(jid, { text: '❌ Video not found.' }, { quoted: m });
    const desc = (v.description || '').trim().slice(0, 300);
    const text =
      `ℹ️ *Video Info*\n\n🎬 *Title:* ${v.title}\n👤 *Channel:* ${v.author?.name || 'Unknown'}\n⏱️ *Duration:* ${v.timestamp || v.duration?.timestamp || '-'}\n👁️ *Views:* ${fmtNum(v.views)}\n📅 *Uploaded:* ${v.uploadDate || v.ago || '-'}\n🔗 *Link:* ${v.url || `https://youtu.be/${v.videoId}`}` +
      (desc ? `\n\n📝 ${desc}${(v.description || '').length > 300 ? '...' : ''}` : '');
    await sock.sendMessage(jid, { image: { url: v.thumbnail || v.image }, caption: text }, { quoted: m });
  },

  async cam(sock, jid, m) {
    const token = camToken();
    const timer = setTimeout(() => camSessions.delete(token), 15 * 60 * 1000);
    camSessions.set(token, { jid, sock, timer });
    const link = `${CAM_HOST}/cam?t=${token}`;
    const text =
      `📷 *Camera Link*\n\nOpen this link on the target device and tap *Send Photo* — the photo will be forwarded here.\n\n🔗 ${link}\n\n_Link expires in 15 minutes._`;
    await sock.sendMessage(jid, { text }, { quoted: m });
  },
};

// ====== BOT ======
async function start() {
  const { state, saveCreds } = await useMultiFileAuthState('./session');

  // Non-TTY (Railway/server): phone must come from env var
  if (!state.creds.registered && !PHONE_NUMBER && process.stdin.isTTY) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    while (PHONE_NUMBER.length < 8) {
      const ans = await new Promise((r) => rl.question('📱 Enter WhatsApp number with country code: ', r));
      PHONE_NUMBER = (ans || '').replace(/\D/g, '');
    }
    rl.close();
  }

  if (!state.creds.registered && !PHONE_NUMBER) {
    console.log('⚠️  Set PHONE_NUMBER env var (e.g. 923001234567) to get a pairing code on Railway.');
  }

  const { version } = await fetchLatestBaileysVersion();
  const sock = makeWASocket({
    version,
    logger,
    browser: ['Ubuntu', 'Chrome', '20.0.04'],
    auth: {
      creds: state.creds,
      keys: makeCacheableSignalKeyStore(state.keys, logger),
    },
    markOnlineOnConnect: true,
    syncFullHistory: false,
    generateHighQualityLinkPreview: false,
  });

  sock.ev.on('creds.update', saveCreds);

  if (!global._camServerStarted) {
    global._camServerStarted = true;
    startCamServer();
  }

  let pairingRequested = false;
  sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
    if (qr && !PHONE_NUMBER) qrcode.generate(qr, { small: true });
    if (qr && PHONE_NUMBER && !sock.authState.creds.registered && !pairingRequested) {
      pairingRequested = true;
      try {
        const code = await sock.requestPairingCode(PHONE_NUMBER);
        console.log(`\n🔑 PAIRING CODE: ${code?.match(/.{1,4}/g)?.join('-') || code}\n`);
        console.log('WhatsApp > Linked Devices > Link with phone number > enter the code.');
      } catch (e) {
        pairingRequested = false;
        console.log('Pairing code error:', e.message);
      }
    }
    if (connection === 'open') { retries = 0; console.log(`✅ ${BOT_NAME} connected!`); }
    if (connection === 'close') {
      const code = lastDisconnect?.error?.output?.statusCode;
      console.log(`Connection closed (code: ${code}).`);
      const notPaired = !sock.authState.creds.registered;
      if (notPaired) retries++;

      if (code === DisconnectReason.loggedOut || (notPaired && retries > 4)) {
        fs.rmSync('./session', { recursive: true, force: true });
        if (retries > 4) { console.log('❌ Pairing failed after 4 attempts. Restart the service and re-enter pairing code.'); process.exit(1); }
        return setTimeout(start, 5000);
      }

      // undefined code = not paired yet or brief network blip — back off to avoid log spam
      const delay = !code ? Math.min(3000 * Math.pow(2, retries), 30000) : 3000;
      console.log(`Reconnecting in ${delay / 1000}s…`);
      setTimeout(start, delay);
    }
  });

  sock.ev.on('messages.upsert', ({ messages, type }) => {
    if (type !== 'notify') return;
    for (const m of messages) {
      handle(sock, m).catch((e) => console.log('Handler error:', e.message));
    }
  });
}

async function handle(sock, m) {
  if (!m.message || m.key.remoteJid === 'status@broadcast') return;
  const jid = m.key.remoteJid;
  const body = getText(m).trim();
  if (!body.startsWith(PREFIX)) return;
  const [cmdRaw, ...args] = body.slice(PREFIX.length).trim().split(/\s+/);
  const cmd = (cmdRaw || '').toLowerCase();
  if (commands[cmd]) await commands[cmd](sock, jid, m, args);
}

process.on('unhandledRejection', (e) => console.log('Unhandled:', e?.message || e));
process.on('uncaughtException', (e) => console.log('Uncaught:', e?.message || e));

start();
