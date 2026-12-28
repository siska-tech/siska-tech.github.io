// littleime.mjs — hand-written JS glue for the ime-wasm adapter.
// No dependencies, no CDN: everything is loaded from same-origin files.
//
// Engine model: WASM + dictionary are (re)created per page load; nothing is
// assumed to survive a navigation (instant start).
// All conversion is local; this module makes zero network requests after
// `LittleIME.load()`.

const EXPECTED_ABI = 2;

export const Mode = Object.freeze({ Hiragana: 0, Katakana: 1, Direct: 2 });

export const Action = Object.freeze({
  Backspace: 1,
  Delete: 2,
  MoveLeft: 3,
  MoveRight: 4,
  Convert: 5,
  NextCandidate: 6,
  PreviousCandidate: 7,
  ExpandSegment: 8,
  ShrinkSegment: 9,
  Commit: 10,
  Cancel: 11,
  SwitchLanguage: 12,
});

// Engine SessionState (ime-core): only two variants. Pending text without a
// candidate list is `Idle`; a shown candidate list is `Selecting`.
export const State = Object.freeze({ Idle: 0, Selecting: 1 });

export class LittleIME {
  /** @type {WebAssembly.Instance} */
  #inst;
  #decoder = new TextDecoder("utf-8");
  #dicts = new Map(); // dictId -> {stats}
  static async load(wasmUrl = "assets/ime_wasm.wasm", { onPhase } = {}) {
    const t0 = performance.now();
    const resp = await fetch(wasmUrl);
    if (!resp.ok) throw new Error(`fetch ${wasmUrl}: HTTP ${resp.status}`);
    const bytes = await resp.arrayBuffer();
    const tFetch = performance.now();
    const module = await WebAssembly.compile(bytes);
    const tCompile = performance.now();
    const inst = await WebAssembly.instantiate(module, {});
    const tInst = performance.now();
    const api = new LittleIME(inst);
    if (api.abi !== EXPECTED_ABI) {
      throw new Error(`ABI mismatch: module=${api.abi} expected=${EXPECTED_ABI}`);
    }
    if (onPhase) {
      onPhase({
        fetchMs: tFetch - t0,
        compileMs: tCompile - tFetch,
        instantiateMs: tInst - tCompile,
        totalMs: tInst - t0,
        wasmBytes: resp.headers.get("content-length") ? Number(resp.headers.get("content-length")) : null,
      });
    }
    return api;
  }

  constructor(inst) {
    this.#inst = inst;
    this.exports = inst.exports;
  }

  get abi() {
    return this.exports.abi_version();
  }

  #bytesView(ptr, len) {
    return new Uint8Array(this.exports.memory.buffer, ptr, len);
  }

  /** Load a dictionary (Uint8Array). Returns {id, stats, loadMs}. */
  loadDictionary(bytes) {
    return this.#uploadDictionary(bytes, 0);
  }

  /** Replace an unused dictionary and return its new handle. */
  replaceDictionary(id, bytes) {
    const result = this.#uploadDictionary(bytes, id);
    this.#dicts.delete(id);
    return result;
  }

  /** Release an unused dictionary. Returns the raw ABI result code. */
  freeDictionary(id) {
    const rc = this.exports.dict_free(id);
    if (rc === 0) this.#dicts.delete(id);
    return rc;
  }

  #uploadDictionary(bytes, replace) {
    const t0 = performance.now();
    const ptr = this.exports.ime_alloc(bytes.length) >>> 0;
    if (ptr === 0) throw new Error("dictionary upload allocation refused");
    const ticket = this.exports.ime_upload_id();
    this.#bytesView(ptr, bytes.length).set(bytes);
    const id = replace === 0
      ? this.exports.dict_load(ptr, bytes.length, ticket)
      : this.exports.dict_replace(replace, ptr, bytes.length, ticket);
    if (id <= 0) throw new Error(`dict_load rejected (code ${id})`);
    const stats = this.dictStats(id);
    const rec = { id, stats };
    this.#dicts.set(id, rec);
    return { ...rec, loadMs: performance.now() - t0 };
  }

  dictStats(id) {
    const n = this.exports.dict_stats(id);
    if (n <= 0) return null;
    return JSON.parse(this.#readOut());
  }

  #readOut() {
    const ptr = this.exports.out_ptr();
    const len = this.exports.out_len();
    return this.#decoder.decode(this.#bytesView(ptr, len).slice());
  }

  /** Create a session over dictId in `mode` (see `Mode`). */
  createSession(dictId, mode = Mode.Hiragana) {
    const s = this.exports.session_new(dictId, mode);
    if (s <= 0) throw new Error(`session_new failed (code ${s})`);
    return new ImeSession(this, s);
  }

  /** @internal */
  _freeSession(s) {
    return this.exports.session_free(s);
  }

  /** @internal */
  _readState(s) {
    const n = this.exports.session_state(s);
    if (n <= 0) throw new Error("session_state failed");
    return JSON.parse(this.#readOut());
  }
}

export class ImeSession {
  #ime;
  #id;

  constructor(ime, id) {
    this.#ime = ime;
    this.#id = id;
  }

  get id() {
    return this.#id;
  }

  /** Feed one character (returns engine rc: 0 ok, negative refused). */
  insertChar(ch) {
    return this.#ime.exports.session_insert(this.#id, ch.codePointAt(0));
  }

  /** Feed a whole string, one scalar at a time; stops at first refusal. */
  type(text) {
    for (const ch of text) {
      const rc = this.insertChar(ch);
      if (rc < 0) return rc;
    }
    return 0;
  }

  action(a) {
    return this.#ime.exports.session_action(this.#id, a);
  }

  convert() {
    return this.action(Action.Convert);
  }
  next() {
    return this.action(Action.NextCandidate);
  }
  prev() {
    return this.action(Action.PreviousCandidate);
  }
  commit() {
    return this.action(Action.Commit);
  }

  acknowledge(transaction) {
    return this.#ime.exports.session_ack(this.#id, transaction);
  }
  cancel() {
    return this.action(Action.Cancel);
  }
  backspace() {
    return this.action(Action.Backspace);
  }
  switchMode() {
    return this.action(Action.SwitchLanguage);
  }

  /** @returns {{state:number,mode:number,pending:string,hasPreedit:boolean,output:string,commitId:number,candidates:Array,selected:number,caret:number}} */
  getState() {
    return this.#ime._readState(this.#id);
  }

  free() {
    if (this.#id === 0) return 0;
    const rc = this.#ime._freeSession(this.#id);
    if (rc === 0) this.#id = 0;
    return rc;
  }
}
