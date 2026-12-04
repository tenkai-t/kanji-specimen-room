"use strict";

const builtIns = [
  {id:"elements", name:"元素の一字漢字", icon:"銅", glyphClass:"taiwan", entries:elementEntries},
  {id:"fish", name:"魚へんの漢字", icon:"鯛", glyphClass:"fish-glyph", entries:fishEntries},
];
const modeNames = {choice:"4択", write:"書き取り", read:"読み"};
const storageKey = "kanji-specimen-room-v1";
const byId = id => document.getElementById(id);
let storageFailed = false;
let data = {review:{}};
try {
  const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
  if (saved?.review && typeof saved.review === "object") data = saved;
} catch { storageFailed = true; }

function save() {
  try { localStorage.setItem(storageKey, JSON.stringify(data)); }
  catch { storageFailed = true; }
  byId("storageNote").hidden = !storageFailed;
}
let activeThemeId = "elements";
let activeMode = "choice";
let activeRange = "all";
let currentView = "home";
let session;
const activeTheme = () => builtIns.find(theme => theme.id === activeThemeId);
const reviewKey = (id, mode) => id + "/" + mode;
function reviewSet(id, mode) {
  const saved = data.review[reviewKey(id, mode)] || [];
  if (id !== "elements") return new Set(saved);
  const revised = {
    "鉄":"鐵", "燐":"磷", "矽":"硅", "鎝":"鍀", "砈":"砹",
    "錼":"鎿", "鈽":"鈈", "鋂":"鎇", "鉳":"錇", "鉲":"鐦",
  };
  return new Set(saved.map(kanji => revised[kanji] || kanji));
}
const kana = text => text.normalize("NFKC").trim().replace(/[ァ-ヶ]/g, letter =>
  String.fromCodePoint(letter.codePointAt(0) - 0x60));
const isKana = text => /^[ぁ-ゖー]+$/u.test(kana(text));
const clueFor = entry => entry.clue || entry.reading[0];
const readingLabel = entry => entry.kind === "on" ? "音読み" : "訓読み・和名";
const katakana = value => value.replace(/[ぁ-ゖ]/g, letter => String.fromCodePoint(letter.codePointAt(0) + 0x60));
const readingsFor = entry => entry.reading.map(reading => entry.kind === "on" ? katakana(reading) : reading);
const overlaps = (left, right) => left.some(reading => right.includes(reading));

function rangesFor(theme) {
  const all = {id:"all", label:"すべて", entries:theme.entries};
  if (theme.id === "elements") {
    const boundaries = [1, 21, 41, 61, 81, 101, 119];
    return [all, ...boundaries.slice(0, -1).map((from, index) => {
      const to = boundaries[index + 1] - 1;
      return {id:String(from), label:`原子番号 ${from}〜${to}`, entries:theme.entries.filter(entry => entry.atomic >= from && entry.atomic <= to)};
    })];
  }
  return [
    all,
    {id:"familiar", label:"基本の30字", entries:theme.entries.slice(0, 30)},
    {id:"kun", label:"訓読み・和名", entries:theme.entries.filter(entry => entry.kind === "kun")},
    {id:"on", label:"音読み", entries:theme.entries.filter(entry => entry.kind === "on")},
  ];
}
function selectedEntries() {
  const ranges = rangesFor(activeTheme());
  return (ranges.find(range => range.id === activeRange) || ranges[0]).entries;
}

function shuffle(values) {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function node(tag, content, className) {
  const el = document.createElement(tag);
  if (content !== undefined) el.textContent = content;
  if (className) el.className = className;
  return el;
}
function button(label, action, className) {
  const el = node("button", label, className);
  el.type = "button";
  el.addEventListener("click", action);
  return el;
}

function openView(view) {
  currentView = view;
  for (const id of ["home","quiz","results","catalog"]) byId(id).hidden = id !== view;
  const homeTab = byId("homeTab");
  if (view === "home") homeTab.setAttribute("aria-current", "page");
  else homeTab.removeAttribute("aria-current");
  window.scrollTo(0, 0);
}

function updateHome() {
  byId("storageNote").hidden = !storageFailed;
  const cards = builtIns.map(theme => {
    const el = button(undefined, () => { activeThemeId = theme.id; activeRange = "all"; updateHome(); byId("theme-" + theme.id).focus(); }, "theme");
    el.id = "theme-" + theme.id;
    el.setAttribute("aria-pressed", String(theme.id === activeThemeId));
    const icon = node("span", theme.icon, theme.id === "fish" ? "tile fish" : "tile");
    icon.setAttribute("aria-hidden", "true");
    const title = node("strong", theme.name);
    el.append(icon, title, node("small", theme.entries.length + "字"));
    return el;
  });
  byId("themes").replaceChildren(...cards);
  document.querySelectorAll("[data-mode]").forEach(el => el.setAttribute("aria-pressed", String(el.dataset.mode === activeMode)));
  const ranges = rangesFor(activeTheme());
  const rangeSelect = byId("range");
  rangeSelect.replaceChildren(...ranges.map(range => {
    const option = node("option", `${range.label}（${range.entries.length}字）`);
    option.value = range.id;
    return option;
  }));
  if (!ranges.some(range => range.id === activeRange)) activeRange = "all";
  rangeSelect.value = activeRange;
  const count = selectedEntries().length;
  const amount = byId("amount");
  for (const option of amount.options) {
    option.disabled = option.value !== "all" && Number(option.value) > count;
    if (option.value === "all") option.textContent = "全" + count + "問";
  }
  if (amount.selectedOptions[0]?.disabled) amount.value = "all";
  const missed = reviewSet(activeThemeId, activeMode);
  const due = selectedEntries().filter(entry => missed.has(entry.kanji)).length;
  byId("review").hidden = !due;
  byId("reviewNote").textContent = due ? "復習待ち " + due + "字" : "";
}
function showHome() { updateHome(); openView("home"); }
function start(theme = activeTheme(), mode = activeMode, pool = theme.entries, limit = pool.length) {
  if (!pool.length) return;
  session = {theme, mode, questions:shuffle(pool).slice(0, limit), position:0, attempts:[], graded:false};
  openView("quiz");
  drawQuestion();
}
const entryNow = () => session.questions[session.position];

function drawQuestion() {
  const {theme, mode, position, questions} = session;
  const entry = entryNow();
  session.graded = false;
  const glyphClass = theme.glyphClass || "glyph";
  byId("model").className = "square model glyph " + glyphClass;
  byId("quizLabel").textContent = theme.name + " ／ " + modeNames[mode] + " ／ " + (position + 1) + " / " + questions.length;
  byId("bar").style.width = (position + 1) / questions.length * 100 + "%";
  byId("instruction").textContent = {
    choice:entry.kind ? "この読みの漢字を選びましょう。" : "この名前を表す漢字を選びましょう。",
    write:entry.kind ? "この読みの漢字を一字書きましょう。" : "この名前を漢字一字で書きましょう。",
    read:theme.id === "elements" ? "この一字が表す元素の日本語名を答えましょう。" :
      theme.id === "fish" ? readingLabel(entry) + "をかなで答えましょう。" : "この漢字の読みを答えましょう。",
  }[mode];
  const symbol = byId("symbol");
  const elementClue = entry.symbol ? `原子番号 ${entry.atomic}　${entry.symbol}` : "";
  const fishClue = entry.kind ? readingLabel(entry) : "";
  symbol.hidden = mode === "read" || !(elementClue || fishClue);
  symbol.textContent = elementClue || fishClue;
  const prompt = byId("prompt");
  prompt.className = mode === "read" ? "prompt glyph " + glyphClass : "prompt";
  prompt.textContent = mode === "read" ? entry.kanji : entry.kind === "on" ? katakana(clueFor(entry)) : clueFor(entry);
  const related = byId("shapeClue");
  const sharedReading = entry.kind && theme.entries.some(other => other !== entry && other.reading.includes(clueFor(entry)));
  related.hidden = mode === "read" || !entry.part || !(entry.kind === "on" || sharedReading);
  related.textContent = entry.part ? "字形のヒント　魚 ＋ " + entry.part : "";
  byId("options").hidden = mode !== "choice";
  byId("reading").hidden = mode !== "read";
  byId("writing").hidden = mode !== "write";
  byId("feedback").hidden = true;
  byId("next").hidden = true;

  if (mode === "choice") {
    const distractors = theme.entries.filter(other => other !== entry && !overlaps(other.reading, [kana(clueFor(entry))]));
    const set = new Set(session.questions.map(question => question.kanji));
    const near = shuffle(distractors.filter(other => set.has(other.kanji)));
    const rest = shuffle(distractors.filter(other => !set.has(other.kanji)));
    const options = shuffle([entry, ...[...near, ...rest].slice(0, 3)]);
    byId("options").replaceChildren(...options.map(option => {
      const el = button(option.kanji, () => grade(option === entry, option.kanji), "glyph " + glyphClass);
      el.dataset.kanji = option.kanji;
      return el;
    }));
  }
  if (mode === "read") {
    const input = byId("readingInput");
    input.value = "";
    input.readOnly = false;
    input.setCustomValidity("");
    byId("reading").querySelectorAll("button").forEach(el => el.disabled = false);
  }
  if (mode === "write") resetCanvas();
  prompt.focus();
}

function grade(correct, submitted = "") {
  if (session.graded) return;
  session.graded = true;
  const entry = entryNow();
  const {theme, mode, position, questions} = session;
  session.attempts.push({entry, correct});
  const due = reviewSet(theme.id, mode);
  if (correct) due.delete(entry.kanji);
  else due.add(entry.kanji);
  data.review[reviewKey(theme.id, mode)] = [...due];
  save();
  if (mode === "choice") {
    byId("options").querySelectorAll("button").forEach(el => {
      el.disabled = true;
      if (el.dataset.kanji === entry.kanji) el.classList.add("correct");
      else if (el.dataset.kanji === submitted) el.classList.add("incorrect");
    });
  }
  if (mode === "read") {
    byId("readingInput").readOnly = true;
    byId("reading").querySelectorAll("button").forEach(el => el.disabled = true);
  }
  byId("markActions").hidden = true;
  byId("markNote").hidden = true;
  const feedback = byId("feedback");
  feedback.className = "feedback " + (correct ? "correct" : "incorrect");
  feedback.hidden = false;
  byId("verdict").textContent = correct ? "○ " + (mode === "write" ? "書けた！" : "正解！") : "もう一度練習しよう";
  const shownGlyph = node("strong", entry.kanji, "glyph " + (theme.glyphClass || ""));
  const name = entry.symbol ? entry.clue + "（" + entry.symbol + "）" : readingsFor(entry).join("・");
  byId("detail").replaceChildren(shownGlyph, document.createTextNode("　" + name +
    (entry.variants?.length ? "　関連する日本語の表記 " + entry.variants.join("・") : "") +
    (entry.hint ? "　" + entry.hint : "")));
  const next = byId("next");
  next.hidden = false;
  next.textContent = position + 1 === questions.length ? "結果を見る" : "次の問題";
  next.focus();
}

function finish() {
  const correct = session.attempts.filter(attempt => attempt.correct).length;
  const missed = session.attempts.filter(attempt => !attempt.correct);
  byId("resultLabel").textContent = session.theme.name + " ／ " + modeNames[session.mode];
  byId("score").textContent = correct + " / " + session.attempts.length;
  byId("misses").replaceChildren(...missed.map(({entry}) => node("li", entry.kanji + "（" + (entry.symbol ? entry.clue : readingsFor(entry).join("・")) + "）", session.theme.glyphClass)));
  byId("retryMisses").hidden = !missed.length;
  openView("results");
  byId("resultHeading").focus();
}

const canvas = byId("canvas");
const context = canvas.getContext("2d");
let strokes = [];
let pointer = null;
let revealed = false;
function resetCanvas() {
  strokes = [];
  pointer = null;
  revealed = false;
  byId("modelColumn").hidden = true;
  byId("markActions").hidden = true;
  byId("markNote").hidden = true;
  byId("writeActions").hidden = false;
  redraw();
}
function redraw() {
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.strokeStyle = "#182e2a";
  context.fillStyle = "#182e2a";
  context.lineJoin = "round";
  context.lineCap = "round";
  context.lineWidth = 8;
  for (const stroke of strokes) {
    context.beginPath();
    if (stroke.length === 1) {
      context.arc(stroke[0][0], stroke[0][1], context.lineWidth / 2, 0, Math.PI * 2);
      context.fill();
    } else {
      context.moveTo(...stroke[0]);
      for (const point of stroke.slice(1)) context.lineTo(...point);
      context.stroke();
    }
  }
  for (const id of ["undo","clear"]) byId(id).disabled = !strokes.length || pointer !== null;
}
function point(event) {
  const rect = canvas.getBoundingClientRect();
  return [(event.clientX - rect.left) * canvas.width / rect.width, (event.clientY - rect.top) * canvas.height / rect.height];
}
canvas.addEventListener("pointerdown", event => {
  if (revealed || pointer !== null || event.button !== 0) return;
  pointer = event.pointerId;
  canvas.setPointerCapture(pointer);
  strokes.push([point(event)]);
  redraw();
});
canvas.addEventListener("pointermove", event => {
  if (event.pointerId !== pointer) return;
  strokes.at(-1).push(point(event));
  redraw();
});
for (const type of ["pointerup","pointercancel","lostpointercapture"]) {
  canvas.addEventListener(type, event => {
    if (event.pointerId !== pointer) return;
    pointer = null;
    redraw();
  });
}
byId("undo").onclick = () => { strokes.pop(); redraw(); };
byId("clear").onclick = () => { strokes = []; redraw(); };
byId("reveal").onclick = () => {
  if (pointer !== null) return;
  revealed = true;
  byId("model").textContent = entryNow().kanji;
  byId("modelColumn").hidden = false;
  byId("writeActions").hidden = true;
  byId("markActions").hidden = false;
  byId("markNote").hidden = false;
  byId("remembered").disabled = !strokes.length;
  byId(strokes.length ? "remembered" : "missed").focus();
};
byId("remembered").onclick = () => grade(true);
byId("missed").onclick = () => grade(false);
byId("readingInput").oninput = event => event.currentTarget.setCustomValidity("");
byId("reading").onsubmit = event => {
  event.preventDefault();
  const input = byId("readingInput");
  const answer = kana(input.value);
  if (!isKana(answer)) {
    input.setCustomValidity("読みをひらがな、またはカタカナで入力してください。");
    input.reportValidity();
    return;
  }
  grade(entryNow().reading.some(reading => kana(reading) === answer));
};
byId("passRead").onclick = () => grade(false);
byId("next").onclick = () => {
  session.position++;
  if (session.position === session.questions.length) finish();
  else drawQuestion();
};
byId("retry").onclick = () => start(session.theme, session.mode, session.questions);
byId("retryMisses").onclick = () => start(session.theme, session.mode, session.attempts.filter(a => !a.correct).map(a => a.entry));
byId("back").onclick = showHome;
function leavePractice(destination) {
  if (currentView === "quiz" && !window.confirm("この練習を終了しますか？ 採点済みの復習記録は残ります。")) return;
  destination();
}
byId("quit").onclick = () => leavePractice(showHome);
byId("homeTab").onclick = () => leavePractice(showHome);
byId("range").onchange = event => { activeRange = event.target.value; updateHome(); };
byId("start").onclick = () => {
  const pool = selectedEntries();
  start(activeTheme(), activeMode, pool, Number(byId("amount").value) || pool.length);
};
byId("review").onclick = () => {
  const due = reviewSet(activeThemeId, activeMode);
  start(activeTheme(), activeMode, selectedEntries().filter(entry => due.has(entry.kanji)));
};
byId("modes").onclick = event => {
  const choice = event.target.closest("[data-mode]");
  if (!choice) return;
  activeMode = choice.dataset.mode;
  updateHome();
};

function showCatalog() {
  byId("catalogTitle").textContent = activeTheme().name + "の一覧";
  byId("catalogSearch").value = "";
  renderCatalog();
  openView("catalog");
  byId("catalogTitle").focus();
}
function renderCatalog() {
  const theme = activeTheme();
  const query = kana(byId("catalogSearch").value).toLowerCase();
  const filtered = selectedEntries().filter(entry =>
    [entry.kanji, ...entry.reading, entry.clue, entry.symbol, entry.atomic, ...(entry.variants || [])]
      .some(value => value !== undefined && kana(String(value)).toLowerCase().includes(query)));
  byId("catalogCount").textContent = filtered.length + "字" + (filtered.length ? "" : "　該当する漢字はありません。");
  byId("catalogEntries").replaceChildren(...filtered.map(entry => {
    const item = node("li");
    const glyph = node("span", entry.kanji, "glyph catalog-glyph " + (theme.glyphClass || ""));
    const title = node("strong", entry.clue || readingsFor(entry)[0]);
    const description = entry.symbol ? `${entry.atomic}番　${entry.symbol}` :
      [entry.kind ? readingLabel(entry) : "", readingsFor(entry).slice(1).join("・")].filter(Boolean).join("　");
    const info = node("div");
    info.append(title, node("p", description, "note"));
    if (entry.source) {
      const link = node("a", "字典", "note");
      link.href = entry.source;
      link.target = "_blank";
      link.rel = "noopener";
      link.setAttribute("aria-label", entry.kanji + "を字典で確認");
      item.append(glyph, info, link);
    } else item.append(glyph, info);
    return item;
  }));
}
byId("catalogButton").onclick = showCatalog;
byId("catalogBack").onclick = () => { showHome(); byId("catalogButton").focus(); };
byId("catalogSearch").oninput = renderCatalog;
showHome();
