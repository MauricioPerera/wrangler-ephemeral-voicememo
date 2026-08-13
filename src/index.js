const CHUNK_SIZE = 1024 * 1024; // 1MB per row, stays well under the 2MB SQL row limit
const MAX_FILE_SIZE = 20 * 1024 * 1024; // 20MB safety cap — plenty for a voice memo
const TEMP_ACCOUNT_LIFETIME_MS = 60 * 60 * 1000;

export class VoiceMemo {
  constructor(state, env) {
    this.state = state;
    this.sql = state.storage.sql;
    this.sql.exec(
      `CREATE TABLE IF NOT EXISTS meta (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        mimetype TEXT NOT NULL,
        size INTEGER NOT NULL,
        duration_ms INTEGER NOT NULL,
        chunk_count INTEGER NOT NULL,
        created_ts INTEGER NOT NULL,
        plays INTEGER NOT NULL DEFAULT 0
      )`
    );
    this.sql.exec(`CREATE TABLE IF NOT EXISTS chunks (idx INTEGER PRIMARY KEY, data BLOB NOT NULL)`);
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (request.method === "POST" && url.pathname === "/store") return this.handleStore(request);
    if (request.method === "GET" && url.pathname === "/meta") return this.handleMeta();
    if (request.method === "GET" && url.pathname === "/play") return this.handlePlay();
    return new Response("not found", { status: 404 });
  }

  async handleStore(request) {
    const mimetype = request.headers.get("x-mimetype") || "audio/webm";
    const durationMs = parseInt(request.headers.get("x-duration-ms") || "0", 10) || 0;
    const buf = await request.arrayBuffer();

    if (buf.byteLength === 0) {
      return new Response(JSON.stringify({ error: "Grabación vacía" }), { status: 400, headers: { "content-type": "application/json" } });
    }
    if (buf.byteLength > MAX_FILE_SIZE) {
      return new Response(JSON.stringify({ error: "Grabación demasiado larga (máx 20MB)" }), { status: 413, headers: { "content-type": "application/json" } });
    }

    const bytes = new Uint8Array(buf);
    const chunkCount = Math.max(1, Math.ceil(bytes.length / CHUNK_SIZE));

    this.sql.exec(`DELETE FROM chunks`);
    for (let i = 0; i < chunkCount; i++) {
      const chunk = bytes.slice(i * CHUNK_SIZE, Math.min((i + 1) * CHUNK_SIZE, bytes.length));
      this.sql.exec(`INSERT INTO chunks (idx, data) VALUES (?, ?)`, i, chunk);
    }

    this.sql.exec(
      `INSERT OR REPLACE INTO meta (id, mimetype, size, duration_ms, chunk_count, created_ts, plays)
       VALUES (1, ?, ?, ?, ?, ?, 0)`,
      mimetype, bytes.length, durationMs, chunkCount, Date.now()
    );

    return new Response(JSON.stringify({ ok: true, size: bytes.length, durationMs }), { headers: { "content-type": "application/json" } });
  }

  async handleMeta() {
    const rows = [...this.sql.exec(`SELECT mimetype, size, duration_ms, created_ts, plays FROM meta WHERE id = 1`)];
    if (!rows.length) {
      return new Response(JSON.stringify({ exists: false }), { headers: { "content-type": "application/json" } });
    }
    const row = rows[0];
    return new Response(JSON.stringify({
      exists: true,
      mimetype: row.mimetype,
      size: row.size,
      durationMs: row.duration_ms,
      plays: row.plays,
      createdTs: row.created_ts,
      expiryMs: TEMP_ACCOUNT_LIFETIME_MS,
    }), { headers: { "content-type": "application/json" } });
  }

  async handlePlay() {
    const metaRows = [...this.sql.exec(`SELECT mimetype, size FROM meta WHERE id = 1`)];
    if (!metaRows.length) return new Response("No encontrado", { status: 404 });
    const meta = metaRows[0];

    const chunkRows = [...this.sql.exec(`SELECT data FROM chunks ORDER BY idx ASC`)];
    const total = new Uint8Array(meta.size);
    let offset = 0;
    for (const row of chunkRows) {
      const arr = new Uint8Array(row.data);
      total.set(arr, offset);
      offset += arr.length;
    }

    this.sql.exec(`UPDATE meta SET plays = plays + 1 WHERE id = 1`);

    return new Response(total, {
      headers: {
        "content-type": meta.mimetype || "application/octet-stream",
        "content-length": String(meta.size),
        "cache-control": "no-store",
        "accept-ranges": "none",
      },
    });
  }
}

const STYLE = `
  :root {
    --bg: #eef0f4; --card: #ffffff; --border: #e2e5ea; --text: #1c1f26; --muted: #7a8091;
    --primary: #e0245e; --primary-text: #ffffff; --danger: #c0392b; --radius: 14px;
  }
  * { box-sizing: border-box; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    background: var(--bg); color: var(--text); margin: 0; padding: 32px 16px;
    display: flex; justify-content: center;
  }
  .app { width: 100%; max-width: 460px; }
  h1 { font-size: 18px; font-weight: 600; margin: 0 0 16px 4px; }
  .card {
    background: var(--card); border: 1px solid var(--border); border-radius: var(--radius);
    box-shadow: 0 1px 3px rgba(20,20,40,0.06); padding: 24px; text-align: center;
  }
  #expiryBanner {
    display: none; padding: 8px 12px; margin-bottom: 16px; font-size: 12.5px; border-radius: 999px;
    background: #eaf0ff; color: #33447a; text-align: center;
  }
  button {
    font-family: inherit; cursor: pointer; border: none; border-radius: 10px; font-size: 14px;
    font-weight: 600; padding: 11px 20px; transition: opacity .15s;
  }
  button:hover { opacity: .85; }
  button:disabled { opacity: .5; cursor: default; }
  .btn-primary { background: var(--primary); color: var(--primary-text); width: 100%; margin-top: 14px; }
  .btn-ghost { background: #f2f4f8; color: var(--text); width: 100%; margin-top: 10px; }
  .btn-record {
    width: 96px; height: 96px; border-radius: 50%; background: var(--primary); color: #fff;
    font-size: 34px; display: flex; align-items: center; justify-content: center; margin: 8px auto;
    box-shadow: 0 4px 14px rgba(224,36,94,0.35);
  }
  .btn-record.recording { animation: pulse 1.4s infinite; }
  @keyframes pulse { 0%,100%{ box-shadow: 0 0 0 0 rgba(224,36,94,0.45);} 50%{ box-shadow: 0 0 0 16px rgba(224,36,94,0);} }
  #timer { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 26px; margin: 12px 0 4px; color: var(--text); }
  #hint { color: var(--muted); font-size: 13px; margin-top: 6px; }
  #error { color: var(--danger); font-size: 13px; margin-top: 10px; }
  audio { width: 100%; margin-top: 12px; }
  #qrWrap { display: none; }
  #recordView { }
  .filemeta { font-size: 13px; color: var(--muted); margin: 10px 0 4px; }
  .filemeta b { color: var(--text); }
  .linkbox { display: flex; gap: 8px; margin-top: 14px; }
  .linkbox input {
    flex: 1; font-size: 12px; padding: 9px 10px; border: 1px solid var(--border); border-radius: 8px;
    color: var(--text); background: #fafbfc;
  }
  .progress { height: 6px; background: #eee; border-radius: 999px; overflow: hidden; margin-top: 14px; display: none; }
  .progress-bar { height: 100%; width: 0%; background: var(--primary); transition: width .15s; }
`;

function recordPage() {
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Grabadora de voz efímera</title>
<script src="https://cdn.jsdelivr.net/gh/davidshimjs/qrcodejs/qrcode.min.js"></script>
<style>${STYLE}</style>
</head>
<body>
<div class="app">
  <h1>🎙️ Grabadora de voz efímera</h1>
  <div class="card">
    <div id="expiryBanner"></div>

    <div id="idleView">
      <div class="btn-record" id="recordBtn">🎙️</div>
      <div id="timer">0:00</div>
      <div id="hint">Tocá para grabar</div>
      <div id="error"></div>
    </div>

    <div id="previewView" style="display:none;">
      <audio id="previewPlayer" controls></audio>
      <div class="filemeta" id="previewInfo"></div>
      <button class="btn-primary" id="uploadBtn">Subir y compartir</button>
      <button class="btn-ghost" id="rerecordBtn">Grabar de nuevo</button>
      <div class="progress" id="progress"><div class="progress-bar" id="progressBar"></div></div>
      <div id="error2"></div>
    </div>

    <div id="qrWrap">
      <audio id="resultPlayer" controls></audio>
      <div class="filemeta" id="resInfo"></div>
      <div id="qrCanvas" style="display:flex; justify-content:center; margin:8px 0 16px;"></div>
      <div class="linkbox">
        <input id="resLink" readonly>
        <button class="btn-ghost" id="copyBtn">copiar</button>
      </div>
      <button class="btn-primary" id="resetBtn">grabar otro memo</button>
    </div>
  </div>
</div>

<script>
  const idleView = document.getElementById('idleView');
  const previewView = document.getElementById('previewView');
  const qrWrap = document.getElementById('qrWrap');
  const recordBtn = document.getElementById('recordBtn');
  const timerEl = document.getElementById('timer');
  const errorEl = document.getElementById('error');
  const error2El = document.getElementById('error2');

  let mediaRecorder = null;
  let recordedChunks = [];
  let recordedBlob = null;
  let mimeType = 'audio/webm';
  let startedAt = 0;
  let elapsedMs = 0;
  let timerHandle = null;
  let recording = false;

  function fmtTime(ms) {
    const totalSec = Math.floor(ms / 1000);
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return m + ':' + String(s).padStart(2, '0');
  }

  function humanSize(n) {
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / (1024 * 1024)).toFixed(1) + ' MB';
  }

  function pickMimeType() {
    const candidates = [
      'audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'
    ];
    for (const c of candidates) {
      if (window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(c)) return c;
    }
    return '';
  }

  recordBtn.addEventListener('click', async () => {
    if (recording) { stopRecording(); return; }
    errorEl.textContent = '';
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      errorEl.textContent = 'Este navegador no soporta grabación de audio.';
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mimeType = pickMimeType();
      mediaRecorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recordedChunks = [];
      mediaRecorder.ondataavailable = (e) => { if (e.data && e.data.size > 0) recordedChunks.push(e.data); };
      mediaRecorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        recordedBlob = new Blob(recordedChunks, { type: mediaRecorder.mimeType || mimeType || 'audio/webm' });
        showPreview();
      };
      mediaRecorder.start();
      recording = true;
      startedAt = Date.now();
      elapsedMs = 0;
      recordBtn.classList.add('recording');
      recordBtn.textContent = '⏹️';
      document.getElementById('hint').textContent = 'Grabando... tocá para detener';
      timerHandle = setInterval(() => {
        elapsedMs = Date.now() - startedAt;
        timerEl.textContent = fmtTime(elapsedMs);
      }, 200);
    } catch (err) {
      errorEl.textContent = 'No se pudo acceder al micrófono: ' + (err && err.message ? err.message : 'permiso denegado.');
    }
  });

  function stopRecording() {
    if (mediaRecorder && recording) {
      mediaRecorder.stop();
      recording = false;
      clearInterval(timerHandle);
      recordBtn.classList.remove('recording');
    }
  }

  function showPreview() {
    idleView.style.display = 'none';
    previewView.style.display = 'block';
    const url = URL.createObjectURL(recordedBlob);
    const player = document.getElementById('previewPlayer');
    player.src = url;
    document.getElementById('previewInfo').textContent = fmtTime(elapsedMs) + ' · ' + humanSize(recordedBlob.size);
  }

  document.getElementById('rerecordBtn').onclick = () => {
    previewView.style.display = 'none';
    idleView.style.display = 'block';
    timerEl.textContent = '0:00';
    document.getElementById('hint').textContent = 'Tocá para grabar';
    recordBtn.textContent = '🎙️';
    recordedBlob = null;
  };

  document.getElementById('uploadBtn').onclick = () => {
    if (!recordedBlob) return;
    error2El.textContent = '';
    const progress = document.getElementById('progress');
    const progressBar = document.getElementById('progressBar');
    progress.style.display = 'block';
    progressBar.style.width = '0%';

    const xhr = new XMLHttpRequest();
    const q = '?type=' + encodeURIComponent(recordedBlob.type || 'audio/webm') + '&durationMs=' + Math.round(elapsedMs);
    xhr.open('POST', '/upload' + q);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) progressBar.style.width = Math.round((e.loaded / e.total) * 100) + '%';
    };
    xhr.onload = () => {
      progress.style.display = 'none';
      let data;
      try { data = JSON.parse(xhr.responseText); } catch { data = null; }
      if (xhr.status >= 200 && xhr.status < 300 && data && data.url) {
        showResult(data);
      } else {
        error2El.textContent = (data && data.error) ? data.error : 'Error al subir la grabación.';
      }
    };
    xhr.onerror = () => { progress.style.display = 'none'; error2El.textContent = 'Error de red al subir.'; };
    xhr.send(recordedBlob);
  };

  function showResult(data) {
    previewView.style.display = 'none';
    qrWrap.style.display = 'block';
    document.getElementById('resultPlayer').src = URL.createObjectURL(recordedBlob);
    document.getElementById('resInfo').textContent = fmtTime(elapsedMs) + ' · ' + humanSize(data.size);
    document.getElementById('resLink').value = data.url;
    new QRCode(document.getElementById('qrCanvas'), { text: data.url, width: 200, height: 200 });
    startExpiryCountdown(Date.now(), 60 * 60 * 1000);
  }

  document.getElementById('copyBtn').onclick = () => {
    const input = document.getElementById('resLink');
    input.select();
    navigator.clipboard && navigator.clipboard.writeText(input.value);
  };
  document.getElementById('resetBtn').onclick = () => location.reload();

  function startExpiryCountdown(createdTs, expiryMs) {
    const banner = document.getElementById('expiryBanner');
    banner.style.display = 'block';
    const expiresAt = createdTs + expiryMs;
    function tick() {
      const remainingMs = expiresAt - Date.now();
      if (remainingMs <= 0) {
        banner.textContent = '⏳ Este memo ya debería haber desaparecido (cuenta temporal vencida).';
        banner.style.background = '#fdd'; banner.style.color = '#a00';
        return;
      }
      const m = Math.floor(remainingMs / 60000);
      const s = Math.floor((remainingMs % 60000) / 1000);
      banner.textContent = '⏳ El link se autodestruye en ~' + m + ':' + String(s).padStart(2, '0');
      if (remainingMs < 5 * 60000) { banner.style.background = '#fee'; banner.style.color = '#a40'; }
      setTimeout(tick, 1000);
    }
    tick();
  }
</script>
</body>
</html>`;
}

function memoPage(token) {
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Escuchar memo — Grabadora efímera</title>
<style>${STYLE}</style>
</head>
<body>
<div class="app">
  <h1>🎙️ Grabadora de voz efímera</h1>
  <div class="card">
    <div id="expiryBanner"></div>
    <div id="loading">Cargando...</div>
    <div id="content" style="display:none;">
      <audio id="player" controls style="width:100%;"></audio>
      <div class="filemeta" id="info"></div>
      <a id="downloadBtn" class="btn-ghost" style="display:block; text-decoration:none; margin-top:10px;" href="#" download="memo">⬇️ Descargar audio</a>
    </div>
    <div id="notfound" style="display:none; color:#c0392b; font-size:14px;">
      Este memo no existe o ya expiró (la cuenta temporal que lo alojaba se borró).
    </div>
  </div>
</div>
<script>
  const token = ${JSON.stringify(token)};
  function fmtTime(ms) {
    const totalSec = Math.floor(ms / 1000);
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return m + ':' + String(s).padStart(2, '0');
  }
  function humanSize(n) {
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / (1024 * 1024)).toFixed(1) + ' MB';
  }
  fetch('/m/' + token + '/meta').then((r) => r.json()).then((data) => {
    document.getElementById('loading').style.display = 'none';
    if (!data.exists) {
      document.getElementById('notfound').style.display = 'block';
      return;
    }
    document.getElementById('content').style.display = 'block';
    document.getElementById('player').src = '/m/' + token + '/raw';
    document.getElementById('info').textContent = fmtTime(data.durationMs) + ' · ' + humanSize(data.size) + ' · ' + data.plays + ' reproducción(es)';
    document.getElementById('downloadBtn').href = '/m/' + token + '/raw';

    const banner = document.getElementById('expiryBanner');
    banner.style.display = 'block';
    const expiresAt = data.createdTs + data.expiryMs;
    function tick() {
      const remainingMs = expiresAt - Date.now();
      if (remainingMs <= 0) {
        banner.textContent = '⏳ Este memo ya debería haber desaparecido (cuenta temporal vencida).';
        banner.style.background = '#fdd'; banner.style.color = '#a00';
        return;
      }
      const m = Math.floor(remainingMs / 60000);
      const s = Math.floor((remainingMs % 60000) / 1000);
      banner.textContent = '⏳ Se autodestruye en ~' + m + ':' + String(s).padStart(2, '0');
      if (remainingMs < 5 * 60000) { banner.style.background = '#fee'; banner.style.color = '#a40'; }
      setTimeout(tick, 1000);
    }
    tick();
  }).catch(() => {
    document.getElementById('loading').style.display = 'none';
    document.getElementById('notfound').style.display = 'block';
  });
</script>
</body>
</html>`;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "POST" && url.pathname === "/upload") {
      const mimetype = url.searchParams.get("type") || "audio/webm";
      const durationMs = url.searchParams.get("durationMs") || "0";
      const token = crypto.randomUUID();
      const id = env.MEMO.idFromName(token);
      const stub = env.MEMO.get(id);

      const storeReq = new Request("https://memo/store", {
        method: "POST",
        body: request.body,
        headers: {
          "x-mimetype": mimetype,
          "x-duration-ms": durationMs,
        },
      });
      const res = await stub.fetch(storeReq);
      if (!res.ok) return res;
      const data = await res.json();
      return new Response(JSON.stringify({ ...data, token, url: `${url.origin}/m/${token}` }), {
        headers: { "content-type": "application/json" },
      });
    }

    const m = url.pathname.match(/^\/m\/([a-zA-Z0-9-]+)(?:\/(raw|meta))?$/);
    if (m) {
      const token = m[1];
      const sub = m[2];
      const id = env.MEMO.idFromName(token);
      const stub = env.MEMO.get(id);

      if (sub === "raw") return stub.fetch("https://memo/play");
      if (sub === "meta") return stub.fetch("https://memo/meta");
      return new Response(memoPage(token), { headers: { "content-type": "text/html; charset=utf-8" } });
    }

    if (url.pathname === "/") {
      return new Response(recordPage(), { headers: { "content-type": "text/html; charset=utf-8" } });
    }

    return new Response("Not found", { status: 404 });
  },
};
