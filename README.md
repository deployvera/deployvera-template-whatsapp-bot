# WhatsApp bot template

[![Deploy on DeployVera](https://deployvera.com/badge/deploy.svg)](https://deployvera.com/register?next=%2Fclientarea%2Fdeployments%2Fnew%3Ftemplate%3Dwhatsapp-bot)

A WhatsApp Cloud API webhook bot that runs in its own always-on container. No dependencies, Node 20+.

- Answers Meta's webhook verification (`GET /webhook`).
- Checks every delivery's `X-Hub-Signature-256` against your app secret and refuses unsigned requests.
- Replies `200` to Meta first, then does the work, and skips duplicate message ids (Meta retries slow deliveries).
- Echoes text messages back. Put your own logic in `replyTo()` in `server.js`: an LLM call, an n8n webhook, a booking lookup.

## Environment variables

| Name | Where to find it |
|---|---|
| `WHATSAPP_TOKEN` | Meta app > WhatsApp > API Setup (use a permanent system-user token in production) |
| `WHATSAPP_PHONE_NUMBER_ID` | Meta app > WhatsApp > API Setup |
| `WHATSAPP_VERIFY_TOKEN` | Any random string you choose; enter the same value in Meta |
| `WHATSAPP_APP_SECRET` | Meta app > App settings > Basic > App secret |

Until all four are set, the webhook refuses requests.

## Connect it to Meta

1. Deploy with the button above, then add the four variables in the project's settings.
2. In Meta, set the callback URL to `https://<your-domain>/webhook` and the verify token to `WHATSAPP_VERIFY_TOKEN`.
3. Subscribe to the `messages` field and send the number a message.

Health check: `GET /health`. Run the tests with `npm test`.

## Türkçe

Kendi konteynerinde, uyumadan çalışan WhatsApp Cloud API botu. Yukarıdaki düğmeyle kur, dört ortam değişkenini ekle, Meta'da geri çağırma adresini `https://alan-adin/webhook` yap. Bot mantığını `server.js` içindeki `replyTo()` fonksiyonuna yaz.
