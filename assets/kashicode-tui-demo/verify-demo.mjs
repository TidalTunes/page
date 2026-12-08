import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (file) => readFileSync(new URL(file, import.meta.url), "utf8");
const html = read("index.html");
const script = read("demo.js");
const css = read("styles.css");
const source = [html, script, css].join("\n");

assert.match(script, /const PROMPT = "hey can you finish tetris in the arcade folder on my desktop\?/);
assert.match(html, /id="model-name">gpt-6\.2 sol</);
assert.match(html, /<span>demo<\/span>/);
assert.match(html, /id="shell-screen"/);
assert.match(script, /const command = "kashicode";/);
assert.doesNotMatch(source, /model-dialog|ctrl\+l|["']\/model["']/i);
assert.doesNotMatch(source, /\bfetch\s*\(|\b(?:XMLHttpRequest|WebSocket|EventSource|localStorage|sessionStorage|indexedDB|showSaveFilePicker)\b|https?:\/\//);
assert.doesNotMatch(html, /<form[^>]+action=/i);
console.log("Verified the scripted prompt and static demo boundaries.");
