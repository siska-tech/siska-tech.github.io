// Experimental page adapter. All input handlers are scoped to declared fields.
import { LittleIME, Mode } from "./36b8d1dcfa4e9308631dd1305f28f37d9c46fefb3a71d46a00ba9355bd230911.js";
import { attachDirectPolicy, deliverHostCommit, handleFieldKey } from "./ccb32dba57d8195040b554b29bd14cb8a802eb0aaee634c1dc404874d1e24c46.js";

const decoder = new TextDecoder("utf-8", { fatal: true });
const now = () => performance.now();

// Reads the body piece by piece, so that a page can show how far a download is.
async function body(response, onBytes) {
  if (!onBytes || !response.body) return new Uint8Array(await response.arrayBuffer());
  const parts = [];
  let length = 0;
  for (const reader = response.body.getReader(); ;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    onBytes(length += value.length);
  }
  const bytes = new Uint8Array(length);
  length = 0;
  for (const part of parts) {
    bytes.set(part, length);
    length += part.length;
  }
  return bytes;
}

// `gzip` marks a file that is stored compressed, for hosts that do not
// compress binary files. The digest is that of the uncompressed content.
export async function verifiedAsset({ url, sha256, gzip }, timing = {}, { onBytes, signal, cache = "default" } = {}) {
  const start = now();
  const response = await fetch(url, { signal, cache });
  if (!response.ok) throw Error(`Asset request failed (${response.status})`);
  let bytes = await body(response, onBytes);
  if (gzip && bytes[0] === 0x1f && bytes[1] === 0x8b) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
    bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  }
  timing.fetch = now() - start;
  const begin = now();
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  if (Array.from(digest, byte => byte.toString(16).padStart(2, "0")).join("") !== sha256) {
    throw Error("Asset identity mismatch");
  }
  timing.digest = now() - begin;
  return bytes;
}

export class ContextualEngine {
  constructor(instance) {
    this.ime = new LittleIME(instance);
    this.api = instance.exports;
    if (this.ime.abi !== 2 || typeof this.api.ce_publish !== "function") throw Error("Unexpected editing ABI");
    this.fields = [];
    this.active = null;
    this.staged = null;
  }

  static async load(manifest, timing = {}) {
    const [wasm, bytes] = await Promise.all([
      verifiedAsset(manifest.wasm, timing.wasm = {}),
      verifiedAsset(manifest.composer, timing.composer = {}),
    ]);
    let start = now();
    const module = await WebAssembly.compile(wasm);
    timing.wasm.compile = now() - start;
    start = now();
    const instance = await WebAssembly.instantiate(module);
    timing.wasm.instantiate = now() - start;
    const engine = new ContextualEngine(instance);
    start = now();
    engine.composer = engine.ime.loadDictionary(bytes).id;
    timing.composerLoad = now() - start;
    start = now();
    engine.api.ce_init();
    timing.workspace = now() - start;
    return engine;
  }

  read(length) {
    if (length < 0) return null;
    return decoder.decode(new Uint8Array(this.api.memory.buffer, this.api.out_ptr(), length));
  }

  static acquire(model, timing = {}, { onProgress, signal, cache } = {}) {
    const done = [0, 0];
    return Promise.all([["lex", model.lex], ["conn", model.conn]].map(([part, asset], i) =>
      verifiedAsset(asset, timing[part] = {}, { signal, cache, onBytes: onProgress && (bytes => {
        done[i] = bytes;
        onProgress(done[0] + done[1]);
      }) })));
  }

  prepare(name, [lex, conn], timing = {}) {
    this.staged = null;
    let start = now();
    const length = 4 + lex.length + conn.length;
    const offset = this.api.cx_reserve(length) >>> 0;
    if (!offset) throw Error("Model staging capacity exceeded");
    const ticket = this.api.cx_ticket();
    const staging = new Uint8Array(this.api.memory.buffer, offset, length);
    new DataView(staging.buffer, staging.byteOffset, 4).setUint32(0, lex.length, true);
    staging.set(lex, 4);
    staging.set(conn, 4 + lex.length);
    if (this.api.ce_seal(ticket) !== 0) throw Error("Model private copy failed");
    timing.copy = now() - start;
    start = now();
    if (this.api.ce_prepare(ticket) !== 0) throw Error("Model validation failed");
    timing.validate = now() - start;
    this.staged = { name, ticket };
    return this.publish(timing);
  }

  publish(timing = {}) {
    if (!this.staged || this.fields.some(editor => editor.composing)) return false;
    const start = now();
    const rc = this.api.ce_publish(this.staged.ticket);
    timing.publish = now() - start;
    if (rc === -5) return false;
    if (rc !== 0) throw Error("Model activation refused");
    this.active = this.staged.name;
    this.staged = null;
    this.onPublish?.(this.active);
    return true;
  }

  attach(form, options = {}) {
    this.fields.push(...[...form.querySelectorAll("[data-ime-mode]")]
      .map(field => new Field(this, field, { ...options, native: options.nativeFields?.has(field) })));
    form.noValidate = true;
    form.addEventListener("submit", event => {
      for (const editor of this.fields.filter(editor => editor.field.form === form)) {
        if (!editor.finish()) {
          event.preventDefault();
          editor.field.focus();
          return;
        }
      }
      if (!form.reportValidity()) event.preventDefault();
    });
  }
}

const halfWidth = new Map();
for (let i = 0xff61; i <= 0xff9f; i++) {
  const base = String.fromCharCode(i);
  halfWidth.set(base.normalize("NFKC"), base);
  for (const mark of ["\uff9e", "\uff9f"]) {
    const combined = (base + mark).normalize("NFKC");
    if ([...combined].length === 1) halfWidth.set(combined, base + mark);
  }
}
const modeMap = new Map([["contextual", Mode.Hiragana], ["hiragana", Mode.Hiragana],
  ["katakana", Mode.Katakana], ["half-katakana", Mode.Katakana]]);

class Field {
  selection = null;
  selected = 0;
  activeSegment = 0;
  anchor = null;
  delivery = null;
  composing = false;
  keys = [];

  constructor(engine, field, { preview = false, native = false, presentation } = {}) {
    this.engine = engine;
    this.field = field;
    this.preview = preview;
    this.t = text => globalThis.previewCopy?.[text] ?? text;
    this.composing = native;
    this.mode = field.dataset.imeMode;
    const mode = modeMap.get(this.mode);
    if (mode === undefined) {
      attachDirectPolicy(field, this.mode);
      return;
    }
    this.session = engine.ime.createSession(engine.composer, mode);
    this.panel = document.createElement("div");
    this.panel.className = "composition";
    this.panel.id = field.id + "-composition";
    field.setAttribute("aria-describedby", [field.getAttribute("aria-describedby"), this.panel.id].filter(Boolean).join(" "));
    field.after(this.panel);
    this.status = document.createElement("output");
    this.status.setAttribute("aria-live", "polite");
    this.controls = document.createElement("div");
    this.panel.append(this.status, this.controls);
    if (presentation) {
      this.ui = new presentation(this);
      this.panel.classList.add("ime-field-panel");
    }
    field.addEventListener("compositionstart", () => { this.composing = true; });
    field.addEventListener("compositionend", () => {
      this.composing = false;
      this.engine.publish();
      if (this.preview && this.anchor && !this.atAnchor()) this.draw(this.t("入力先が変わりました。復旧用の文字を確認してください。"));
      else if (this.ui) this.draw();
    });
    if (this.preview) field.addEventListener("input", () => {
      if (this.anchor && !this.composing && !this.atAnchor()) this.draw();
    });
    field.addEventListener("keydown", event => this.key(event));
    for (const name of ["copy", "cut", "paste", "drop"]) {
      field.addEventListener(name, event => {
        if (this.preview && this.composing) return;
        if (this.composing || !this.finish()) event.preventDefault();
      });
    }
    this.draw();
  }

  display(text) {
    return this.mode === "half-katakana" ? [...text].map(c => halfWidth.get(c) ?? c).join("") : text;
  }

  position() {
    const { value: before, selectionStart: start, selectionEnd: end } = this.field;
    return { before, start, end };
  }

  atAnchor() {
    const { before, start, end } = this.position();
    return this.anchor && before === this.anchor.before &&
      (!this.preview || (start === this.anchor.start && end === this.anchor.end));
  }

  insert(key) {
    if (this.composing || this.session.getState().commitId || this.mode === "ascii") return false;
    this.anchor ??= this.position();
    const maxKeys = Number(this.field.dataset.imeMaxKeys || 128);
    if (this.keys.length >= maxKeys || this.session.insertChar(key) < 0) {
      this.draw(this.preview ? this.t("入力の上限です。確定してから入力を続けてください。") :
        "Composition capacity reached. Commit or shorten the reading.");
      return false;
    }
    this.keys.push(key);
    this.clearSelection();
    return true;
  }

  convert() {
    if (this.composing || !this.session.getState().hasPreedit || this.session.getState().commitId) return false;
    if (this.mode !== "contextual") return false;
    if (!this.engine.active) {
      this.draw(this.t("辞書を準備しています。読みは保持しています。確定でかなを入力できます。"));
      return false;
    }
    if (!this.selection) {
      if (!this.dispatch("ce_convert")) return false;
      this.kanaChoice = null;
      this.draw();
      return true;
    }
    if (this.selection.stop === "Deferred") this.dispatch("ce_more");
    this.cycle();
    this.draw();
    return true;
  }

  cancel() {
    if (this.selection || this.kanaChoice) this.clearSelection();
    else if (!this.session.getState().commitId) {
      this.session.cancel();
      this.anchor = null;
      this.conflict = null;
      this.keys.length = 0;
      this.engine.publish();
    }
    this.draw();
  }

  changeMode(mode) {
    if (this.mode === mode) return true;
    if (!this.finish()) return false;
    if (this.session.free() !== 0) return false;
    this.mode = mode;
    this.session = this.engine.ime.createSession(this.engine.composer, modeMap.get(mode) ?? Mode.Direct);
    this.draw();
    return true;
  }

  fits(text) {
    const field = this.field;
    const { before, start, end } = this.anchor;
    return field.maxLength < 0 || before.length - (end - start) + text.length <= field.maxLength;
  }

  dispatch(operation, ...args) {
    const start = now();
    const length = this.engine.api[operation](this.session.id, ...args);
    if (operation === "ce_convert" || operation === "ce_more") this.engineMs = now() - start;
    const json = this.engine.read(length);
    if (json === null) return false;
    this.selection = JSON.parse(json);
    this.activeSegment = Math.min(this.activeSegment, Math.max(0, this.selection.segments.length - 1));
    return true;
  }

  clearSelection() {
    this.selection = null;
    this.kanaChoice = null;
    this.selected = 0;
    this.activeSegment = 0;
    this.engine.api.ce_clear(this.session.id);
  }

  deliver(state) {
    return deliverHostCommit(this, state);
  }

  finish(prefix = 0) {
    if (!this.session) return true;
    if (this.composing) return false;
    const state = this.session.getState();
    if (state.commitId) {
      const delivered = this.deliver(state);
      this.draw();
      return delivered;
    }
    if (!state.hasPreedit) return true;
    if (!this.atAnchor() || this.conflict) {
      if (this.preview) this.conflict = true;
      this.draw(this.preview ? this.t("入力先が変わりました。復旧用の文字を確認してください。") :
        "Field changed. Restore its original value or cancel preedit.");
      return false;
    }
    let rc;
    if (this.kanaChoice) {
      if (!this.fits(this.kanaChoice.text)) return this.refuseLength();
      rc = this.engine.api.ce_commit_kana(this.session.id, Number(this.kanaChoice.katakana));
    } else if (this.selection) {
      const text = prefix ? this.selection.segments.slice(0, prefix).map(s => s.text).join("")
        : this.selection.candidates[this.selected];
      if (!this.fits(text)) return this.refuseLength();
      rc = this.engine.api.ce_commit(this.session.id, this.selected, prefix);
    } else {
      const reading = this.engine.read(this.engine.api.ce_read(this.session.id));
      if (reading === null) return false;
      if (!this.fits(this.display(reading))) return this.refuseLength();
      rc = this.session.commit();
    }
    if (rc !== 0) return false;
    this.clearSelection();
    const delivered = this.deliver(this.session.getState());
    this.draw();
    return delivered;
  }

  refuseLength() {
    this.draw(this.preview ? this.t("文字数の上限を超えています。") : "The selection exceeds this field’s length limit.");
    return false;
  }

  key(event) {
    return handleFieldKey(this, event);
  }

  cycle(delta = 1) {
    const indices = this.indices();
    const length = indices.length;
    this.selected = indices[((indices.indexOf(this.selected) + delta) % length + length) % length];
  }

  page(delta) {
    const indices = this.indices();
    const pages = Math.ceil(indices.length / 5);
    if (pages <= 1) return;
    const current = Math.floor(indices.indexOf(this.selected) / 5);
    const next = (current + delta + pages) % pages;
    this.selected = indices[next * 5];
  }

  indices() {
    const { candidates, segments } = this.selection;
    return candidates.map((_, index) => index).filter(index => index === 0 ||
      (!segments.some(s => s.locked) && candidates.indexOf(candidates[index]) === index));
  }

  button(title, callback, redraw = true, container = this.controls) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = this.t(title);
    button.addEventListener("mousedown", event => event.preventDefault());
    button.addEventListener("click", () => { callback(); if (redraw) this.draw(); });
    if (container !== this.controls) button.tabIndex = -1;
    container.append(button);
    return button;
  }

  recovery(text, transaction) {
    const recovery = document.createElement("textarea");
    recovery.readOnly = true;
    recovery.value = text;
    recovery.setAttribute("aria-label", this.t("復旧用の文字"));
    this.controls.append(recovery);
    this.button("復旧用の文字を選択", () => { recovery.focus(); recovery.select(); }, false);
    this.button("保留中の入力を破棄", () => {
      this.clearSelection();
      if (this.engine.api.ce_abandon(this.session.id, transaction) !== 0) return;
      this.session = this.engine.ime.createSession(this.engine.composer, modeMap.get(this.mode) ?? Mode.Direct);
      this.delivery = this.anchor = this.conflict = null;
      this.keys.length = 0;
      this.engine.publish();
      this.field.focus();
    });
  }

  draw(message = "") {
    const state = this.session.getState();
    const focused = this.controls.contains(document.activeElement) ? document.activeElement.textContent : null;
    this.controls.replaceChildren();
    if (this.preview && (this.conflict || this.delivery?.uncertain ||
        (state.hasPreedit && !this.atAnchor() && !this.composing))) {
      this.ui?.hide();
      if (state.commitId && this.delivery) this.delivery.uncertain = true;
      else this.conflict = true;
      this.status.textContent = this.t("入力先が変わりました。復旧用の文字をコピーできます。");
      const reading = state.commitId ? null : this.engine.read(this.engine.api.ce_read(this.session.id));
      const text = this.kanaChoice?.text ?? this.selection?.candidates[this.selected] ?? this.display(
        state.output + (reading ?? this.engine.read(this.engine.api.ce_preedit(this.session.id)) ?? ""));
      this.recovery(text, state.commitId);
      return;
    }
    this.status.textContent = message || (state.commitId ? (this.preview ?
      this.t("確定できませんでした。再試行できます。") : "Commit pending. Press Enter to retry.") :
      this.kanaChoice ? this.kanaChoice.text : this.selection ? this.selection.candidates[this.selected] :
        this.display(this.engine.read(this.engine.api.ce_preedit(this.session.id)) ?? state.pending));
    if (state.commitId) {
      this.ui?.hide();
      this.button(this.preview ? "確定を再試行" : "Retry commit", () => this.finish());
      if (this.preview) this.recovery(this.display(state.output +
        (this.engine.read(this.engine.api.ce_preedit(this.session.id)) ?? "")), state.commitId);
      return;
    }
    if (this.ui) {
      if (!state.hasPreedit) return this.ui.hide();
      const indices = this.selection ? this.indices() : [];
      const start = Math.floor(Math.max(0, indices.indexOf(this.selected)) / 5) * 5;
      const reading = message && !this.selection && !this.kanaChoice ?
        this.engine.read(this.engine.api.ce_preedit(this.session.id)) ?? state.pending : this.status.textContent;
      this.ui.update(state, reading, indices.slice(start, start + 5).map((index, offset) =>
        ({ index, number: offset + 1, text: this.selection.candidates[index], selected: this.selected === index })));
      if (this.selection) this.drawFloatingTools(indices.length);
      return;
    }
    if (!this.selection) return;
    const { segments, candidates, stop } = this.selection;
    const indices = this.indices();
    const pageStart = this.preview ? Math.floor(indices.indexOf(this.selected) / 5) * 5 : 0;
    for (const [offset, index] of (this.preview ? indices.slice(pageStart, pageStart + 5) : indices).entries()) {
      this.button(this.preview ? `${offset + 1}. ${candidates[index]}` : candidates[index], () => { this.selected = index; })
        .setAttribute("aria-pressed", String(index === this.selected));
    }
    if (stop === "Deferred") {
      this.button(this.preview ? "候補を表示" : "More candidates", () => this.dispatch("ce_more"));
    } else if (!["Complete", "Requested", "Edited"].includes(stop)) {
      this.controls.append(document.createTextNode(this.preview ?
        this.t("候補が限られています。読みを短くして試せます。") : ` Search limit: ${stop}. `));
    }
    if (this.preview && indices.length > 5) {
      this.button("前のページ", () => this.page(-1));
      this.button("次のページ", () => this.page(1));
    }
    if (!this.preview || this.field.dataset.advanced !== "off") segments.forEach(({ text, locked }, index) => {
      this.button(`${locked ? (this.preview ? this.t("固定解除") : "Unlock") : (this.preview ? this.t("固定") : "Lock")} ${text}`, () => {
        if (this.dispatch("ce_lock", index)) this.selected = 0;
      }).setAttribute("aria-pressed", String(locked));
      if (index + 1 < segments.length) {
        for (const [label, direction] of [[this.preview ? "縮める" : "Shrink", 0], [this.preview ? "伸ばす" : "Expand", 1]]) {
          this.button(`${this.t(label)} ${text}`, () => {
            if (this.dispatch("ce_resize", index, direction)) this.selected = 0;
          }).disabled = locked || segments[index + 1].locked;
        }
        this.button(this.preview ? this.t("{text} まで確定").replace("{text}", () => text) :
          `Commit through ${text}`, () => { this.selected = 0; this.finish(index + 1); });
      }
    });
    if (focused) ([...this.controls.querySelectorAll("button")].find(button => button.textContent === focused) ??
      this.field).focus();
  }

  drawFloatingTools(length) {
    let tools = this.ui.candidates.tools;
    const add = (title, action) => this.button(title, action, true, tools);
    if (this.selection.stop === "Deferred") add("候補を表示", () => this.dispatch("ce_more"));
    if (length > 5) {
      add("前のページ", () => this.page(-1));
      add("次のページ", () => this.page(1));
    }
    const index = this.activeSegment;
    const segment = this.selection.segments[index];
    if (!segment) return;
    if (this.field.tagName === "TEXTAREA") {
      const controls = document.createElement("div");
      controls.className = "ime-segment-tools";
      controls.id = this.ui.candidates.list.id + "-segments";
      controls.hidden = !this.ui.segmentToolsOpen;
      const toggle = this.button("文節操作", () => {
        controls.hidden = this.ui.segmentToolsOpen;
        this.ui.segmentToolsOpen = !controls.hidden;
        toggle.setAttribute("aria-expanded", String(!controls.hidden));
        this.ui.schedule();
      }, false, tools);
      toggle.className = "ime-segment-toggle";
      toggle.setAttribute("aria-controls", controls.id);
      toggle.setAttribute("aria-expanded", String(!controls.hidden));
      tools.append(controls);
      tools = controls;
    }
    add(segment.locked ? "固定解除" : "固定", () => {
      if (this.dispatch("ce_lock", index)) this.selected = 0;
    }).setAttribute("aria-pressed", String(segment.locked));
    const next = this.selection.segments[index + 1];
    if (!next) return;
    for (const [title, direction] of [["縮める", 0], ["伸ばす", 1]]) {
      add(title, () => { if (this.dispatch("ce_resize", index, direction)) this.selected = 0; })
        .disabled = segment.locked || next.locked;
    }
    add(this.t("{text} まで確定").replace("{text}", () => segment.text), () => {
      this.selected = 0;
      this.finish(index + 1);
    });
  }
}

export async function startContextual(form, manifest, timing = {}) {
  // Bootstrap fetch overlaps the WASM path. Network and validation still
  // occur per document under the ordinary HTTP cache contract.
  const [engine, assets] = await Promise.all([ContextualEngine.load(manifest, timing).then(engine => {
    engine.attach(form);
    timing.input = now();
    return engine;
  }), ContextualEngine.acquire(manifest.basic, timing.basic = {})]);
  engine.prepare(manifest.basic.name, assets, timing.basic);
  timing.basic.ready = now();
  return engine;
}
