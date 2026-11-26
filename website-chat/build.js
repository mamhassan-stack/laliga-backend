#!/usr/bin/env node
/*
 * Builds the hand-over folder: node website-chat/build.js
 *   dist/laliga-chat/laliga-chat.js            matcher + styles + widget, one file
 *   dist/laliga-chat/laliga-chat-knowledge.js  the knowledge list (editable by the academy)
 *   dist/laliga-chat/logo-on-light.png, demo.html
 */
'use strict';
const fs = require('fs');
const path = require('path');

const here = __dirname;
const out = path.join(here, 'dist', 'laliga-chat');
const read = (p) => fs.readFileSync(path.join(here, p), 'utf8');

fs.rmSync(path.join(here, 'dist'), { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const banner = '/*! LaLiga Academy Abu Dhabi — website chat (built ' + new Date().toISOString().slice(0, 10) + '). No data leaves the page. */\n';
fs.writeFileSync(path.join(out, 'laliga-chat.js'),
  banner + [read('src/matcher.js'), read('src/styles.js'), read('src/widget.js')].join('\n;\n'));
fs.writeFileSync(path.join(out, 'laliga-chat-knowledge.js'), read('src/knowledge.js'));
fs.copyFileSync(path.join(here, 'assets', 'logo-on-light.png'), path.join(out, 'logo-on-light.png'));
fs.copyFileSync(path.join(here, 'demo.html'), path.join(out, 'demo.html'));

for (const f of fs.readdirSync(out)) console.log('  ' + f + '  ' + fs.statSync(path.join(out, f)).size + ' bytes');
console.log('Built ' + path.relative(process.cwd(), out));
