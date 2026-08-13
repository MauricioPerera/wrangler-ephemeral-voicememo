# AGENTS.md

Instructions for AI agents deploying and using this project autonomously.

## What this is

A voice memo recorder: record audio in the browser (native `MediaRecorder`), upload it, get a shareable link + QR. Same disposable-account pattern as the sibling repos ([wrangler-ephemeral-chat](https://github.com/MauricioPerera/wrangler-ephemeral-chat/blob/master/AGENTS.md), [-whiteboard](https://github.com/MauricioPerera/wrangler-ephemeral-whiteboard), [-airdrop](https://github.com/MauricioPerera/wrangler-ephemeral-airdrop), [-sandbox](https://github.com/MauricioPerera/wrangler-ephemeral-sandbox), [-webhook](https://github.com/MauricioPerera/wrangler-ephemeral-webhook)).

**Important for an agent evaluating this repo**: recording audio (accessing a microphone) is a **browser-only** capability (`navigator.mediaDevices.getUserMedia` + `MediaRecorder`). This Worker cannot record anything itself — it only stores and serves audio a human already recorded through the page. If your task is "have the agent generate/record audio," this repo doesn't do that; it's a sharing tool for audio a person records in their own browser.

## Deploy

```bash
npm install
npx wrangler deploy --temporary
```

- Requires Wrangler **4.102.0+**.
- Must **not** be logged in (`wrangler whoami` should say not authenticated; run `wrangler logout` if needed).
- `wrangler deploy --temporary` prints a claim URL with a strict **60-minute window** — a human must open it and complete login to keep the deployment past that window.
- If a stale `wrangler-temporary-account.toml` exists from a previous expired session, delete it before redeploying — otherwise you get `Authentication error [code: 10000]` against a dead temp account.

## Architecture (identical pattern to wrangler-ephemeral-airdrop)

- One Durable Object (`VoiceMemo`) per token, with SQLite storage: a `meta` row (mimetype, size, duration, play count) and a `chunks` table (1MB BLOB rows, to stay under the 2MB SQL row size limit).
- `POST /upload?type=<mimetype>&durationMs=<n>` with the raw audio bytes as body → creates a token, proxies to the DO's `/store`, returns `{ token, url, size, durationMs }`.
- `GET /m/<token>` → HTML playback page.
- `GET /m/<token>/meta` → JSON metadata.
- `GET /m/<token>/raw` → raw audio bytes with the original `content-type`, increments the play counter.
- 20MB cap per recording (`MAX_FILE_SIZE` in `src/index.js`), same constant and same 413 rejection logic as the airdrop project — reuse that repo's AGENTS.md verification notes for this code path, it's unchanged.

## Programmatic verification (no real microphone needed)

You don't need actual audio hardware to verify the storage/playback pipeline works — a synthetic binary blob round-trips through the exact same code path as a real recording:

```js
const bytes = new Uint8Array(2_500_000);
for (let i = 0; i < bytes.length; i++) bytes[i] = (i * 37 + 11) % 256;
const blob = new Blob([bytes], { type: 'audio/webm' });

const up = await fetch('/upload?type=audio/webm&durationMs=12345', { method: 'POST', body: blob });
const { token, url } = await up.json();

const raw = new Uint8Array(await (await fetch(`/m/${token}/raw`)).arrayBuffer());
// raw should byte-for-byte match `bytes`, and /m/<token>/meta should report size, durationMs, plays: 1
```

This is exactly how this repo was verified before publishing (2.5MB multi-chunk blob, byte-perfect round trip, `/meta` correct, play counter incremented, unknown-token `/meta` returns `{exists:false}`).

## Known gotchas (found via live testing, not just docs)

1. **Recording is 100% client-side, no WASM involved.** The initial idea for this whole family of tools explored whether WASM could add capabilities beyond JS execution (audio/video). The conclusion: recording itself needs zero WASM — `MediaRecorder` is a native browser API. WASM would only make sense for *server-side* audio processing (trimming, waveform generation), which this MVP deliberately does not include, to avoid CPU/memory limits on `--temporary` accounts.
2. **MediaRecorder output format varies by browser.** Chrome/Firefox/Edge default to `audio/webm;codecs=opus`; Safari (14.3+) uses `audio/mp4`. The client code probes `MediaRecorder.isTypeSupported()` against a candidate list and falls back to the browser's default if none match — don't hardcode a single mimetype when testing across browsers.
3. **Duration is tracked client-side with a timer, not read from the recorded blob.** `MediaRecorder`-produced `webm` blobs are a known source of unreliable/`Infinity` duration metadata in some browsers when read back via the native `<audio>` element. This project sidesteps that by measuring elapsed wall-clock time in JS while recording and sending it as `durationMs`, displaying that value instead of relying on `audio.duration`.
4. **The oversized-file (>20MB) rejection path was not independently re-tested against this specific deploy** — a 21MB synthetic upload in the verification browser pane repeatedly timed out (tooling issue, not a server issue: the code path is byte-identical to `wrangler-ephemeral-airdrop`'s `MAX_FILE_SIZE` check, which was previously verified live to return 413). Treat it as inherited-verified, not freshly confirmed, if precision matters for your task.

## Verification performed for this repo

- Deployed live via `wrangler deploy --temporary`.
- `POST /upload` with a 2.5MB synthetic multi-chunk binary blob → `200`, correct `size`/`durationMs` in response.
- `GET /m/<token>/meta` → correct `size`, `durationMs`, `plays`, `createdTs`, `expiryMs`.
- `GET /m/<token>/raw` → byte-for-byte identical to the uploaded blob, correct `content-type`, play counter incremented from 0 to 1.
- `GET /m/<token>` (playback page) → renders duration (`0:12`), size (`2.4 MB`), play count, expiry countdown banner, and points the `<audio>` element at the correct `/raw` URL.
- `GET /m/<unknown-token>/meta` → `{"exists": false}`.
