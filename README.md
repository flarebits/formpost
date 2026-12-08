# FormPost

**One form endpoint on Cloudflare Workers, delivered everywhere.**

[![demo_hero](https://github.com/user-attachments/assets/db462b37-0fa7-455c-baf6-aaf26420a593)](#)

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/flarebits/formpost)

Point any HTML form or `fetch` call at `/send/<formId>`, and FormPost delivers each submission to every channel you list.

- **No backend.** Plain form posts get a `303` redirect. Requests with `Accept: application/json` get JSON back.
- **Deliver anywhere.** SMTP, Cloudflare Email, Pushover, Discord, Slack, Teams, Google Chat, Telegram, ntfy, Opsgenie, PagerDuty, WhatsApp, browser push and webhooks, all configured as [shoutrrr](https://shoutrrr.nickfedor.com/)-style URLs.
- **Spam protection.** Origin allow-list, honeypot, required fields, per-form [Turnstile](https://developers.cloudflare.com/turnstile/) and per-IP rate limiting.
- **Config in KV.** One JSON document per form. Changes need no redeploy.

## Deploy

**Button:** click the button above. It creates the `FLAREBITS_FORMPOST` KV namespace on the first build. `DEFAULT_TURNSTILE_SECRET` is optional; set it afterwards in the dashboard or with `cf workers secrets update`.

**Manually** (needs Node 26 and pnpm 12, uses the [`cf` CLI](https://developers.cloudflare.com/cf/)):

```sh
pnpm install
pnpm cf auth login
pnpm run deploy
pnpm cf workers secrets update DEFAULT_TURNSTILE_SECRET --worker formpost   # optional
```

`cf deploy` creates a KV namespace titled `formpost-flarebits-formpost` but doesn't write its id back. Copy the id into `wrangler.json` → `kv_namespaces[0].id`.

## Add a form

Each KV key is a form id (`[A-Za-z0-9_-]`, up to 64 characters):

```jsonc
// contact.json
{
  "origins": ["example.com"],
  "notify": [
    "smtp://user:pass@smtp.example.com:587/?from=forms@example.com&to=me@example.com",
    "pushover://shoutrrr:APP_TOKEN@USER_KEY"
  ],
  "redirect": "https://example.com/thanks",
  "honeypot": "website",
  "required": ["name", "email", "message"]
}
```

```sh
pnpm cf kv keys put contact --namespace-id <ID> --file contact.json
```

| Key | Default | |
| --- | --- | --- |
| `origins` | `["*"]` | Sites allowed to post. Missing or empty allows any origin. See [Origins](#origins) |
| `notify` | required | Where to deliver. See [Notify URLs](#notify-urls) |
| `redirect` | back to `Referer` | Where plain form posts land after a successful send |
| `subject` | `New submission: <id>` | The notification's subject or title |
| `turnstile` | `DEFAULT_TURNSTILE_SECRET` | This form's Turnstile secret key, or `false` to turn it off. See [Turnstile](#turnstile) |
| `honeypot` | `_gotcha` | A hidden field. If it has a value, FormPost reports success and sends nothing. Realistic names such as `website` catch more bots |
| `required` | none | Fields that must be non-blank. Otherwise the response is `400 missing fields: …` |
| `meta` | `true` | Appends `<IP> <City>, <Country>` and the User-Agent below the fields, after a blank line |

The config is cached for 60s. An invalid config returns `500 form misconfigured`; the reason is logged without credentials (`pnpm cf observability tail --worker formpost`).

## Use it from a page

```html
<form action="https://formpost.<you>.workers.dev/send/contact" method="post">
  <input name="name" required>
  <input name="email" type="email" required>   <!-- becomes Reply-To -->
  <textarea name="message" required></textarea>
  <input name="website" style="display:none" tabindex="-1" autocomplete="off">   <!-- honeypot -->
  <div class="cf-turnstile" data-sitekey="YOUR_SITE_KEY"></div>                    <!-- if Turnstile is on -->
  <button>Send</button>
</form>
<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>
```

```js
await fetch("https://formpost.<you>.workers.dev/send/contact", {
  method: "POST",
  headers: { "content-type": "application/json", accept: "application/json" },
  body: JSON.stringify({ name, email, message }),
}); // → { ok: true } | { ok: false, error }
```

Fields whose names start with `_` aren't forwarded. Only the first 50 fields are sent, values over 4,000 characters are cut with `…`, bodies over 1 MB are rejected, and file uploads are dropped.

## Notify URLs

Each notify URL uses [shoutrrr](https://shoutrrr.nickfedor.com/) syntax; [src/notify/](src/notify/) has one file per service. Parameter names are case-insensitive, and `?title=` overrides the subject on any target. A submission counts as delivered if at least one target succeeds. If every target fails, the response is `502`.

| Scheme | URL | Notes |
| --- | --- | --- |
| `smtp` | `smtp://[user:pass@]host[:port]/?from=…&to=a@x,b@x` | Port defaults to 587 (Workers block 25). Percent-encode `@` and `:` in the credentials. [Parameters](#smtp-parameters) |
| `cfemail`\* | `cfemail://sender@your-domain/?to=me@example.com` | [Cloudflare Email Service](https://developers.cloudflare.com/email-service/), with no credentials. On the Free plan, recipients must be [verified destination addresses](https://developers.cloudflare.com/email-service/configuration/destination-addresses/) |
| `pushover` | `pushover://shoutrrr:APP_TOKEN@USER_KEY/?devices=a,b&priority=1` | Priority 1 or 2 is sent as high priority; anything lower as normal |
| `discord` | `discord://TOKEN@WEBHOOK_ID[?thread_id=…]` | From `discord.com/api/webhooks/WEBHOOK_ID/TOKEN` |
| `slack` | `slack://hook:WORKSPACE-ID-TOKEN@webhook`<br>`slack://xoxb:REST-OF-BOT-TOKEN@CHANNEL_ID` | The legacy `slack://WORKSPACE/ID/TOKEN` form also works |
| `teams` | `teams://?host=<url-encoded workflow URL>` | Power Automate Workflows only. `webhook.office.com` connectors are retired |
| `googlechat` | `googlechat://chat.googleapis.com/v1/spaces/SPACE/messages?key=…&token=…` | The webhook URL with `https` swapped for `googlechat`. `hangouts://` is an alias |
| `telegram` | `telegram://BOT_TOKEN@telegram?chats=CHAT_ID,@channel,CHAT_ID:THREAD_ID` | `channels` is an alias for `chats` |
| `ntfy` | `ntfy://[HOST]/[BASE/]TOPIC?token=…&priority=high` | Host defaults to `ntfy.sh`. Use `disabletls=yes` for plain http. Authenticate with `token`; basic auth isn't supported |
| `opsgenie` | `opsgenie://[api.eu.opsgenie.com]/API_KEY?responders=team:ops&tags=a,b&priority=P1` | P1–P2 → P1, P3 → P3, anything else → P5 |
| `pagerduty` | `pagerduty:///INTEGRATION_KEY?severity=error` | Events API v2. `error` is sent as `critical` |
| `generic` | `generic+https://host/path?template=json&@Header=v&$field=v`<br>`generic://host/path?secret=whsec_…` | shoutrrr semantics: `@` adds a header, `$` adds a JSON field. With `secret=`, sends a signed [Standard Webhooks](https://www.standardwebhooks.com/) POST |
| `whatsapp`\* | `whatsapp://ACCESS_TOKEN@PHONE_NUMBER_ID/?to=447700900000&template=NAME&language=en` | Cloud API. Needs an approved template with body `{{1}}` (subject) and `{{2}}` (fields) |
| `webpush`\* | `webpush://?endpoint=…&p256dh=…&auth=…&vapidpublic=…&vapidprivate=…&vapidsubject=mailto:…` | Pushes to one browser subscription. URL-encode the endpoint |

\* Not in shoutrrr; the URL format is FormPost's own. Other shoutrrr services (gotify, matrix, mattermost and so on) are rejected; `generic+https://` usually covers them.

For email (`smtp` and `cfemail`), From and To always come from the URL, because sending as the visitor would fail SPF/DMARC. The form's `email` field becomes Reply-To. Each email gets a unique `References` header, so Gmail shows every submission separately instead of grouping them.

<details>
<summary id="smtp-parameters">SMTP parameters</summary>

| Param | Alias | Default | |
| --- | --- | --- | --- |
| `from` | `fromaddress` | required | |
| `to` | `toaddresses` | required | Comma-separated; `+` is kept as-is |
| `subject` | `title` | form `subject` | |
| `auth` | | negotiated | `plain`, `login`, `crammd5`, `none` |
| `encryption` | | `auto` | `auto` (implicit TLS on 465, STARTTLS otherwise), `implicittls`, `explicittls`, `none` |
| `usestarttls` | `starttls` | `yes` | |

</details>

## Spam protection

### Origins

| Pattern | Allows |
| --- | --- |
| `example.com` | `example.com` and `www.example.com`, any scheme and port |
| `*.example.com` | any subdomain, but not `example.com` itself |
| `https://app.example.com` | exactly that origin |
| `*` | any origin |

If the request has no `Origin` header, the origin of `Referer` is used instead.

### Turnstile

| `turnstile` in the form config | Result |
| --- | --- |
| `"0x4AAA…"` | That form's own secret key is verified |
| `false` | Turnstile is off for that form |
| missing | Uses `DEFAULT_TURNSTILE_SECRET` if it's set; otherwise Turnstile is off |

A Turnstile widget only covers a limited set of hostnames, so different sites can use different widgets. Put each widget's site key in the page; FormPost only needs the secret.

### Rate limit

5 requests per IP per form every 60s, set in `wrangler.json` → `ratelimits[0].simple` for the whole deployment. `period` must be 10 or 60, and counts are approximate and kept separately in each Cloudflare location. Change `namespace_id` (`730418`) if another Worker in your account already uses it.

## Development

```sh
cp .dev.vars.example .dev.vars
cp .dev.example.json .dev.json
pnpm dev         # http://localhost:5173 with local KV
pnpm typecheck
pnpm test        # vitest in the Workers runtime
pnpm types       # regenerate .cloudflare/types
```

[.dev.example.json](.dev.example.json) has a form config for every option and notify scheme, keyed by form id, with placeholder credentials. Put your real credentials in `.dev.json`, which is gitignored. To test a form locally, seed one config into the local KV and post to it. The local namespace id is `<binding>-<worker>`:

```sh
pnpm cf kv keys put minimal --namespace-id FLAREBITS_FORMPOST-formpost --local \
  --body "$(node -p "JSON.stringify(require('./.dev.json').minimal)")"
pnpm dev
curl -X POST http://localhost:5173/send/minimal -H 'origin: http://localhost:5173' \
  -H 'accept: application/json' -H 'content-type: application/json' -d '{"name":"Ada","message":"hi"}'
# → {"ok":true} and a notification on your phone
```

`wrangler.json` is the source of truth: the Deploy button reads it, and [cloudflare.config.ts](cloudflare.config.ts) imports it for `cf`.
