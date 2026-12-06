/* CassavaCheck – offline cassava leaf disease detection (TensorFlow.js) */
"use strict";

const MODEL_URL = "model/model.json";
const INFO_URL = "model/model_info.json";
const SIZE = 224;
const LOW_CONFIDENCE = 0.5;   // below this, the app says it is not sure
const HISTORY_KEY = "cassavacheck-history";

const DISEASES = {
  CBB: {
    title: "Cassava Bacterial Blight (CBB)",
    about: "A bacterial disease. Look for angular, water-soaked spots on leaves, leaf wilting and dieback of shoots, sometimes with gum on stems.",
    tips: [
      "Plant only clean cuttings from healthy fields.",
      "Remove and destroy badly infected plants; do not use them for cuttings.",
      "Avoid working in the field when leaves are wet, and clean tools between fields.",
      "Rotate with other crops and ask about tolerant varieties.",
    ],
  },
  CBSD: {
    title: "Cassava Brown Streak Disease (CBSD)",
    about: "A virus spread by whiteflies and infected cuttings. Leaves show yellow patches along the veins; stems may have brown streaks and roots can rot inside.",
    tips: [
      "Uproot and destroy infected plants early.",
      "Use certified, virus-free planting material.",
      "Reduce whiteflies and keep the field weeded.",
      "Consider earlier harvest to limit root damage, and report suspected cases to an extension officer.",
    ],
  },
  CGM: {
    title: "Cassava Green Mottle (CGM)",
    about: "Leaves look mottled or speckled yellow-green. In the field, this pattern is often caused by the cassava green mite feeding on the leaf undersides.",
    tips: [
      "Check the undersides of young leaves for tiny mites.",
      "Ask about tolerant varieties and natural enemies of the mite (biological control).",
      "Avoid unnecessary pesticide spraying, which kills the mite's natural enemies.",
      "Keep plants healthy; damage is usually worst in the dry season.",
    ],
  },
  CMD: {
    title: "Cassava Mosaic Disease (CMD)",
    about: "A virus spread by whiteflies and infected cuttings. Leaves show a yellow-green mosaic pattern, become twisted or reduced in size, and plants are stunted.",
    tips: [
      "Plant CMD-resistant improved varieties.",
      "Use clean cuttings; never take cuttings from diseased plants.",
      "Remove infected plants early (roguing), especially in young fields.",
      "Control whiteflies and avoid planting next to old infected fields.",
    ],
  },
  Healthy: {
    title: "Healthy leaf",
    about: "No sign of the four diseases the model knows about.",
    tips: [
      "Keep checking regularly, especially young plants.",
      "Continue using clean planting material and good field hygiene.",
    ],
  },
};

const $ = (id) => document.getElementById(id);
let model, info, lastInput = null, deferredInstall = null;

/* ---------- start-up ---------- */
async function init() {
  updateNet(); addEventListener("online", updateNet); addEventListener("offline", updateNet);
  registerServiceWorker();
  try {
    info = await (await fetch(INFO_URL)).json();
  } catch { info = null; }
  try {
    await chooseBackend();
    $("loadingText").textContent = "Loading the AI model…";
    model = await tf.loadGraphModel(MODEL_URL);
    $("loadingText").textContent = "Preparing the model…";
    tf.tidy(() => model.predict(tf.zeros([1, SIZE, SIZE, 3])));   // warm-up
    $("loadingCard").hidden = true;
    $("captureCard").hidden = false;
  } catch (err) {
    console.error(err);
    $("loadingText").textContent = "Could not load the model. Open the app once with internet so it can be saved for offline use, then try again.";
    document.querySelector(".spinner").hidden = true;
  }
  renderAbout(); renderHistory();
}

async function chooseBackend() {
  for (const b of ["webgl", "wasm", "cpu"]) {
    try { if (await tf.setBackend(b)) { await tf.ready(); return; } } catch { /* try next */ }
  }
}

function updateNet() {
  const el = $("netStatus");
  el.textContent = navigator.onLine ? "Online" : "Offline mode";
  el.classList.toggle("offline", !navigator.onLine);
}

/* ---------- image -> prediction ---------- */
function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ img, url });
    img.onerror = reject;
    img.src = url;
  });
}

function toInput(img) {
  // Same preparation as training: whole photo resized (not cropped) to 224 x 224, pixel values 0-255.
  const c = $("work"), ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, SIZE, SIZE);
  return tf.tidy(() => tf.browser.fromPixels(c).toFloat().expandDims(0));
}

async function classify(file) {
  if (!file || !model) return;
  const { img, url } = await loadImage(file);
  if (lastInput) lastInput.dispose();
  lastInput = toInput(img);
  const t0 = performance.now();
  const out = model.predict(lastInput);
  const probs = Array.from(await out.data());
  const ms = performance.now() - t0;
  out.dispose();
  showResult(probs, ms, url, img);
  $("benchBtn").disabled = false;
}

function codes() { return info ? info.classes.map((c) => c.code) : ["CBB", "CBSD", "CGM", "CMD", "Healthy"]; }

function showResult(probs, ms, url, img) {
  const names = codes();
  const order = probs.map((p, i) => [p, i]).sort((a, b) => b[0] - a[0]);
  const [topP, topI] = order[0];
  const code = names[topI];
  const d = DISEASES[code];

  $("preview").src = url;
  const h = $("verdictName");
  h.textContent = d.title;
  h.className = code === "Healthy" ? "healthy" : "disease";
  $("verdictConf").textContent = `${Math.round(topP * 100)}% confidence`;
  $("verdictTime").textContent = `Analysed on this phone in ${Math.round(ms)} ms (${tf.getBackend()})`;
  $("lowConf").hidden = topP >= LOW_CONFIDENCE;

  $("probList").innerHTML = order.map(([p, i]) => `
    <li class="${i === topI ? "top" : ""}">
      <span>${DISEASES[names[i]].title}</span><span>${(p * 100).toFixed(1)}%</span>
      <div class="bar"><span style="width:${(p * 100).toFixed(1)}%"></span></div>
    </li>`).join("");

  $("advice").innerHTML = `<h4>${code === "Healthy" ? "Looks healthy" : "What to do"}</h4>
    <p>${d.about}</p><ul>${d.tips.map((t) => `<li>${t}</li>`).join("")}</ul>`;

  $("captureCard").hidden = true;
  $("resultCard").hidden = false;
  $("resultCard").scrollIntoView({ behavior: "smooth", block: "start" });
  saveHistory(img, code, topP);
}

/* ---------- history (stored only on this phone) ---------- */
function thumb(img) {
  const c = document.createElement("canvas"); c.width = c.height = 88;
  const s = Math.min(img.naturalWidth, img.naturalHeight);
  c.getContext("2d").drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, 88, 88);
  return c.toDataURL("image/jpeg", 0.7);
}
function readHistory() { try { return JSON.parse(localStorage.getItem(HISTORY_KEY)) || []; } catch { return []; } }
function saveHistory(img, code, p) {
  try {
    const h = [{ t: Date.now(), code, p, img: thumb(img) }, ...readHistory()].slice(0, 10);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(h));
  } catch { /* storage unavailable: ignore */ }
  renderHistory();
}
function renderHistory() {
  const h = readHistory();
  $("historyCard").hidden = h.length === 0;
  $("historyList").innerHTML = h.map((r) => `
    <li><img src="${r.img}" alt="">
      <div><strong>${DISEASES[r.code].title}</strong><div class="when">${new Date(r.t).toLocaleString()}</div></div>
      <span>${Math.round(r.p * 100)}%</span></li>`).join("");
}

/* ---------- about + speed test ---------- */
function renderAbout() {
  const rows = info ? [
    ["Model", "MobileNetV3-Large (float16)"],
    ["Test accuracy", `${(info.test_accuracy * 100).toFixed(1)}%`],
    ["Test macro-F1", info.test_macro_f1.toFixed(3)],
    ["Input", `${info.input_size} × ${info.input_size} photo`],
    ["Model created", info.created],
  ] : [];
  $("aboutBody").innerHTML = `
    <p>CassavaCheck recognises four cassava leaf diseases and healthy leaves. All analysis happens on this phone: photos are never uploaded, and the app works without internet after the first visit.</p>
    <table>${rows.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join("")}</table>
    <p><strong>Limitations:</strong> the model was trained on photos from Uganda (Kaggle Cassava Leaf Disease Classification, Makerere AI Lab and NaCRRI). Its accuracy on Nigerian farms has not yet been measured. It only knows these five classes, so other problems (nutrient deficiency, other pests) may be labelled wrongly.</p>`;
}

async function speedTest() {
  if (!lastInput) return;
  const btn = $("benchBtn"); btn.disabled = true; btn.textContent = "Running…";
  await new Promise((r) => setTimeout(r, 50));
  for (let i = 0; i < 3; i++) { const o = model.predict(lastInput); await o.data(); o.dispose(); }  // warm-up
  const times = [];
  for (let i = 0; i < 30; i++) {
    const t0 = performance.now(); const o = model.predict(lastInput); await o.data(); times.push(performance.now() - t0); o.dispose();
  }
  times.sort((a, b) => a - b);
  const med = times[15], mean = times.reduce((a, b) => a + b, 0) / times.length;
  $("benchOut").textContent =
`Device:   ${navigator.userAgent}
Backend:  ${tf.getBackend()}   CPU cores: ${navigator.hardwareConcurrency || "?"}   RAM: ${navigator.deviceMemory ? navigator.deviceMemory + " GB" : "?"}
Runs:     30 (after 3 warm-up runs)
Median:   ${med.toFixed(1)} ms per image
Mean:     ${mean.toFixed(1)} ms   Fastest: ${times[0].toFixed(1)} ms   Slowest: ${times[29].toFixed(1)} ms`;
  btn.disabled = false; btn.textContent = "Run speed test again";
}

/* ---------- offline + install ---------- */
function registerServiceWorker() {
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    navigator.serviceWorker.register("sw.js").catch((e) => console.warn("Service worker not registered", e));
  }
}
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferredInstall = e; $("installBtn").hidden = false; });
addEventListener("appinstalled", () => { $("installBtn").hidden = true; });

/* ---------- events ---------- */
$("cameraInput").addEventListener("change", (e) => { classify(e.target.files[0]); e.target.value = ""; });
$("galleryInput").addEventListener("change", (e) => { classify(e.target.files[0]); e.target.value = ""; });
$("againBtn").addEventListener("click", () => { $("resultCard").hidden = true; $("captureCard").hidden = false; scrollTo({ top: 0, behavior: "smooth" }); });
$("clearHistory").addEventListener("click", () => { try { localStorage.removeItem(HISTORY_KEY); } catch {} renderHistory(); });
$("benchBtn").addEventListener("click", speedTest);
$("installBtn").addEventListener("click", async () => {
  if (!deferredInstall) return;
  deferredInstall.prompt(); await deferredInstall.userChoice; deferredInstall = null; $("installBtn").hidden = true;
});

init();
