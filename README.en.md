# 🎙️ Ephemeral Voice Memo

🌐 [Español](./README.md) · **English** · [Português](./README.pt.md)

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/MauricioPerera/wrangler-ephemeral-voicememo)

Record a voice memo straight from the browser (nothing to install), get a link to share it, and have it **self-destruct** in ~1 hour. No login, no account.

🔗 [Landing page](https://mauricioperera.github.io/wrangler-ephemeral-voicememo/)

Sibling of [wrangler-ephemeral-chat](https://github.com/MauricioPerera/wrangler-ephemeral-chat), [wrangler-ephemeral-whiteboard](https://github.com/MauricioPerera/wrangler-ephemeral-whiteboard), [wrangler-ephemeral-airdrop](https://github.com/MauricioPerera/wrangler-ephemeral-airdrop), [wrangler-ephemeral-sandbox](https://github.com/MauricioPerera/wrangler-ephemeral-sandbox) and [wrangler-ephemeral-webhook](https://github.com/MauricioPerera/wrangler-ephemeral-webhook) — same temp account + Durable Object pattern, but for sending a quick voice note.

## How it works

- Recording happens **in the browser**, using the native `MediaRecorder` API — the Worker never has access to your microphone, it only receives the already-recorded file.
- `wrangler deploy --temporary` creates a disposable Cloudflare account (no login) and deploys the Worker.
- You record, preview the audio, and if you like it, upload it: you get a link + QR to share.
- Whoever opens the link listens to the audio right in the browser, with a player and a download button.
- The audio is stored in that token's Durable Object (SQLite, in 1MB chunks), same proven pattern as [wrangler-ephemeral-airdrop](https://github.com/MauricioPerera/wrangler-ephemeral-airdrop).

## Requirements

- Node.js
- Wrangler **4.102.0 or newer**
- **Not logged in** to Wrangler (`wrangler logout` if you have a session)
- A browser with `MediaRecorder` support (Chrome, Firefox, Edge, Safari 14.3+) and a microphone

## Deploy

```bash
git clone https://github.com/MauricioPerera/wrangler-ephemeral-voicememo.git
cd wrangler-ephemeral-voicememo
npm install
npx wrangler deploy --temporary
```

Open the URL, grant microphone permission, and record.

### Permanent deploy (optional)

`wrangler login` + `npx wrangler deploy` instead of `--temporary`, or the **Deploy to Cloudflare** button above.

## Features

- **Recording with preview**: listen to the audio before uploading, and re-record without reloading the page
- **Live timer** while recording
- **Link + QR** to share, same pattern as the airdrop tool
- **Embedded player** on the memo page — no need to download to listen
- **Play counter**
- **Automatic format detection**: uses `audio/webm;codecs=opus` when the browser supports it (Chrome/Firefox/Edge), falling back automatically to whatever the browser offers (Safari uses `audio/mp4`)

## Limitations (tested, not just theoretical)

- **20MB cap per recording** — plenty for several minutes of audio at compressed codecs like Opus, but not meant for long files.
- **No trimming/editing** — it's record-and-share, not an audio editor.
- **No transcription or processing** — the file is stored exactly as it comes out of the browser, never re-encoded or analyzed server-side.
- Requires HTTPS and explicit microphone permission from the user — won't work if the browser blocks mic access.

## Structure

```
src/index.js       — Worker + Durable Object (VoiceMemo) + recording/playback UI
wrangler.jsonc      — Worker config and Durable Object binding
```

## Are you an AI agent?

See [AGENTS.md](./AGENTS.md) for autonomous deployment instructions with `wrangler --temporary`.
