# 🎙️ Ephemeral Voice Memo

🌐 [Español](./README.md) · [English](./README.en.md) · **Português**

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/MauricioPerera/wrangler-ephemeral-voicememo)

Grave um memorando de voz direto do navegador (sem instalar nada), receba um link para compartilhar, e deixe que ele se **autodestrua** em ~1 hora. Sem login, sem conta.

🔗 [Landing page](https://mauricioperera.github.io/wrangler-ephemeral-voicememo/)

Irmão de [wrangler-ephemeral-chat](https://github.com/MauricioPerera/wrangler-ephemeral-chat), [wrangler-ephemeral-whiteboard](https://github.com/MauricioPerera/wrangler-ephemeral-whiteboard), [wrangler-ephemeral-airdrop](https://github.com/MauricioPerera/wrangler-ephemeral-airdrop), [wrangler-ephemeral-sandbox](https://github.com/MauricioPerera/wrangler-ephemeral-sandbox) e [wrangler-ephemeral-webhook](https://github.com/MauricioPerera/wrangler-ephemeral-webhook) — mesmo padrão de conta temporária + Durable Object, mas para mandar um áudio rápido.

## Como funciona

- A gravação acontece **no navegador**, com a API nativa `MediaRecorder` — o Worker nunca tem acesso ao seu microfone, só recebe o arquivo já gravado.
- `wrangler deploy --temporary` cria uma conta temporária da Cloudflare (sem login) e faz o deploy do Worker.
- Você grava, ouve uma prévia, e se gostar, envia: recebe um link + QR para compartilhar.
- Quem abre o link ouve o áudio direto no navegador, com player e botão de download.
- O áudio fica salvo no Durable Object daquele token (SQLite, em chunks de 1MB), o mesmo padrão já testado no [wrangler-ephemeral-airdrop](https://github.com/MauricioPerera/wrangler-ephemeral-airdrop).

## Requisitos

- Node.js
- Wrangler **4.102.0 ou superior**
- **Não estar logado** no Wrangler (`wrangler logout` se já tiver sessão)
- Um navegador com suporte a `MediaRecorder` (Chrome, Firefox, Edge, Safari 14.3+) e microfone

## Deploy

```bash
git clone https://github.com/MauricioPerera/wrangler-ephemeral-voicememo.git
cd wrangler-ephemeral-voicememo
npm install
npx wrangler deploy --temporary
```

Abra a URL, dê permissão ao microfone, e grave.

### Deploy permanente (opcional)

`wrangler login` + `npx wrangler deploy` em vez de `--temporary`, ou o botão **Deploy to Cloudflare** acima.

## Funcionalidades

- **Gravação com prévia**: ouça o áudio antes de enviar, e regrave sem recarregar a página
- **Cronômetro ao vivo** durante a gravação
- **Link + QR** para compartilhar, mesmo padrão do airdrop
- **Player embutido** na página do memo — não precisa baixar para ouvir
- **Contador de reproduções**
- **Detecção automática de formato**: usa `audio/webm;codecs=opus` quando o navegador suporta (Chrome/Firefox/Edge), com fallback automático para o que o navegador oferecer (Safari usa `audio/mp4`)

## Limitações (testadas, não só teóricas)

- **Limite de 20MB por gravação** — de sobra para vários minutos de áudio em codecs comprimidos como Opus, mas não pensado para arquivos longos.
- **Sem corte/edição** — é gravar e compartilhar, não um editor de áudio.
- **Sem transcrição ou processamento** — o arquivo é salvo exatamente como sai do navegador, sem recodificação nem análise no servidor.
- Exige HTTPS e permissão explícita de microfone do usuário — não funciona se o navegador bloquear o acesso ao microfone.

## Estrutura

```
src/index.js       — Worker + Durable Object (VoiceMemo) + UI de gravação/reprodução
wrangler.jsonc      — config do Worker e binding do Durable Object
```

## Você é um agente de IA?

Veja [AGENTS.md](./AGENTS.md) para instruções de deploy autônomo com `wrangler --temporary`.
