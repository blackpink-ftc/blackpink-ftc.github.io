// Connects the game to the page: input, sound, text and the saved result.

// How far to pull, in game units, for the strongest throw.
const FULL_PULL = 150;
const STORAGE_KEY = "biobuzz-shot";

// The part of the world on the screen, in game units: the field keeps its size
// and the screen shows more around it. `unit` is one game unit in pixels.
const view = { left: 0, top: 0, width: VIEW.width, height: VIEW.height, unit: 1 };

const byId = (id) => document.getElementById(id);
const canvas = byId("field");
const ctx = canvas.getContext("2d");

const languages = { kk: "ҚАЗ", ru: "РУС", en: "ENG" };

const settings = {
  best: 0,
  matchBest: 0,
  mode: "endless",
  alliance: "red",
  sound: true,
  language: "kk",
};
try {
  const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
  if (Number.isFinite(stored.best)) settings.best = stored.best;
  if (Number.isFinite(stored.matchBest)) settings.matchBest = stored.matchBest;
  if (stored.mode === "match") settings.mode = "match";
  if (stored.alliance === "blue") settings.alliance = "blue";
  if (stored.sound === false) settings.sound = false;
  if (["ru", "en"].includes(stored.language)) settings.language = stored.language;
} catch {
  // The game works without a saved result.
}

let game = createGame(settings.mode);
// How many frames the trail of the ball lasts, and a burst in seconds.
const TRAIL_LENGTH = 22;
const BURST_TIME = 0.5;
const newScene = () => ({ popups: [], trail: [], bursts: [] });

let scene = newScene();
// One of these is shown after every game.
const facts = [
  "In the real BIOBUZZ, robots built by students do this.",
  "Any student aged 12 to 18 can take part in FTC.",
  "The team builds and programs its FTC robot itself.",
  "Every September FTC comes out with a new game.",
];

let fact = 0;
let started = false;
let record = false;
let audio = null;
let pull = null;

function save(change) {
  Object.assign(settings, change);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // The game works without a saved result.
  }
  render();
}

function text(source) {
  // A browser may pair a page with files of another version for a while, so a
  // missing text must not stop the game.
  const [kk = source, ru = source, en = source] = texts[source] ?? [];
  return { kk, ru, en }[settings.language];
}

for (let i = 0; i < TIPS_AFTER; i++) {
  byId("fill").append(document.createElement("span"));
}

// Each mode keeps its own best result.
function bestKey() {
  return game.mode === "match" ? "matchBest" : "best";
}

// Brings the page in line with the game and the settings.
function render() {
  document.documentElement.lang = settings.language;
  for (const element of document.querySelectorAll("[data-text]")) {
    element.textContent = text(element.dataset.text);
  }
  for (const element of document.querySelectorAll("[data-label]")) {
    element.setAttribute("aria-label", text(element.dataset.label));
  }
  for (const element of document.querySelectorAll(".best")) {
    element.textContent = settings[bestKey()];
  }
  for (const button of document.querySelectorAll("[data-mode]")) {
    button.setAttribute("aria-pressed", String(button.dataset.mode === game.mode));
  }
  byId("language").textContent = languages[settings.language];
  canvas.setAttribute("aria-label", text("Game field"));

  const sound = byId("sound");
  sound.classList.toggle("muted", !settings.sound);
  sound.setAttribute(
    "aria-label",
    text(settings.sound ? "Turn sound off" : "Turn sound on")
  );

  const full = Boolean(document.fullscreenElement);
  byId("fullscreen").classList.toggle("active", full);
  byId("fullscreen").setAttribute(
    "aria-label",
    text(full ? "Leave full screen" : "Full screen")
  );

  // Defined in install.js, which loads after the first render.
  if (typeof renderInstall === "function") renderInstall();

  byId("score").textContent = game.score;
  byId("fill").setAttribute("aria-label", `${game.fill} / ${TIPS_AFTER}`);
  [...byId("fill").children].forEach((cell, i) =>
    cell.classList.toggle("full", i < game.fill)
  );

  const over = game.state === "over";
  const match = game.mode === "match";
  byId("start").hidden = started;
  byId("language").hidden = started;
  byId("about-start").hidden = started;
  const site = { kk: "kz", ru: "ru", en: "en" }[settings.language];
  byId("join").href = `https://ustem.kz/${site}/competitions/first-robotics`;
  byId("fact").textContent = text(facts[fact]);
  byId("team-name").hidden = started;
  byId("restart").hidden = !started || over;
  byId("clock").hidden = !match || over;
  byId("clock").classList.toggle("waiting", !started);
  byId("over").hidden = !over;
  byId("over").classList.toggle("record", record);
  byId("over-title").textContent = text(
    record
      ? "New best score!"
      : match
        ? "The match is over"
        : "The ball fell"
  );
  byId("over-score").textContent = game.score;
  byId("tips").textContent = game.tips;
  byId("result").hidden = !match;
  // The result of a match needs the room.
  byId("over-cat").hidden = match;
  if (over && match) {
    fillList(byId("result"), [
      ["AUTO / TELEOP TIP", `${game.autoTips} / ${game.tips - game.autoTips}`],
      [text("FLOWERS filled"), `${game.flowers} / ${MATCH_NECTAR}`],
      ...RP_TIPS.map((tips, i) => [
        `POLLINATOR ${i + 1} RP`,
        game.tips >= tips ? "+1" : `${game.tips} / ${tips}`,
        game.tips < tips,
      ]),
    ]);
  }
  renderClock();
}

function fillList(list, rows) {
  list.replaceChildren(
    ...rows.map(([label, value, missed = false]) => {
      const row = document.createElement("div");
      const term = document.createElement("dt");
      const data = document.createElement("dd");
      term.textContent = label;
      data.textContent = value;
      row.classList.toggle("missed", missed);
      row.append(term, data);
      return row;
    })
  );
}

// Runs every frame, so it touches the page only when the text changes.
function renderClock() {
  if (game.mode !== "match") return;
  const { name, left } = matchPeriod(game);
  const seconds = Math.ceil(left);
  const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  const final = isFinalMinute(game);
  const label =
    name === "auto"
      ? "AUTO"
      : name === "pause"
        ? `TELEOP: ${text("Get ready")}`
        : final
          ? `TELEOP · FLOWER: ${game.flowers} / ${MATCH_NECTAR}`
          : "TELEOP";
  if (byId("clock-time").textContent !== time) byId("clock-time").textContent = time;
  if (byId("clock-label").textContent !== label) byId("clock-label").textContent = label;
  byId("clock").classList.toggle("urgent", name === "pause" || seconds <= 10);
}

function playTones(tones, length = 0.12) {
  if (!audio || !settings.sound) return;
  tones.forEach((frequency, i) => {
    const start = audio.currentTime + i * 0.08;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = "triangle";
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.12, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + length);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(start + length);
  });
}

function addPopup(x, y, text, big = false) {
  scene.popups.push({ x, y, text, big, age: 0 });
}

// A message in the middle of the view.
function announce(message) {
  addPopup(VIEW.width / 2, game.camera + 330, message, true);
}

function handle(event) {
  if (event.type === "hit") {
    playTones([150], 0.06);
    return;
  }
  if (event.type === "wall") {
    playTones([520], 0.08);
    return;
  }
  if (event.type === "miss") {
    playTones([220, 160], 0.12);
  } else if (event.type === "period") {
    announce(event.name === "pause" ? text("Get ready") : "TELEOP!");
    playTones(event.name === "pause" ? [330, 330] : [392, 523, 659], 0.25);
  } else if (event.type === "final") {
    announce(text("FLOWERS are open!"));
    playTones([659, 784, 659, 784], 0.2);
  } else if (event.type === "launch") {
    started = true;
    playTones([260], 0.1);
  } else if (event.type === "score") {
    const { x, y, points, combo, tip, ricochets } = event;
    if (combo > 0) scene.bursts.push({ x, y, combo, age: 0 });
    if (tip) {
      addPopup(x, y - 34, "HIVE TIP!", true);
      playTones([523, 659, 784, 1047], 0.22);
    } else {
      if (combo > 0) {
        addPopup(x, y - 28, text("Clean!") + (combo > 1 ? ` ×${combo}` : ""));
      }
      playTones([440 + combo * 70, 660 + combo * 70]);
    }
    if (ricochets > 0) {
      const times = ricochets > 1 ? ` ×${ricochets}` : "";
      const above = tip ? 68 : combo > 0 ? 56 : 28;
      addPopup(x, y - above, `${text("Ricochet!")}${times} +${ricochets * RICOCHET}`);
    }
    addPopup(x, y, `+${points}`, tip);
  } else if (event.type === "over") {
    playTones([300, 220, 150], 0.2);
    record = game.score > settings[bestKey()];
    if (record) save({ [bestKey()]: game.score });
  }
  render();
  if (event.type === "over") byId("again").focus({ preventScroll: true });
}

function fitView() {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const unit = Math.min(width / VIEW.width, height / VIEW.height);
  const extra = height / unit - VIEW.height;
  Object.assign(view, {
    unit,
    width: width / unit,
    height: height / unit,
    left: (width / unit - VIEW.width) / 2,
    // On a tall screen most of the room goes above, where the ball flies.
    top: extra - Math.min(extra * 0.3, 30),
  });
  // The lettering on the field follows it.
  const style = byId("game").style;
  style.setProperty("--unit", `${unit}px`);
  style.setProperty("--left", `${view.left * unit}px`);
  style.setProperty("--top", `${view.top * unit}px`);
}

let last = performance.now();
let rest = 0;

function frame(now) {
  requestAnimationFrame(frame);

  // A hidden tab stops the frames; do not catch up on that time.
  const elapsed = Math.max(0, Math.min((now - last) / 1000, 0.05));
  last = now;
  rest += elapsed;
  while (rest >= STEP) {
    rest -= STEP;
    stepGame(game).forEach(handle);
  }
  renderClock();

  if (game.state === "flying") {
    scene.trail.push({ x: game.ball.x, y: game.ball.y });
    if (scene.trail.length > TRAIL_LENGTH) scene.trail.shift();
  } else {
    scene.trail.shift();
  }
  for (const popup of scene.popups) popup.age += elapsed;
  scene.popups = scene.popups.filter((popup) => popup.age < 1.3);

  for (const burst of scene.bursts) burst.age += elapsed;
  scene.bursts = scene.bursts.filter((burst) => burst.age < BURST_TIME);

  const ratio = window.devicePixelRatio || 1;
  const width = Math.round(canvas.clientWidth * ratio);
  const height = Math.round(canvas.clientHeight * ratio);
  if (width === 0 || height === 0) return;
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
    fitView();
  }
  const scale = view.unit * ratio;
  ctx.setTransform(scale, 0, 0, scale, view.left * scale, view.top * scale);
  drawGame(ctx, game, scene, settings.alliance);
}

function throwBall() {
  // Browsers allow sound only after the person has touched the page.
  if (window.AudioContext) audio ??= new AudioContext();
  if (audio?.state !== "running") audio?.resume();
  launch(game).forEach(handle);
}

function aimAt(event) {
  if (pull?.id !== event.pointerId) return;
  const scale = 1 / view.unit;
  const dx = (pull.x - event.clientX) * scale;
  const dy = (pull.y - event.clientY) * scale;
  setAim(game, {
    angle: Math.atan2(dx, -dy),
    power: Math.hypot(dx, dy) / FULL_PULL,
  });
}

canvas.addEventListener("pointerdown", (event) => {
  if (event.button !== 0 || pull) return;
  pull = { id: event.pointerId, x: event.clientX, y: event.clientY };
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener("pointermove", aimAt);
canvas.addEventListener("pointerup", (event) => {
  if (pull?.id !== event.pointerId) return;
  aimAt(event);
  pull = null;
  throwBall();
});
canvas.addEventListener("pointercancel", () => {
  pull = null;
  setAim(game, null);
});

canvas.addEventListener("keydown", (event) => {
  if (!canThrow(game)) return;
  const aim = game.aim ?? { angle: 0, power: 0.6 };
  if (event.key === "ArrowLeft") setAim(game, { ...aim, angle: aim.angle - 0.04 });
  else if (event.key === "ArrowRight") setAim(game, { ...aim, angle: aim.angle + 0.04 });
  else if (event.key === "ArrowUp") setAim(game, { ...aim, power: aim.power + 0.03 });
  else if (event.key === "ArrowDown") {
    setAim(game, { ...aim, power: Math.max(0.15, aim.power - 0.03) });
  } else if (event.key === " ") throwBall();
  else return;
  event.preventDefault();
});

byId("sound").addEventListener("click", () => save({ sound: !settings.sound }));
// An iPhone has no full screen for pages, and an installed game already has it.
byId("fullscreen").hidden =
  !document.fullscreenEnabled ||
  matchMedia("(display-mode: fullscreen), (display-mode: standalone)").matches;
byId("fullscreen").addEventListener("click", () => {
  const change = document.fullscreenElement
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen();
  change.catch(() => {
    // The game goes on in the window.
  });
  // So that Space throws the ball again.
  canvas.focus({ preventScroll: true });
});
document.addEventListener("fullscreenchange", render);
byId("language").addEventListener("click", () => {
  const codes = Object.keys(languages);
  const next = (codes.indexOf(settings.language) + 1) % codes.length;
  save({ language: codes[next] });
});
function restart() {
  // The red and the blue HIVE take turns, one finished game each.
  if (game.state === "over") {
    fact = (fact + 1) % facts.length;
    save({ alliance: settings.alliance === "red" ? "blue" : "red" });
  }
  game = createGame(settings.mode);
  scene = newScene();
  started = false;
  record = false;
  render();
  canvas.focus({ preventScroll: true });
}

byId("again").addEventListener("click", restart);
for (const id of ["about-start", "about-over"]) {
  byId(id).addEventListener("click", () => byId("about").showModal());
}
// A tap beside the window closes it.
byId("about").addEventListener("click", (event) => {
  if (event.target === byId("about")) byId("about").close();
});
byId("restart").addEventListener("click", restart);
for (const button of document.querySelectorAll("[data-mode]")) {
  button.addEventListener("click", () => {
    save({ mode: button.dataset.mode });
    restart();
  });
}

render();
requestAnimationFrame(frame);
