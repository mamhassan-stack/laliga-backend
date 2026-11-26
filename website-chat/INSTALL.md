# LaLiga Academy website chat — installation

A small chat window for laligaacademyabudhabi.com. It answers visitors' questions (programmes, teams, training
times, term dates, fees from the fees page) in English and Arabic, and sends anything about trials or personal
matters to WhatsApp or the site's free-trial pop-up.

**It runs entirely in the visitor's browser.** It sends nothing to any server, sets no cookies, loads nothing from
other websites and needs no API key. It uses `sessionStorage` only to remember the open conversation during a
visit. It draws inside its own Shadow DOM, so the site's CSS (Bootstrap etc.) can't change it and it can't change
the site.

## 1. Copy the folder

Copy the `laliga-chat/` folder into the site's public folder, so that this address works:
`https://laligaacademyabudhabi.com/laliga-chat/laliga-chat.js`

| File | What it is |
|---|---|
| `laliga-chat.js` | the chat (one file) |
| `laliga-chat-knowledge.js` | the answers, prices and dates — the only file to edit for updates |
| `logo-on-light.png` | the academy logo in the chat header |
| `demo.html` | a test page (can be deleted after testing) |

## 2. Add one line to the main layout

Put this just before `</body>` in the layout every page uses (in Laravel, the main Blade layout):

```html
<script src="/laliga-chat/laliga-chat.js" defer
        data-trial="#SELECTOR-OF-THE-FREE-TRIAL-BUTTON"
        data-fonts="/PATH/TO/THE/SITE/FONTS/"></script>
```

| Option | Required | What to put |
|---|---|---|
| `data-trial` | yes | A CSS selector of the element that opens the site's existing free-trial pop-up. The chat's "Book a free trial" button clicks it. You can also give the name of a global JavaScript function that opens the pop-up. |
| `data-trial-url` | no | A page to open instead, if there is no pop-up to click (e.g. `/#trial`). |
| `data-fonts` | no | The folder where the site already keeps the LALIGA font files. The chat looks for `LALIGAHeadline-WideBold`, `LALIGAHeadline-StdBold`, `LALIGAText-Regular` and `LALIGAText-Bold` there, as `.woff2`, `.woff` or `.otf` (whichever exists). Without it the chat uses Arial. |
| `data-position` | no | `left` to put the button bottom-left. Default: bottom-right (bottom-left on Arabic pages). |
| `data-bottom` | no | Distance of the chat button from the bottom of the screen, in pixels (default `20`). If the site already has a floating WhatsApp button in the same corner, either set this above it (e.g. `80`) or use `data-position="left"`. |
| `data-lang` | no | `en` or `ar`. Default: the page's `<html lang>`. |

**Finding `data-trial`:** open the page in Chrome, right-click the button that opens the free-trial pop-up →
Inspect, and use its `id` (`#its-id`) or a class unique to it (`.its-class`). If nothing is found, the chat falls
back to `data-trial-url`, then to WhatsApp, so the button never does nothing.

The script tag can be added to every page; including it twice does no harm (only one chat appears).

## 3. Test

1. Open `/laliga-chat/demo.html` — the coral button appears bottom-right; open it and ask "fees for U10".
2. On the real site, open the chat, press **Book a free trial** — the site's pop-up should open.
3. Press **WhatsApp us** — WhatsApp opens on +971 55 947 3832 with a message ready.
4. Switch to عربي in the chat header — the chat turns right-to-left.

## Updating prices, dates or answers

Edit `laliga-chat-knowledge.js` only (plain text and numbers). Prices must match the fees page
(`/price`). After saving, clear the site's cache if it has one.

## Removing it

Delete the script line from the layout.
