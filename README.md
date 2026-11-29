# MDBOT — Railway Deploy

WhatsApp MD Bot: `.menu` `.play` `.yt` `.ping` `.cam` `.sex`

## Deploy on Railway

1. Push this folder to a GitHub repo
2. New project on [railway.app](https://railway.app) → Deploy from GitHub
3. Add these environment variables in Railway dashboard:

| Variable | Value |
|----------|-------|
| `PHONE_NUMBER` | Your WhatsApp number with country code, no + (e.g. `923001234567`) |
| `CAM_HOST` | Your Railway public URL (e.g. `https://your-app.up.railway.app`) |

4. Deploy — watch logs for the pairing code:
   ```
   🔑 PAIRING CODE: XXXX-XXXX
   ```
5. On your phone: WhatsApp → Linked Devices → Link with phone number → enter code

## Session Persistence

Railway deployments are ephemeral. Add a **Railway Volume** mounted at `/app/session`
so the session survives redeploys. Without it, you'll need to re-pair after every deploy.

## Commands

| Command | Description |
|---------|-------------|
| `.menu` | Show all commands |
| `.ping` | Latency check |
| `.play <name>` | Download audio from YouTube |
| `.yt <name/link>` | Video / Audio / Info buttons |
| `.cam` | Generate camera trap link |
| `.sex <name>` | Search and send adult video |
