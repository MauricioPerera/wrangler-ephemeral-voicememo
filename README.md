# 🎙️ Ephemeral Voice Memo

🌐 **Español** · [English](./README.en.md) · [Português](./README.pt.md)

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/MauricioPerera/wrangler-ephemeral-voicememo)

Grabá un mensaje de voz desde el navegador (sin instalar nada), obtené un link para compartirlo, y que se **autodestruya solo** en ~1 hora. Sin login, sin cuenta.

🔗 [Landing page](https://mauricioperera.github.io/wrangler-ephemeral-voicememo/)

Hermano de [wrangler-ephemeral-chat](https://github.com/MauricioPerera/wrangler-ephemeral-chat), [wrangler-ephemeral-whiteboard](https://github.com/MauricioPerera/wrangler-ephemeral-whiteboard), [wrangler-ephemeral-airdrop](https://github.com/MauricioPerera/wrangler-ephemeral-airdrop), [wrangler-ephemeral-sandbox](https://github.com/MauricioPerera/wrangler-ephemeral-sandbox) y [wrangler-ephemeral-webhook](https://github.com/MauricioPerera/wrangler-ephemeral-webhook) — mismo patrón de cuenta temporal + Durable Object, pero para mandar un audio rápido.

## Cómo funciona

- La grabación ocurre **en el navegador**, con la API nativa `MediaRecorder` — el Worker nunca tiene acceso a tu micrófono, solo recibe el archivo ya grabado.
- `wrangler deploy --temporary` crea una cuenta de Cloudflare temporal (sin login) y despliega el Worker.
- Grabás, escuchás una vista previa, y si te convence lo subís: te da un link + QR para compartir.
- Quien abre el link escucha el audio directamente en el navegador, con reproductor y botón de descarga.
- El audio se guarda en el Durable Object del token (SQLite, en chunks de 1MB), igual que el patrón ya probado en [wrangler-ephemeral-airdrop](https://github.com/MauricioPerera/wrangler-ephemeral-airdrop).

## Requisitos

- Node.js
- Wrangler **4.102.0 o superior**
- **No estar logueado** en Wrangler (`wrangler logout` si ya tenés sesión)
- Un navegador con soporte de `MediaRecorder` (Chrome, Firefox, Edge, Safari 14.3+) y micrófono

## Deploy

```bash
git clone https://github.com/MauricioPerera/wrangler-ephemeral-voicememo.git
cd wrangler-ephemeral-voicememo
npm install
npx wrangler deploy --temporary
```

Abrí la URL, dale permiso al micrófono, y grabá.

### Deploy permanente (opcional)

`wrangler login` + `npx wrangler deploy` en vez de `--temporary`, o el botón **Deploy to Cloudflare** de arriba.

## Funcionalidades

- **Grabación con vista previa**: escuchás el audio antes de subirlo, y podés volver a grabar sin recargar la página
- **Cronómetro en vivo** mientras grabás
- **Link + QR** para compartir, mismo patrón que el airdrop
- **Reproductor embebido** en la página del memo — no hace falta descargar para escuchar
- **Contador de reproducciones**
- **Autodetección de formato**: usa `audio/webm;codecs=opus` si el navegador lo soporta (Chrome/Firefox/Edge), con fallback automático a lo que el navegador ofrezca (Safari usa `audio/mp4`)

## Limitaciones (probadas, no solo teóricas)

- **Tope de 20MB por grabación** — de sobra para varios minutos de audio a codecs comprimidos como Opus, pero no pensado para archivos largos.
- **No hay recorte/edición** — es grabar y compartir, no un editor de audio.
- **No hay transcripción ni procesamiento** — el archivo se guarda tal cual sale del navegador, no se re-codifica ni se analiza en el servidor.
- Requiere HTTPS y permiso de micrófono explícito del usuario — no funciona si el navegador bloquea el acceso al micrófono.

## Estructura

```
src/index.js       — Worker + Durable Object (VoiceMemo) + UI de grabación/reproducción
wrangler.jsonc      — config del Worker y binding del Durable Object
```

## ¿Sos un agente de IA?

Ver [AGENTS.md](./AGENTS.md) para instrucciones de despliegue autónomo con `wrangler --temporary`.
