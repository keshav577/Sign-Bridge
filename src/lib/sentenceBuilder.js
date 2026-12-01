/**
 * @fileoverview Turns recognised signs into a correct English and Hindi sentence.
 *
 * Indian Sign Language word order is different from English:
 *     ISL:      HOME I GO            ->  English: I go home.
 *     ISL:      YOUR NAME WHAT       ->  English: What is your name?
 *     ISL:      WATER WANT           ->  English: I want water.
 *     ISL:      TOMORROW SCHOOL GO   ->  English: I will go to school tomorrow.
 *
 * Steps:
 *   1. Letters that were fingerspelled are joined into words (names, new words).
 *   2. Words are looked up in islLexicon.js (noun, verb, question word ...).
 *   3. The sentence type is found (statement, question, command).
 *   4. Subject, verb and objects are put into English order, the verb is
 *      conjugated (go / goes / went / will go), "do/does/did" is added for
 *      questions and "not", and articles (a / the) are added.
 *   5. If the signs can mean more than one thing, the other meanings are
 *      returned as "alternatives" so the person can choose the right one.
 *
 * @module sentenceBuilder
 */

import { LEXICON, ALIASES } from "./islLexicon.js";

// ---------------------------------------------------------------------------
//  Fixed sentences for idioms that normal grammar rules cannot produce
// ---------------------------------------------------------------------------
const PATTERNS = [
  { gloss: ["I", "HERE", "TEACHER", "MEET"], en: "I am here to meet my teacher.", hi: "मैं यहाँ अपने शिक्षक से मिलने आया हूँ।" },
  { gloss: ["TIME", "WHAT"], en: "What time is it?", hi: "क्या समय हुआ है?" },
  { gloss: ["HOMEWORK", "FINISH"], en: "The homework is finished.", hi: "गृहकार्य पूरा हो गया है।" },
  { gloss: ["NOT", "UNDERSTAND", "PLEASE", "REPEAT"], en: "I don't understand. Please repeat that.", hi: "मुझे समझ नहीं आया। कृपया दोहराइए।" },
  { gloss: ["HOW", "YOU"], en: "How are you?", hi: "आप कैसे हैं?" },
  { gloss: ["YOU", "HOW"], en: "How are you?", hi: "आप कैसे हैं?" },
  { gloss: ["I", "FINE"], en: "I am fine.", hi: "मैं ठीक हूँ।" },
  { gloss: ["NOT", "UNDERSTAND"], en: "I don't understand.", hi: "मुझे समझ नहीं आया।" },
  { gloss: ["UNDERSTAND"], en: "I understand.", hi: "मुझे समझ आ गया।" },
];

// ---------------------------------------------------------------------------
//  Small helpers
// ---------------------------------------------------------------------------
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const uniq = (arr) => [...new Set(arr)];

function levenshtein(a, b) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}

/**
 * Suggests the closest known word for a fingerspelled word (fixes one wrong letter).
 * @returns {string|null}
 */
export function suggestWord(spelled) {
  const w = String(spelled || "").toUpperCase();
  if (w.length < 4 || LEXICON[w]) return null;
  let best = null;
  let bestD = 2;
  for (const key of Object.keys(LEXICON)) {
    if (key.includes(" ") || key.length < 4 || Math.abs(key.length - w.length) > 1) continue;
    const d = levenshtein(w, key);
    if (d < bestD) {
      bestD = d;
      best = key;
    }
  }
  return best;
}

// ---------------------------------------------------------------------------
//  Step 1: tokens -> nodes
// ---------------------------------------------------------------------------
/**
 * @param {Array<string|{text:string, kind?:string, t?:number}>} tokens
 * @param {{letterGapMs?:number}} [opts]
 */
function toNodes(tokens, opts = {}) {
  const gap = opts.letterGapMs ?? 1800;
  const items = tokens.map((t) => (typeof t === "string" ? { text: t, kind: "word" } : t));

  // group letters into spelled words
  const words = [];
  let buf = "";
  let lastT = null;
  const flush = () => {
    if (buf) words.push({ text: buf, spelled: true });
    buf = "";
  };
  for (const it of items) {
    if (it.kind === "letter") {
      if (buf && lastT !== null && it.t !== undefined && it.t - lastT > gap) flush();
      buf += String(it.text).toUpperCase();
      lastT = it.t ?? null;
    } else {
      flush();
      words.push({ text: String(it.text).toUpperCase().trim() });
    }
  }
  flush();

  // aliases, split, dedupe
  const flat = [];
  const suggestions = [];
  for (const w of words) {
    let text = w.text.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
    if (!text) continue;
    if (w.spelled) {
      if (LEXICON[text] || ALIASES[text]) w.spelled = false;
      else {
        const s = suggestWord(text);
        if (s) suggestions.push({ from: text, to: s });
      }
    }
    if (!w.spelled && ALIASES[text]) text = ALIASES[text];
    if (w.spelled) flat.push({ text, spelled: true });
    else if (LEXICON[text]) flat.push({ text });
    else for (const part of text.split(" ")) flat.push({ text: ALIASES[part] || part });
  }
  const deduped = flat.filter((w, i) => !(i > 0 && w.text === flat[i - 1].text && !w.spelled && LEXICON[w.text]?.pos !== "num"));

  // merge multi-word glosses (longest match first)
  const parts = deduped.flatMap((w) => (w.spelled || LEXICON[w.text] ? [w] : w.text.split(" ").map((t) => ({ text: ALIASES[t] || t }))));
  const nodes = [];
  for (let i = 0; i < parts.length; ) {
    let hit = null;
    for (let len = Math.min(4, parts.length - i); len >= 1 && !hit; len--) {
      const slice = parts.slice(i, i + len);
      if (slice.some((p) => p.spelled)) continue;
      const key = slice.map((p) => p.text).join(" ");
      if (LEXICON[key]) hit = { key, len };
    }
    if (hit) {
      nodes.push({ g: hit.key, e: LEXICON[hit.key] });
      i += hit.len;
    } else {
      const p = parts[i];
      nodes.push({ g: p.text, e: null, spelled: !!p.spelled, custom: !p.spelled });
      i++;
    }
  }
  return { nodes, suggestions };
}

// ---------------------------------------------------------------------------
//  Step 2: nodes -> clause structure
// ---------------------------------------------------------------------------
const HI_ADVERB = { SLOW: "धीरे", FAST: "तेज़ी से", QUIET: "शांति से", GOOD: "अच्छे से", LOUD: "ज़ोर से", CORRECT: "सही ढंग से", EASY: "आसानी से" };

function makeNP(n, pend) {
  return { node: n, poss: pend.poss, adjs: pend.adjs, num: pend.num, plural: !!(pend.num && pend.num.value !== 1) };
}

function analyze(nodes) {
  const c = {
    wh: null, neg: false, modal: null, yn: false, please: false, tense: null, time: [],
    subject: null, verb: null, comp: null, objects: [], predAdj: null, advs: [], pred: null,
    imperative: false, ambiguousSubject: false, unused: 0, custom: 0, tenseGiven: false,
  };
  const rest = [];
  for (const n of nodes) {
    const e = n.e;
    if (!e) { rest.push(n); continue; }
    if (e.pos === "wh") c.wh = c.wh || e;
    else if (e.pos === "neg") c.neg = true;
    else if (e.pos === "modal") {
      if (e.future) { c.tense = "future"; c.tenseGiven = true; } else c.modal = e;
    } else if (e.pos === "please") c.please = true;
    else if (e.pos === "marker") c.yn = true;
    else if (e.pos === "time") {
      c.time.push(e);
      if (e.tense && !c.tense) { c.tense = e.tense; c.tenseGiven = true; }
    } else rest.push(n);
  }
  c.custom = rest.filter((n) => n.custom).length;

  // verbs
  let verbIdx = rest.map((n, i) => (n.e?.pos === "verb" ? i : -1)).filter((i) => i >= 0);
  if (verbIdx.length > 1 && rest[verbIdx[verbIdx.length - 1]].e.gloss === "FINISH") {
    if (!c.tense) { c.tense = "past"; c.tenseGiven = true; }
    rest.splice(verbIdx[verbIdx.length - 1], 1);
    verbIdx = verbIdx.slice(0, -1);
  }
  let mainIdx = verbIdx.length ? verbIdx[verbIdx.length - 1] : -1;
  const ctrlIdx = verbIdx.find((i) => rest[i].e.control);
  if (verbIdx.length > 1 && ctrlIdx !== undefined) {
    mainIdx = ctrlIdx;
    c.verb = rest[ctrlIdx].e;
    c.comp = rest[verbIdx.find((i) => i !== ctrlIdx)].e;
    c.unused = verbIdx.length - 2;
  } else if (mainIdx >= 0) {
    c.verb = rest[mainIdx].e;
    c.unused = verbIdx.length - 1;
  }
  if (c.verb && c.verb.gloss === "FINISH" && !c.tense) { c.tense = "past"; c.tenseGiven = true; }
  if (nodes[0]?.e?.pos === "modal" && !nodes[0].e.future && nodes.length > 1) c.yn = true;
  const verbPositions = new Set(verbIdx);

  // pronoun subject; "I" directly before NAME means "my"
  let subjectPron = null;
  const body = [];
  rest.forEach((n, i) => {
    if (verbPositions.has(i)) return;
    if (n.e?.pos === "pron") {
      const next = rest[i + 1];
      if (n.g === "I" && next?.e?.gloss === "NAME") { body.push({ g: "MY", e: LEXICON.MY }); return; }
      const afterVerb = mainIdx >= 0 && i > mainIdx;
      if (!subjectPron && !(afterVerb && c.verb && c.verb.kind === "imp")) { subjectPron = n.e; return; }
      body.push({ ...n, objPron: true });
      return;
    }
    body.push(n);
  });

  // noun phrases
  const items = [];
  let pend = { poss: null, adjs: [], num: null, very: false };
  for (const n of body) {
    const e = n.e;
    if (n.objPron) { items.push({ pron: e }); continue; }
    if (!e) { items.push(makeNP(n, pend)); pend = { poss: null, adjs: [], num: null, very: false }; continue; }
    if (e.pos === "poss") pend.poss = e;
    else if (e.pos === "adj") { pend.adjs.push(pend.very ? { ...e, en: "very " + e.en, adv: "very " + e.adv, hi: "बहुत " + e.hi } : e); pend.very = false; }
    else if (e.pos === "adv" && (e.gloss === "MORE" || e.gloss === "LESS")) pend.adjs.push(e);
    else if (e.pos === "adv" && e.gloss === "VERY") pend.very = true;
    else if (e.pos === "adv") c.advs.push(e);
    else if (e.pos === "num") pend.num = e;
    else if (e.pos === "noun") { items.push(makeNP(n, pend)); pend = { poss: null, adjs: [], num: null, very: false }; }
    else if (e.pos === "conj") { /* ignored inside one clause */ }
  }
  if (pend.adjs.length) c.predAdj = pend.adjs[pend.adjs.length - 1];
  else if (pend.num) items.push({ number: pend.num });

  // roles
  if (c.verb) {
    if (subjectPron) c.subject = { pron: subjectPron };
    const verb = c.comp || c.verb;
    const kind = c.verb.kind;
    if (!c.subject) {
      if (c.wh && c.wh.gloss === "WHO") c.subject = { who: true };
      else if (c.yn) c.subject = { pron: LEXICON.YOU };
      else if (kind === "noun" && items.length && !items[0].pron) { c.subject = items.shift(); c.ambiguousSubject = false; }
      else if (kind === "I") c.subject = { pron: LEXICON.I };
      else c.imperative = true;
      if (items.length && kind !== "noun" && !c.yn && !c.wh && kind === "imp" && !c.imperative) c.ambiguousSubject = true;
      if (c.imperative && items.length === 1 && !items[0].pron) c.ambiguousSubject = true;
      if (kind === "noun" && !c.subject) c.subject = { pron: LEXICON.I };
    }
    if (c.modal === null && c.verb.gloss === "CAN") c.modal = null;
    c.objects = items;
    if (!c.objects.length && verb.defaultObject) c.objects = [{ text: verb.defaultObject }];
    if (!c.objects.length && c.imperative && verb.gloss === "HELP") c.objects = [{ pron: LEXICON.I }];
    if (c.imperative && ["GIVE", "SHOW", "BRING"].includes(verb.gloss) && !c.objects.some((o) => o.pron)) c.objects = [{ pron: LEXICON.I }, ...c.objects];
    c.advs = c.advs.concat(c.predAdj ? [{ en: c.predAdj.adv, hi: HI_ADVERB[c.predAdj.gloss] || c.predAdj.hi + " से", adjAdv: true }] : []);
    c.predAdj = null;
  } else {
    // no verb: "X is Y"
    if (subjectPron) c.subject = { pron: subjectPron };
    else if (items.length && !items[0].pron) c.subject = items.shift();
    if (c.subject && c.subject.who === undefined && !items.length && !c.predAdj && !c.wh && !c.subject.pron) c.fragment = true;
    if (items.length) c.pred = items.shift();
    if (c.modal && !c.pred && !c.predAdj) c.modal = null;
    if (!c.subject && !c.wh) c.fragment = true;
    // "WHAT YOUR NAME" and "YOUR NAME WHAT": subject is the thing asked about
  }
  if (c.subject && c.subject.pron && c.subject.pron.gloss === "YOU" && c.imperative) c.imperative = false;
  return c;
}

// ---------------------------------------------------------------------------
//  Step 3a: English
// ---------------------------------------------------------------------------
const is3sg = (subj) => !!subj && ((subj.pron && !subj.pron.plural && subj.pron.person === 3) || (!subj.pron && !subj.who && !subj.plural) || !!subj.who);

function enNP(np, opts = {}) {
  if (!np) return "";
  if (np.pron) return opts.asObject ? np.pron.enObj : np.pron.en;
  if (np.text) return np.text;
  if (np.number) return np.number.en;
  if (np.who) return "who";
  const n = np.node;
  const e = n.e;
  if (!e) return n.spelled ? cap(n.g.toLowerCase()) : n.g.toLowerCase();
  const adjs = np.adjs.map((a) => a.en).join(" ");
  let head = e.en;
  if (np.plural) head += /s$/.test(head) ? "es" : "s";
  const parts = [];
  if (np.poss) parts.push(np.poss.en);
  else if (np.num) parts.push(np.num.en);
  else if ((e.count || (e.mass && e.def && opts.article === "the")) && !np.plural && opts.article && !(opts.bare && e.bare) && !(e.mass && opts.article === "a")) parts.push(adjs && opts.article === "a" && /^[aeiou]/.test(adjs) ? "an" : opts.article === "a" && !adjs && /^[aeiou]/.test(head) ? "an" : opts.article);
  if (adjs) parts.push(adjs);
  parts.push(head);
  return parts.join(" ");
}

const ARTICLE_A = new Set(["WANT", "NEED", "HAVE", "BUY", "MAKE"]);

function enObjects(c, verbEntry, ov) {
  const v = verbEntry;
  const out = [];
  for (const o of c.objects) {
    if (o.pron) { out.push((v.prep ? v.prep + " " : "") + o.pron.enObj); continue; }
    if (o.text) { out.push(o.text); continue; }
    const e = o.node?.e;
    if (e && e.place && v.motion) {
      out.push(e.gloss === "HOME" ? "home" : "to " + enNP(o, { article: "the", bare: true }));
    } else if (v.prep) out.push(v.prep + " " + enNP(o, { article: "the" }));
    else out.push(enNP(o, { article: ARTICLE_A.has(v.gloss) ? "a" : "the", asObject: true }));
  }
  return out;
}

function beForm(subj, tense) {
  const pr = subj?.pron;
  if (tense === "past") return pr ? (pr.gloss === "I" || (!pr.plural && pr.person === 3) ? "was" : "were") : subj?.plural ? "were" : "was";
  if (pr) return pr.be;
  return subj?.plural ? "are" : "is";
}

function enSubject(c) {
  const s = c.subject;
  if (!s) return "";
  if (s.pron) return s.pron.en;
  if (s.who) return "who";
  return enNP(s, { article: "the" });
}

/** Builds the English sentence from a clause. ov = {tense, subjectMode} lets us build the other meanings. */
function renderEnglish(c, ov = {}) {
  const tense = ov.tense || c.tense || "present";
  const subj = c.subject;
  const neg = c.neg;
  const advs = c.advs.map((a) => a.en);
  const timeText = c.time.map((t) => t.en);
  const q = !!c.wh || c.yn;
  let main = []; // words in order
  let end = "?";

  const verb = c.verb;
  const head = c.verb;
  const act = c.comp || c.verb; // the verb that carries the object
  const third = is3sg(subj);
  const subjText = enSubject(c);

  // ---- clauses with a verb ----
  if (verb) {
    const objs = enObjects(c, act, ov);
    const tail = [...objs, ...advs];
    const wantsProg = c.wh && verb.prog && tense === "present" && !c.comp && !c.modal && !c.subject?.who;

    // imperative
    if (c.imperative && !q) {
      const w = [];
      if (c.please) w.push("please");
      if (neg) w.push("don't");
      w.push(verb.en);
      main = c.comp ? [...w, "to", c.comp.en, ...objs, ...advs] : [...w, ...objs, ...advs];
      return finish(cap(main.join(" ")), [...timeText], ".");
    }

    // helper: auxiliary + base verb
    // conjugated forms of the first verb word
    const first = head;
    let auxWord = null; // used for do-support, modal, be, will
    let verbWord; // what the lexical verb looks like
    const afterFirst = c.comp ? ["to", c.comp.en] : [];

    if (c.modal) {
      auxWord = neg ? c.modal.neg : c.modal.en;
      verbWord = first.en;
    } else if (wantsProg) {
      auxWord = beForm(subj, tense) + (neg ? " not" : "");
      verbWord = first.ing;
    } else if (tense === "future") {
      auxWord = neg ? "won't" : "will";
      verbWord = first.en;
    } else if (tense === "past") {
      if (neg || q) { auxWord = neg ? "didn't" : "did"; verbWord = first.en; }
      else verbWord = first.past;
    } else {
      if (neg || q) {
        auxWord = (third ? "does" : "do") + (neg ? "n't" : "");
        if (!third && neg) auxWord = "don't";
        if (third && neg) auxWord = "doesn't";
        verbWord = first.en;
      } else verbWord = third ? first.third : first.en;
    }
    if (neg && !auxWord) auxWord = "didn't";

    const body = [verbWord, ...afterFirst, ...tail];
    const wh = c.wh ? c.wh.en : null;
    if (q) {
      if (c.wh && c.subject?.who) {
        // "Who comes?"  /  "Who didn't come?"
        const simple = !c.modal && tense !== "future" && !neg;
        main = simple
          ? ["who", tense === "past" ? first.past : first.third, ...afterFirst, ...tail]
          : ["who", neg && !c.modal && tense !== "future" ? (tense === "past" ? "didn't" : "doesn't") : auxWord, verbWord, ...afterFirst, ...tail];
      } else {
        const aux = auxWord || (tense === "past" ? "did" : third ? "does" : "do");
        main = [...(wh ? [wh] : []), aux, subjText, ...(auxWord ? [verbWord] : [verbWord]), ...afterFirst, ...tail];
        if (!auxWord) main = [...(wh ? [wh] : []), aux, subjText, first.en, ...afterFirst, ...tail];
      }
      if (c.please) main.push("please");
      end = "?";
    } else {
      main = [subjText, ...(auxWord ? [auxWord, verbWord] : [verbWord]), ...afterFirst, ...tail];
      if (c.please) main.push("please");
      end = ".";
    }
    return finish(cap(main.join(" ")), q && !c.wh ? timeText : timeText, end);
  }

  // ---- no verb: fragment or "X is Y" ----
  if (c.fragment) {
    const t = enSubject(c) ? enNP(subj, { article: null }) : "";
    const text = c.please ? `${cap(t)}, please` : cap(t);
    return finish(text, timeText, ".");
  }
  const be = beForm(subj, tense);
  const comp = c.predAdj ? c.predAdj.en : c.pred ? enNP(c.pred, { article: "a" }) : "";
  const willBe = tense === "future";
  const bw = willBe ? (neg ? "won't be" : "will be") : neg ? (be === "am" ? "am not" : be === "is" ? "isn't" : be === "are" ? "aren't" : be === "was" ? "wasn't" : "weren't") : be;
  const name = subj?.node?.e?.gloss === "NAME";
  if (c.wh && !subj) {
    // a lone question word is just "What?" (not "What is?")
    return finish(cap(comp ? `${c.wh.en} ${be} ${comp}` : c.wh.en), timeText, "?");
  }
  if (c.wh) {
    const w = [c.wh.en, willBe ? "will be" : be, subjText && subj.pron ? subjText : enNP(subj, { article: "the" })];
    if (comp) w.push(comp);
    return finish(cap(w.join(" ")), timeText, "?");
  }
  if (!subj) return finish(cap(comp), timeText, ".");
  const subjectWords = enNP(subj, subj.pron ? {} : { article: name ? null : "the" });
  if (c.yn) return finish(cap([willBe ? "will" : be, subjectWords, ...(willBe ? ["be"] : []), comp].filter(Boolean).join(" ")), timeText, "?");
  return finish(cap([subjectWords, bw, comp].filter(Boolean).join(" ")), timeText, ".");

  function finish(text, tail, endChar) {
    const t = [text, ...tail].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
    return t.replace(/\bi\b/g, "I").replace(/ please$/, ", please") + (/[.?!]$/.test(t) ? "" : endChar);
  }
}

// ---------------------------------------------------------------------------
//  Step 3b: Hindi (approximate, masculine forms are used when the speaker is unknown)
// ---------------------------------------------------------------------------
function hiPastForm(past, g, plural) {
  const fem = g === "f";
  let w = past;
  if (fem) {
    if (/या$/.test(w)) w = w.replace(/या$/, "ई");
    else if (/ा$/.test(w)) w = w.replace(/ा$/, "ी");
    else if (/आ$/.test(w)) w = w.replace(/आ$/, "ई");
    if (plural) w += "ं";
    return w;
  }
  if (plural) {
    if (/या$/.test(w)) return w.replace(/या$/, "ए");
    if (/ा$/.test(w)) return w.replace(/ा$/, "े");
    if (/आ$/.test(w)) return w.replace(/आ$/, "ए");
  }
  return w;
}

const FUT_EXCEPT = { ले: [ "लू", "ले", "लें"], दे: ["दू", "दे", "दें"], हो: ["हू", "हो", "हों"], पी: ["पिऊ", "पिए", "पिएँ"] };
function hiSubjunctive(stem, person) {
  const parts = stem.split(" ");
  const last = parts.pop();
  const idx = person === 1 ? 0 : person === 3 ? 1 : 2;
  let form;
  if (FUT_EXCEPT[last]) form = FUT_EXCEPT[last][idx];
  else if (/[ाीो]$/.test(last)) form = last + (idx === 0 ? "ऊँ" : idx === 1 ? "ए" : "एँ");
  else form = last + (idx === 0 ? "ूँ" : idx === 1 ? "े" : "ें");
  return [...parts, form].join(" ").replace("ूँ", "ूँ");
}

function hiGen(c) {
  const s = c.subject;
  if (s?.pron) return s.pron.g;
  return s?.node?.e?.g || "m";
}

function hiNP(np, g) {
  if (!np) return "";
  if (np.pron) return np.pron.hi;
  if (np.text) return np.text === "that" ? "इसे" : np.text;
  if (np.number) return np.number.hi;
  const e = np.node.e;
  if (!e) return np.node.spelled ? cap(np.node.g.toLowerCase()) : np.node.g.toLowerCase();
  const ng = e.g || "m";
  const out = [];
  if (np.poss) out.push(ng === "f" ? np.poss.hiF : np.poss.hi);
  if (np.num) out.push(np.num.hi);
  for (const a of np.adjs) out.push(hiAdj(a, ng));
  out.push(e.hi);
  return out.join(" ");
}

function hiAdj(a, g) {
  if (!a.hi) return "";
  if (g === "f") return a.hiF || (/ा$/.test(a.hi) ? a.hi.replace(/ा$/, "ी") : a.hi);
  return a.hi;
}

function hiDativeSubject(c) {
  const s = c.subject;
  if (!s) return "मुझे";
  if (s.pron) return s.pron.hiDat;
  return hiNP(s) + " को";
}

function hiPossessivePlace(c) {
  const s = c.subject;
  if (s?.pron) return { I: "मेरे पास", YOU: "आपके पास", HE: "उसके पास", SHE: "उसके पास", WE: "हमारे पास", THEY: "उनके पास", IT: "इसके पास" }[s.pron.gloss];
  return hiNP(s) + " के पास";
}

function renderHindi(c, ov = {}) {
  const tense = ov.tense || c.tense || "present";
  const s = c.subject;
  const g = hiGen(c);
  const plural = !!(s?.pron?.plural || s?.plural);
  const time = c.time.map((t) => t.hi);
  const neg = c.neg ? "नहीं" : "";
  const adv = c.advs.map((a) => a.hi);
  const q = c.wh && !c.subject?.who ? c.wh.hi : "";
  const please = c.please ? "कृपया" : "";
  const subjHi = s ? (s.who ? "कौन" : hiNP(s)) : "";
  const join = (...a) => a.filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
  const endMark = (c.wh || c.yn) ? "?" : "।";
  const yn = c.yn && !c.wh ? "क्या" : "";

  if (c.verb) {
    const v = c.verb;
    const act = c.comp || c.verb;
    const objs = c.objects.map((o) => (o.pron ? o.pron.hiDat : hiNP(o, g)));
    const objGender = (() => { const o = c.objects[0]; return o?.node?.e?.g || "m"; })();

    if (c.imperative && !c.yn && !c.wh) {
      const base = [...objs, ...adv, neg ? "मत " + v.hiImp : v.hiImp];
      return join(please, ...base) + "।";
    }

    // dative constructions: चाहिए / पसंद है / पता है
    if (v.dative) {
      const dat = hiDativeSubject(c);
      let body;
      if (c.comp) {
        const cobjs = c.comp.post && objs.length ? objs.map((o) => o + " " + c.comp.post) : objs;
        const inf = c.comp.hiStem + "ना";
        body = v.gloss === "NEED" ? join(dat, ...cobjs, q, inf, "है") : join(s?.pron ? s.pron.hi : subjHi, ...cobjs, q, inf, neg, "चाहता" + (g === "f" ? "ी" : s?.pron?.plural ? "े" : "") + " " + (s?.pron ? s.pron.hiBe : "है"));
        if (g !== "f" && s?.pron?.plural) body = body.replace("चाहता े", "चाहते");
      } else {
        const aux = tense === "past" ? (v.dative === "चाहिए" ? "चाहिए था" : v.dative.replace("है", "था")) : tense === "future" ? v.dative.replace("है", "होगा") : v.dative;
        body = join(dat, ...objs, q, neg, aux);
      }
      return join(...time, yn, body) + endMark;
    }
    if (v.have) {
      const aux = tense === "past" ? "था" : tense === "future" ? "होगा" : "है";
      return join(...time, yn, q, hiPossessivePlace(c), ...objs, neg, aux) + endMark;
    }

    // normal verb
    const stem = act.hiStem;
    let verbText;
    const sp = s?.pron;
    const aux = sp ? sp.hiBe : plural ? "हैं" : "है";
    const person = sp ? sp.person : 3;
    let subjOut = subjHi;
    if (tense === "present") {
      const end = g === "f" ? "ती" : sp?.plural || s?.plural ? "ते" : "ता";
      verbText = join(neg, stem + end, aux);
      if (c.comp) verbText = join(neg, c.comp.hiStem + "ना", (c.verb.hiStem) + (g === "f" ? "ती" : "ता"), aux);
    } else if (tense === "past") {
      const trans = act.transitive;
      if (trans && s) {
        const ergative = sp ? { I: "मैंने", YOU: "आपने", HE: "उसने", SHE: "उसने", WE: "हमने", THEY: "उन्होंने", IT: "इसने" }[sp.gloss] : subjHi + " ने";
        subjOut = s.who ? "किसने" : ergative;
        verbText = join(neg, hiPastForm(act.hiPast, objGender, false));
      } else verbText = join(neg, hiPastForm(act.hiPast, g, plural || !!sp?.plural));
    } else {
      const sub = hiSubjunctive(stem, person === 1 ? 1 : plural || sp?.plural || person === 2 ? 2 : 3);
      const end = g === "f" ? "गी" : person === 2 || plural ? "गे" : "गा";
      verbText = join(neg, sub + end);
    }
    const post = act.post && objs.length ? objs.map((o) => o + " " + act.post) : objs;
    const wh = q;
    return join(...time, yn, subjOut, ...post, ...adv, wh, verbText) .replace(/\s+/g, " ") + endMark;
  }

  // no verb: "X है Y"
  const auxBe = tense === "past" ? (g === "f" ? "थी" : "था") : tense === "future" ? (g === "f" ? "होगी" : "होगा") : s?.pron ? s.pron.hiBe : plural ? "हैं" : "है";
  if (c.fragment) return join(subjHi, c.please ? "कृपया" : "") + "।";
  const comp = c.predAdj ? hiAdj(c.predAdj, g) : c.pred ? hiNP(c.pred, g) : "";
  if (c.wh && !s) return join(q, comp, comp ? auxBe : "") + "?";
  return join(...time, yn, subjHi, comp, c.wh ? q : "", neg, auxBe) + endMark;
}

// ---------------------------------------------------------------------------
//  Public: build the final sentence
// ---------------------------------------------------------------------------
/**
 * @param {Array<string|{text:string, kind?:"word"|"letter"|"motion", t?:number}>} tokens recognised signs, in order
 * @param {{letterGapMs?:number}} [opts]
 * @returns {{english:string, hindi:string, confidence:number, alternatives:Array<{english:string,hindi:string}>,
 *            gloss:string, suggestions:Array<{from:string,to:string}>, approx:boolean}}
 */
// True when a built sentence has no real words (only punctuation, or only "please")
function isEmptyText(text) {
  const t = String(text || "").replace(/[\s.,?!।]+/g, " ").trim().toLowerCase();
  return t === "" || t === "please" || t === "कृपया";
}

// The recognised words written out plainly: "Bad." / "बुरा।"
function fallbackText(nodes, lang) {
  const words = nodes.map((n) => {
    if (lang === "hi") return n.e?.hi || n.g.toLowerCase();
    return n.e?.en || n.g.toLowerCase();
  });
  const text = words.join(" ").replace(/\s+/g, " ").trim();
  return lang === "hi" ? text + "।" : cap(text) + ".";
}

export function buildSentence(tokens, opts = {}) {
  const empty = { english: "", hindi: "", confidence: 0, alternatives: [], gloss: "", suggestions: [], approx: false };
  if (!tokens || !tokens.length) return empty;
  const { nodes, suggestions } = toNodes(tokens, opts);
  if (!nodes.length) return empty;
  const gloss = nodes.map((n) => n.g).join(" ");

  // 1. exact idioms
  const glossList = nodes.map((n) => n.g);
  const pat = PATTERNS.find((p) => p.gloss.length === glossList.length && p.gloss.every((w, i) => w === glossList[i]));
  if (pat) return { english: pat.en, hindi: pat.hi, confidence: 0.97, alternatives: [], gloss, suggestions, approx: false };

  // 2. split into sentences at greetings and fixed phrases
  const segments = [];
  let cur = [];
  const pushCur = () => { if (cur.length) segments.push({ clause: cur }); cur = []; };
  for (const n of nodes) {
    if (n.e?.pos === "intj" && !(n.g === "YES" && cur.length)) { pushCur(); segments.push({ phrase: n.e }); }
    else if (n.g === "NO" && nodes.length === 1) segments.push({ phrase: { en: "No.", hi: "नहीं।" } });
    else cur.push(n);
  }
  pushCur();

  const en = [];
  const hi = [];
  let confidence = 0.92;
  let approx = false;
  let alternatives = [];
  for (const seg of segments) {
    if (seg.phrase) { en.push(seg.phrase.en); hi.push(seg.phrase.hi); continue; }
    const clause = analyze(seg.clause);
    let enText = renderEnglish(clause);
    let hiText = renderHindi(clause);
    // SAFETY NET: a single word like GOOD, BAD, MORE or a trained custom word
    // has no subject or verb, so the grammar rules can produce an empty
    // sentence. When that happens, show the recognised words themselves.
    if (isEmptyText(enText)) enText = fallbackText(seg.clause, "en");
    if (isEmptyText(hiText)) hiText = fallbackText(seg.clause, "hi");
    en.push(cap(enText));
    hi.push(hiText);
    approx = true;
    if (clause.ambiguousSubject) confidence -= 0.12;
    confidence -= 0.08 * clause.custom + 0.2 * clause.unused;
    if (segments.length === 1) alternatives = buildAlternatives(seg.clause, clause);
  }
  const english = en.join(" ");
  const hindi = hi.join(" ");
  alternatives = alternatives.filter((a) => a.english !== english);
  return { english, hindi, confidence: Math.max(0.3, Math.min(0.97, confidence)), alternatives: alternatives.slice(0, 3), gloss, suggestions, approx };
}

function buildAlternatives(clauseNodes, base) {
  const out = [];
  const add = (c, ov = {}) => {
    try { out.push({ english: renderEnglish(c, ov), hindi: renderHindi(c, ov) }); } catch {}
  };
  // different doer: command / "I" / the noun
  if (base.ambiguousSubject && base.verb) {
    const imp = analyze(clauseNodes);
    imp.subject = null; imp.imperative = true;
    add(imp);
    const me = analyze(clauseNodes);
    me.subject = { pron: LEXICON.I }; me.imperative = false;
    add(me);
    const you = analyze(clauseNodes);
    you.subject = { pron: LEXICON.YOU }; you.imperative = false;
    add(you);
  }
  // different time
  if (base.verb && !base.tenseGiven && !base.imperative && !base.verb.dative && !base.verb.have) {
    add(base, { tense: "past" });
    add(base, { tense: "future" });
  }
  const seen = new Set();
  return out.filter((a) => a.english && !seen.has(a.english) && seen.add(a.english));
}

// ---------------------------------------------------------------------------
//  Backwards compatible helper used by older code
// ---------------------------------------------------------------------------
export function assembleSentence(signTokens) {
  const r = buildSentence(signTokens);
  return { english: r.english, hindi: r.hindi, confidence: r.confidence };
}
