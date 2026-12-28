import { ContextualEngine } from "./56de1b1f51c4eaa565d9e46e99593d62ca792391453a7bf4d49d18ea04146fa7.js";
import { NativePresentation } from "./915a469ab6aa945e2f631e12bc9fd46db62e60c493f8edc69a296529f4b8308a.js";

const byId = id => document.getElementById(id);
const config = JSON.parse(byId("ime-assets").textContent);
const messages = JSON.parse(byId("ime-messages").textContent);
globalThis.previewCopy = messages; // the shared adapter looks its labels up here
const t = key => messages[key] ?? key;
const form = window.demoForm;
const message = byId("message");
const simple = document.body.dataset.profile === "simple";
const names = { lite: "Lite", full: "Full" };
const megabytes = bytes => (bytes / 1e6).toFixed(1);
// Read by the tests in tests/demo.
const demo = window.demo = { timing: {}, engine: null, dictionary: null, memory: () => demo.engine.api.memory.buffer.byteLength };

const say = text => { byId("readiness").textContent = text; };
const dictionaryButtons = [...byId("dictionaries").querySelectorAll("button")];
const modeButtons = [...byId("profiles").querySelectorAll("button")];
const controls = [...form.querySelectorAll("#writing-actions button, #profiles button, #examples button")];
for (const button of controls) button.disabled = true;

let editor;
let request = 0;
let abort;

async function useDictionary(name, cache) {
  const id = ++request;
  abort?.abort();
  abort = new AbortController();
  const model = config.models[name];
  const total = model.lex.transfer + model.conn.transfer;
  const timing = demo.timing[name] = { start: performance.now() };
  for (const button of dictionaryButtons) button.setAttribute("aria-pressed", String(button.dataset.dictionary === name));
  byId("retry").hidden = true;
  byId("loading").hidden = false;
  const show = bytes => {
    if (id !== request) return;
    byId("progress").value = Math.min(1, bytes / total);
    byId("loaded").textContent = `${megabytes(bytes)} / ${megabytes(total)} MB`;
  };
  show(0);
  say(t("loading").replace("{name}", names[name]));
  try {
    const bytes = await ContextualEngine.acquire(model, timing, { onProgress: show, signal: abort.signal, cache });
    if (id !== request) return false;
    timing.acquired = performance.now();
    if (!demo.engine.prepare(name, bytes, timing)) say(t("waiting"));
    byId("loading").hidden = true;
    return true;
  } catch (error) {
    if (id !== request) return false;
    byId("loading").hidden = true;
    byId("retry").hidden = false;
    // Not from the cache: a damaged copy may be stored there.
    byId("retry").onclick = () => useDictionary(name, "reload");
    const current = demo.dictionary;
    for (const button of dictionaryButtons) button.setAttribute("aria-pressed", String(button.dataset.dictionary === current));
    say(t(typeof DecompressionStream === "undefined" ? "old" : "failed").replace("{name}", names[name]));
    return false;
  }
}

function choose(name) {
  if (name !== demo.dictionary) return useDictionary(name);
  // Back to the dictionary in use: drop a download or a switch that is waiting.
  ++request;
  abort?.abort();
  demo.engine.staged = null;
  byId("loading").hidden = byId("retry").hidden = true;
  for (const button of dictionaryButtons) button.setAttribute("aria-pressed", String(button.dataset.dictionary === name));
  say(t("ready").replace("{name}", names[name]));
}

function setText(value, start, end, inputType) {
  message.value = value;
  message.setSelectionRange(start, end);
  message.dispatchEvent(new InputEvent("input", { inputType, bubbles: true }));
}

function setMode(mode) {
  if (!editor.changeMode(mode)) return false;
  for (const button of modeButtons) button.setAttribute("aria-pressed", String(button.dataset.mode === mode));
  return true;
}

function deleteOne() {
  if (editor.session.getState().hasPreedit) {
    message.dispatchEvent(new KeyboardEvent("keydown", { key: "Backspace", bubbles: true, cancelable: true }));
    return;
  }
  const { selectionStart: start, selectionEnd: end, value } = message;
  const from = start < end ? start : Math.max(0, start - ([...value.slice(0, start)].at(-1)?.length ?? 0));
  setText(value.slice(0, from) + value.slice(end), from, from, "deleteContentBackward");
}

function wireWriting() {
  for (const button of controls) button.disabled = false;
  const run = (id, action) => { byId(id).onclick = () => { action(); message.focus(); }; };
  for (const button of modeButtons) button.onclick = () => { setMode(button.dataset.mode); message.focus(); };
  run("convert", () => editor.convert());
  run("confirm", () => editor.finish());
  run("cancel", () => editor.cancel());
  run("clear", () => {
    if (!editor.finish() || !message.value) return;
    const { before, start, end } = editor.position();
    setText("", 0, 0, "deleteContent");
    editor.undoPoint = { before, start, end, expected: "", caret: 0 };
  });
  run("undo", () => {
    const point = editor.undoPoint;
    if (!point || editor.session.getState().hasPreedit || editor.session.getState().commitId || message.value !== point.expected ||
        message.selectionStart !== point.caret || message.selectionEnd !== point.caret) return say(t("nothingToUndo"));
    setText(point.before, point.start, point.end, "historyUndo");
    editor.undoPoint = null;
  });
  byId("copy").onclick = async () => {
    if (!editor.finish()) return;
    try {
      await navigator.clipboard.writeText(message.value);
      say(t("copied"));
    } catch {
      message.focus();
      message.select();
      say(t("selected"));
    }
  };
  for (const button of byId("examples").querySelectorAll("button")) {
    button.onclick = () => {
      message.focus();
      if (!editor.finish() || !setMode("contextual")) return;
      message.setSelectionRange(message.value.length, message.value.length);
      for (const key of button.dataset.keys) editor.insert(key);
      editor.convert();
      editor.draw();
    };
  }
  const board = byId("kana-board");
  const key = (text, action, label) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = text;
    if (label) button.setAttribute("aria-label", label);
    button.onmousedown = event => event.preventDefault();
    button.onclick = () => { action(); message.focus(); };
    byId("kana-keys").append(button);
  };
  for (const kana of "あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをんがぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽぁぃぅぇぉっゃゅょー、。") {
    key(kana, () => { if (editor.insert(kana)) editor.draw(); });
  }
  key("⌫", deleteOne, t("deleteOne"));
  // The keyboard of a phone sends finished text, not keys. Offer ours instead
  // and keep the phone's one closed while ours is open.
  const touch = matchMedia("(pointer: coarse)").matches;
  board.addEventListener("toggle", () => { message.inputMode = touch && board.open ? "none" : ""; });
  if (touch) board.open = true;
}

function adoptDraft(field, draft) {
  const input = field.field, text = input.value;
  if (!draft?.eligible || draft.observed !== text || !/^[A-Za-z'-]{1,64}$/u.test(text) ||
      input.selectionStart !== text.length || input.selectionEnd !== text.length) return;
  if (field.session.type(text) !== 0) return void field.session.cancel();
  input.setRangeText("", 0, text.length, "end");
  field.anchor = field.position();
  field.keys.push(...text);
  field.draw();
}

const wanted = new URLSearchParams(location.search).get("dictionary") === "full" ? "full" : "lite";
const starter = ContextualEngine.acquire(config.models.starter, demo.timing.starter = {}).catch(() => null);

demo.ready = (async () => {
  let engine;
  try {
    engine = await ContextualEngine.load(config, demo.timing);
  } catch {
    say(t("unavailable"));
    return false;
  }
  demo.engine = engine;
  const native = new Set([...window.early.fields].filter(([, state]) => state.composing).map(([field]) => field));
  window.early.controller.abort();
  engine.attach(form, { preview: true, nativeFields: native, presentation: simple ? undefined : NativePresentation });
  for (const field of engine.fields) adoptDraft(field, window.early.fields.get(field.field));
  editor = engine.fields.find(item => item.field === message);
  if (editor) wireWriting();
  form.addEventListener("submit", event => {
    if (!event.defaultPrevented && form.id === "business") byId("form-result").textContent = t("valid");
    event.preventDefault();
  });
  demo.timing.kana = performance.now();
  engine.onPublish = name => {
    demo.dictionary = name;
    (demo.timing[name] ??= {}).ready = performance.now();
    if (name === "starter") return;
    say(t("ready").replace("{name}", names[name]));
    for (const link of document.querySelectorAll("nav a")) {
      const url = new URL(link.href);
      url.search = name === "full" ? "?dictionary=full" : "";
      link.href = url.href;
    }
  };
  const first = await starter;
  try { if (first) engine.prepare("starter", first, demo.timing.starter); } catch { /* the chosen dictionary follows */ }
  for (const button of dictionaryButtons) {
    button.disabled = false;
    button.onclick = () => choose(button.dataset.dictionary);
  }
  return useDictionary(wanted);
})();

window.addEventListener("beforeunload", event => {
  const typed = [...form.elements].some(node => (node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement) && node.value);
  if (typed || demo.engine?.fields.some(field => field.session?.getState().hasPreedit)) event.preventDefault();
});
