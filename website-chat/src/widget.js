/*
 * LaLiga Academy website chat — the widget (browser only).
 * Reads its settings from its own <script> tag:
 *   data-trial      CSS selector of the element that opens the site's free-trial pop-up, or a global function name
 *   data-trial-url  fallback link for "Book a free trial"
 *   data-fonts      folder URL holding the LALIGA .otf files (as named in the LaLiga fonts zip); omitted = Arial
 *   data-position   "right" (default) or "left"
 *   data-bottom     distance of the button from the bottom of the screen in px (default 20), e.g. to sit above
 *                   a floating WhatsApp button
 *   data-lang       "en" or "ar" (default: the page's <html lang>)
 *   data-knowledge  URL of laliga-chat-knowledge.js (default: next to this script)
 *   data-logo       URL of the logo (default: logo-on-light.png next to this script)
 * Nothing is sent anywhere; only sessionStorage is used.
 */
(function () {
  'use strict';
  if (typeof window === 'undefined' || window.LaLigaChat) return;

  var M = window.LaLigaChatMatcher;
  var script = document.currentScript || (function () {
    var all = document.querySelectorAll('script[src*="laliga-chat"]');
    return all[all.length - 1];
  })();
  var ds = (script && script.dataset) || {};
  var base = script && script.src ? script.src.replace(/[^\/?#]*([?#].*)?$/, '') : '';
  var cfg = {
    trial: ds.trial || '',
    trialUrl: ds.trialUrl || '',
    fonts: ds.fonts || '',
    position: ds.position === 'left' ? 'left' : 'right',
    bottom: Math.max(0, Math.min(400, parseInt(ds.bottom, 10) || 20)),
    lang: ds.lang === 'ar' || ds.lang === 'en' ? ds.lang : (/^ar/i.test(document.documentElement.lang || '') ? 'ar' : 'en'),
    knowledge: ds.knowledge || base + 'laliga-chat-knowledge.js',
    logo: ds.logo || base + 'logo-on-light.png'
  };

  var WA = '971559473832';
  var FALLBACK = {
    en: { text: 'Message us on WhatsApp: +971 55 947 3832', btn: '💬 WhatsApp us', wa: "Hi LaLiga Academy, I'd like to know more about…" },
    ar: { text: 'راسلنا على واتساب: ‎+971 55 947 3832', btn: '💬 راسلنا على واتساب', wa: 'مرحباً أكاديمية لاليغا، أود معرفة المزيد عن…' }
  };
  var STATE_KEY = 'laliga-chat-state', TEASER_KEY = 'laliga-chat-teaser', MAX_KEEP = 40;

  // ---- storage (never trusted to exist) ------------------------------------------
  function load(key) { try { return window.sessionStorage.getItem(key); } catch (e) { return null; } }
  function save(key, val) { try { window.sessionStorage.setItem(key, val); } catch (e) { /* storage blocked */ } }

  var state = { open: false, lang: cfg.lang, msgs: [] };
  try { var saved = JSON.parse(load(STATE_KEY) || 'null'); if (saved && Array.isArray(saved.msgs)) state = saved; } catch (e) { /* ignore */ }
  function persist() { state.msgs = state.msgs.slice(-MAX_KEEP); save(STATE_KEY, JSON.stringify(state)); }

  var K = null, kFailed = false;

  // ---- fonts on the page (unique family names, no effect on the site) ------------
  if (cfg.fonts) {
    var f = cfg.fonts.replace(/\/?$/, '/');
    // Sites keep the LALIGA fonts as .woff2, .woff or .otf; the browser takes the first file that loads.
    var face = function (fam, name, w) {
      return '@font-face{font-family:"' + fam + '";src:url("' + f + name + '.woff2") format("woff2"),url("' + f + name +
        '.woff") format("woff"),url("' + f + name + '.otf") format("opentype");font-weight:' + w + ';font-display:swap}';
    };
    var st = document.createElement('style');
    st.setAttribute('data-laliga-chat', 'fonts');
    st.textContent = face('LaLigaChat Headline Wide', 'LALIGAHeadline-WideBold', 700) +
      face('LaLigaChat Headline', 'LALIGAHeadline-StdBold', 700) +
      face('LaLigaChat Text', 'LALIGAText-Regular', 400) + face('LaLigaChat Text', 'LALIGAText-Bold', 700);
    document.head.appendChild(st);
  }

  // ---- DOM -----------------------------------------------------------------------
  function el(tag, cls, attrs) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (attrs) for (var k in attrs) if (Object.prototype.hasOwnProperty.call(attrs, k)) e.setAttribute(k, attrs[k]);
    return e;
  }
  function svg(markup) { var t = document.createElement('template'); t.innerHTML = markup; return t.content.firstChild; }

  var BUBBLE = '<svg width="30" height="30" viewBox="0 0 8 8" aria-hidden="true" focusable="false">' +
    '<path d="M0 4A4 4 0 0 1 4 0V4z" fill="#fff"/><rect x="4.4" y="0" width="3.6" height="3.6" fill="#fff"/>' +
    '<path d="M0 4.4h3.6L0 8z" fill="#fff"/><path d="M8 4.4A3.6 3.6 0 0 1 4.4 8V4.4z" fill="#fff"/></svg>';
  var SHAPES = '<svg class="shapes" width="130" height="96" viewBox="0 0 130 96" aria-hidden="true" focusable="false">' +
    '<path d="M64 0a32 32 0 0 1 32 32H64z" fill="#fff"/><rect x="100" y="0" width="28" height="28" fill="#fff"/>' +
    '<path d="M100 36h30L100 66z" fill="#fff"/><path d="M64 36a32 32 0 0 0 32 32H64z" fill="#fff" opacity=".7"/></svg>';
  var SEND = '<svg width="15" height="15" viewBox="0 0 8 8" aria-hidden="true" focusable="false"><path d="M0 0l8 4-8 4 1.5-4z" fill="#fff"/></svg>';

  var host = el('div', '', { id: 'laliga-chat-root' });
  var shadow = host.attachShadow({ mode: 'open' });
  var styleEl = document.createElement('style');
  styleEl.textContent = window.LaLigaChatStyles || '';
  shadow.appendChild(styleEl);

  var root = el('div', 'root' + (cfg.position === 'left' ? ' left' : ''));
  if (cfg.bottom !== 20) root.style.bottom = cfg.bottom + 'px';
  var teaser = el('div', 'teaser', { role: 'status' }); teaser.hidden = true;
  var teaserText = el('span');
  var teaserX = el('button', 'x', { type: 'button' }); teaserX.textContent = '×';
  teaser.appendChild(teaserText); teaser.appendChild(teaserX);

  var win = el('div', 'win', { role: 'dialog', 'aria-modal': 'false', 'aria-labelledby': 'llc-title' }); win.hidden = true;
  var hd = el('div', 'hd');
  hd.appendChild(svg(SHAPES));
  var row = el('div', 'row');
  var badge = el('span', 'badge'); var logo = el('img', '', { src: cfg.logo, alt: 'LaLiga Academy Abu Dhabi' }); badge.appendChild(logo);
  var tools = el('div', 'tools');
  var langBtn = el('button', 'icon', { type: 'button' });
  var closeBtn = el('button', 'icon', { type: 'button' }); closeBtn.textContent = '×';
  tools.appendChild(langBtn); tools.appendChild(closeBtn);
  row.appendChild(badge); row.appendChild(tools); hd.appendChild(row);
  var title = el('div', 'title', { id: 'llc-title' });
  var status = el('div', 'status'); status.appendChild(el('span', 'dot')); var statusText = el('span'); status.appendChild(statusText);
  hd.appendChild(title); hd.appendChild(status);
  var body = el('div', 'body', { 'aria-live': 'polite' });
  var form = el('form', 'input');
  var input = el('input', '', { type: 'text', maxlength: '500', autocomplete: 'off' });
  var send = el('button', 'send', { type: 'submit' }); send.appendChild(svg(SEND));
  form.appendChild(input); form.appendChild(send);
  win.appendChild(hd); win.appendChild(body); win.appendChild(form);

  var launch = el('button', 'launch', { type: 'button', 'aria-expanded': 'false' });
  launch.appendChild(svg(BUBBLE));
  root.appendChild(teaser); root.appendChild(win); root.appendChild(launch);
  shadow.appendChild(root);

  // ---- text ------------------------------------------------------------------------
  function copy() { return K ? K.copy[state.lang] : null; }
  function applyLang() {
    var c = copy(), L = state.lang;
    root.setAttribute('dir', L === 'ar' ? 'rtl' : 'ltr');
    root.setAttribute('lang', L);
    if (L === 'ar') root.classList.add('left'); else if (cfg.position !== 'left') root.classList.remove('left');
    title.textContent = c ? c.title : (L === 'ar' ? 'اسأل الأكاديمية' : 'ASK THE ACADEMY');
    statusText.textContent = c ? c.status : '';
    input.placeholder = c ? c.placeholder : '';
    input.setAttribute('aria-label', c ? c.placeholder : 'Message');
    langBtn.textContent = c ? c.langSwitch : (L === 'ar' ? 'EN' : 'عربي');
    langBtn.setAttribute('aria-label', L === 'ar' ? 'English' : 'العربية');
    closeBtn.setAttribute('aria-label', c ? c.close : 'Close chat');
    launch.setAttribute('aria-label', c ? c.open : 'Open chat with LaLiga Academy');
    send.setAttribute('aria-label', c ? c.send : 'Send');
    teaserText.textContent = c ? c.teaser : '';
    teaserX.setAttribute('aria-label', c ? c.close : 'Close');
  }

  // Bot text: **bold**, line breaks and links to the academy's own pages. Never used for visitor text.
  function richText(node, text) {
    String(text).split('\n').forEach(function (line, i) {
      if (i) node.appendChild(document.createElement('br'));
      line.split(/(\*\*[^*]+\*\*)/).forEach(function (part) {
        if (/^\*\*[^*]+\*\*$/.test(part)) { var b = document.createElement('strong'); b.textContent = part.slice(2, -2); node.appendChild(b); return; }
        part.split(/(https?:\/\/[^\s]+|laligaacademyabudhabi\.com\/[a-z]+)/).forEach(function (seg) {
          if (/^(https?:\/\/|laligaacademyabudhabi\.com\/)/.test(seg)) {
            var href = /^https?:/.test(seg) ? seg : 'https://' + seg;
            var a = el('a', '', { href: href, target: '_blank', rel: 'noopener' }); a.textContent = seg; node.appendChild(a);
          } else if (seg) node.appendChild(document.createTextNode(seg));
        });
      });
    });
  }

  function renderMsg(m) {
    var b = el('div', 'msg ' + (m.from === 'me' ? 'me' : 'bot'));
    if (m.lang) b.setAttribute('lang', m.lang);
    // Each message keeps its own direction, so an Arabic reply reads right in the English window and vice versa.
    b.setAttribute('dir', m.from === 'me' ? 'auto' : (m.lang === 'ar' ? 'rtl' : 'ltr'));
    if (m.from === 'me') b.textContent = m.text; else richText(b, m.text);
    body.appendChild(b);
    if (m.buttons && m.buttons.length) {
      var p = el('div', 'pills');
      m.buttons.forEach(function (btn, i) {
        var x = el('button', 'pill' + (btn.action === 'whatsapp' ? ' solid' : ''), { type: 'button' });
        x.textContent = btn.label;
        x.addEventListener('click', function () { onButton(btn); });
        p.appendChild(x);
      });
      body.appendChild(p);
    }
  }
  function renderAll() {
    while (body.firstChild) body.removeChild(body.firstChild);
    state.msgs.forEach(renderMsg);
    body.scrollTop = body.scrollHeight;
  }
  function push(m) { state.msgs.push(m); persist(); renderMsg(m); body.scrollTop = body.scrollHeight; }

  function botSay(reply) {
    var dots = el('div', 'msg bot typing', { 'aria-label': copy() ? copy().typing : '…' });
    dots.appendChild(el('i')); dots.appendChild(el('i')); dots.appendChild(el('i'));
    body.appendChild(dots); body.scrollTop = body.scrollHeight;
    setTimeout(function () {
      if (dots.parentNode) dots.parentNode.removeChild(dots);
      push({ from: 'bot', text: reply.text, buttons: reply.buttons, lang: reply.lang });
    }, 400 + Math.floor(Math.random() * 300));
  }

  function fallbackReply() {
    var f = FALLBACK[state.lang];
    return { text: f.text, lang: state.lang, buttons: [{ label: f.btn, action: 'whatsapp' }] };
  }
  function greet() {
    if (state.msgs.length) return;
    if (!K) { push(Object.assign({ from: 'bot' }, fallbackReply())); return; }
    var r = M.answer('', state.lang, K);
    push({ from: 'bot', text: r.text, buttons: r.buttons, lang: r.lang });
  }

  // ---- actions -----------------------------------------------------------------------
  function openWhatsApp() {
    var text = K ? K.contact.waText[state.lang] : FALLBACK[state.lang].wa;
    window.open('https://wa.me/' + WA + '?text=' + encodeURIComponent(text), '_blank', 'noopener');
  }
  function openTrial() {
    var target = null;
    if (cfg.trial) {
      try { target = document.querySelector(cfg.trial); } catch (e) { target = null; }
      if (target) { close(); target.click(); return; }
      var fn = window[cfg.trial];
      if (typeof fn === 'function') { close(); fn(); return; }
    }
    if (cfg.trialUrl) { window.open(cfg.trialUrl, '_self'); return; }
    openWhatsApp();
  }
  function onButton(btn) {
    if (btn.action === 'whatsapp') return openWhatsApp();
    if (btn.action === 'trial') return openTrial();
    if (btn.action === 'link') return window.open(btn.value, '_blank', 'noopener');
    if (!K) return botSay(fallbackReply());
    push({ from: 'me', text: btn.label, lang: state.lang });
    if (btn.action === 'ask') botSay(M.answerTopic(btn.value, state.lang, K));
    else if (btn.action === 'say') botSay(M.answer(btn.value, state.lang, K));
  }
  function onSubmit(e) {
    e.preventDefault();
    var text = input.value.slice(0, 500);
    input.value = '';
    if (!text.trim()) return;
    push({ from: 'me', text: text });
    if (!K) return botSay(fallbackReply());
    var typed = M.detectLang(text);
    botSay(M.answer(text, typed || state.lang, K));
  }

  function hideTeaser() { teaser.hidden = true; save(TEASER_KEY, '1'); }
  function open(restoring) {
    state.open = true; persist(); hideTeaser();
    win.hidden = false; root.classList.add('open'); launch.setAttribute('aria-expanded', 'true');
    greet(); renderAll();
    // Reopened by a page change: show it, but don't grab focus (and the phone keyboard).
    if (restoring !== true) setTimeout(function () { input.focus(); }, 30);
  }
  function close() {
    state.open = false; persist();
    win.hidden = true; root.classList.remove('open'); launch.setAttribute('aria-expanded', 'false');
    launch.focus();
  }
  function setLang(L) {
    if (L !== 'en' && L !== 'ar') return;
    state.lang = L; persist(); applyLang();
  }

  launch.addEventListener('click', function () { if (win.hidden) open(); else close(); });
  closeBtn.addEventListener('click', close);
  teaserX.addEventListener('click', hideTeaser);
  teaserText.addEventListener('click', open);
  langBtn.addEventListener('click', function () { setLang(state.lang === 'ar' ? 'en' : 'ar'); });
  form.addEventListener('submit', onSubmit);
  win.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { e.stopPropagation(); close(); return; }
    if (e.key !== 'Tab') return;
    var f = win.querySelectorAll('button, input, a[href]');
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1], active = shadow.activeElement;
    if (e.shiftKey && active === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
  });

  // ---- start ------------------------------------------------------------------------
  function ready() {
    applyLang();
    // A chat left open stays open on the next page on a computer; on a phone (full screen) it waits for a tap.
    var phone = window.matchMedia && window.matchMedia('(max-width: 480px)').matches;
    if (state.open && !phone) open(true);
    else if (state.open) { state.open = false; persist(); }
    if (!load(TEASER_KEY)) setTimeout(function () { if (win.hidden && !load(TEASER_KEY) && K) { teaser.hidden = false; save(TEASER_KEY, '1'); } }, 8000);
  }
  function mount() { (document.body || document.documentElement).appendChild(host); }

  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);
  if (window.LALIGA_CHAT_KNOWLEDGE) { K = window.LALIGA_CHAT_KNOWLEDGE; ready(); }
  else {
    var ks = document.createElement('script');
    ks.src = cfg.knowledge; ks.async = true;
    ks.onload = function () { K = window.LALIGA_CHAT_KNOWLEDGE || null; kFailed = !K; ready(); };
    ks.onerror = function () { kFailed = true; ready(); };
    document.head.appendChild(ks);
  }
  applyLang();

  window.LaLigaChat = { open: open, close: close, setLang: setLang };
})();
