import { initTimeline } from "./js/timeline.js";
import { catalogTemplates } from "./js/templates.js";

// Demo state and preview. All assets use relative URLs for self-hosting.
const $ = (s) => document.querySelector(s);
const video = $("#source"),
  canvas = $("#canvas"),
  ctx = canvas.getContext("2d"),
  caption = $("#caption");
const state = {
  frame: "track",
  words: 2,
  animation: "karaoke",
  color: "none",
  intensity: 100,
  size: 30,
  font: "SF",
  position: "bottom",
  accent: "#00e88f",
  subtitles: true,
  caps: true,
  backdrop: false,
  dynamics: false,
  transition: "none",
};
const defaults = { ...state };
let data,
  groupKey = "",
  globalPaused = matchMedia("(prefers-reduced-motion: reduce)").matches;
async function play() {
  try {
    await video.play();
  } catch {
    $("#media-error").hidden = false;
  }
}
video.addEventListener("error", () => {
  $("#media-error").hidden = false;
});

// Settings navigation
function activateTab(name, focus = false) {
  document.querySelectorAll("[role=tab]").forEach((tab) => {
    const active = tab.id === `tab-${name}`;
    tab.setAttribute("aria-selected", String(active));
    tab.tabIndex = active ? 0 : -1;
    document.getElementById(tab.getAttribute("aria-controls")).hidden = !active;
    if (active && focus) tab.focus();
  });
}
document.querySelectorAll("[role=tab]").forEach((tab, i, all) => {
  tab.onclick = () => activateTab(tab.id.slice(4));
  tab.onkeydown = (e) => {
    let next = i;
    if (e.key === "ArrowRight") next = (i + 1) % all.length;
    else if (e.key === "ArrowLeft") next = (i + all.length - 1) % all.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = all.length - 1;
    else return;
    e.preventDefault();
    activateTab(all[next].id.slice(4), true);
  };
});
document
  .querySelectorAll("[data-open-tab]")
  .forEach((a) =>
    a.addEventListener("click", () => activateTab(a.dataset.openTab)),
  );
function sync() {
  document
    .querySelectorAll("[data-setting]")
    .forEach((group) =>
      group
        .querySelectorAll("button")
        .forEach((b) =>
          b.setAttribute(
            "aria-pressed",
            String(String(state[group.dataset.setting]) === b.dataset.value),
          ),
        ),
    );
  for (const key of [
    "intensity",
    "size",
    "font",
    "position",
    "accent",
    "transition",
  ])
    $("#" + key).value = state[key];
  for (const key of ["subtitles", "caps", "backdrop", "dynamics"])
    $("#" + key).checked = state[key];
  $("#size-value").value = state.size;
  $("#intensity-value").value = state.intensity + "%";
  caption.style.fontFamily = state.font;
  caption.style.fontSize = `${(state.size * $(".preview").clientWidth) / 360}px`;
  caption.style.setProperty("--caption-accent", state.accent);
  caption.classList.toggle("caps", state.caps);
  caption.classList.toggle("backdrop", state.backdrop);
  caption.dataset.animation = state.animation;
  caption.style.bottom =
    state.position === "top"
      ? "76%"
      : state.position === "middle"
        ? "46%"
        : "16%";
  caption.hidden = !state.subtitles;
  $("#frame-description").textContent = {
    track: "Кадр следует за положением говорящего в исходной записи.",
    blur: "Весь исходный кадр виден на размытом фоне.",
    black: "Весь исходный кадр виден на чёрном фоне.",
  }[state.frame];
  groupKey = "";
  draw();
}
document.querySelectorAll("[data-setting]").forEach((group) =>
  group.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    state[group.dataset.setting] =
      group.dataset.setting === "words"
        ? Number(b.dataset.value)
        : b.dataset.value;
    sync();
  }),
);
for (const key of [
  "intensity",
  "size",
  "font",
  "position",
  "accent",
  "transition",
  "subtitles",
  "caps",
  "backdrop",
  "dynamics",
])
  $("#" + key).addEventListener("input", (e) => {
    state[key] =
      e.target.type === "checkbox"
        ? e.target.checked
        : e.target.type === "range"
          ? Number(e.target.value)
          : e.target.value;
    sync();
  });
$("#reset").onclick = () => {
  Object.assign(state, defaults);
  sync();
};
// Face tracking and canvas rendering
function trackAt(t) {
  const a = data.track;
  let i = a.findIndex((p) => p.t > t);
  if (i < 0) return a.at(-1);
  if (i === 0) return a[0];
  const prev = a[i - 1],
    next = a[i];
  if (next.cut) return prev;
  const k = (t - prev.t) / (next.t - prev.t);
  return {
    x: prev.x + (next.x - prev.x) * k,
    y: prev.y + (next.y - prev.y) * k,
  };
}
function filter() {
  const i = state.intensity / 100;
  return {
    none: "none",
    bw: `grayscale(${i})`,
    gold: `sepia(${i * 0.5}) saturate(${1 + i * 0.25})`,
    green: `sepia(${i * 0.25}) hue-rotate(${i * 35}deg) saturate(${1 - i * 0.1})`,
  }[state.color];
}
function draw() {
  if (!data || video.readyState < 2) return;
  const t = video.currentTime,
    w = canvas.width,
    h = canvas.height,
    vw = video.videoWidth,
    vh = video.videoHeight;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, w, h);
  ctx.filter = filter();
  if (state.frame === "track") {
    const p = trackAt(t);
    let zoom =
      state.dynamics && data.cuts.filter((c) => c < t).length % 2 ? 1.15 : 1;
    const sh = vh / zoom,
      sw = (sh * w) / h,
      sx = Math.max(0, Math.min(vw - sw, p.x * vw - sw / 2)),
      sy = Math.max(0, Math.min(vh - sh, p.y * vh - sh * 0.38));
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, w, h);
  } else {
    if (state.frame === "blur") {
      const scale = h / vh;
      ctx.save();
      ctx.filter =
        filter() === "none" ? "blur(25px)" : filter() + " blur(25px)";
      ctx.drawImage(video, (w - vw * scale) / 2, 0, vw * scale, h);
      ctx.restore();
      ctx.fillStyle = "#0004";
      ctx.fillRect(0, 0, w, h);
    }
    const dh = (w * vh) / vw;
    ctx.drawImage(video, 0, (h - dh) / 2, w, dh);
  }
  ctx.filter = "none";
  drawEffect(t);
  renderCaption(t);
  $("#time").textContent =
    `00:${String(Math.floor(t)).padStart(2, "0")} / 00:12`;
}
function renderCaption(t) {
  const idx = data.words.findIndex((w) => t >= w.start && t < w.end);
  if (idx < 0) {
    caption.replaceChildren();
    groupKey = "";
    return;
  }
  const start = Math.floor(idx / state.words) * state.words,
    words = data.words.slice(start, start + state.words);
  const key = `${start}-${state.words}-${state.animation}`;
  if (groupKey !== key) {
    caption.replaceChildren(
      ...words.map((w) => {
        const span = document.createElement("span");
        span.textContent = w.text;
        return span;
      }),
    );
    groupKey = key;
  }
  [...caption.children].forEach((span, i) => {
    span.classList.toggle(
      "active",
      state.animation === "karaoke" && start + i === idx,
    );
    if (state.animation === "type")
      span.style.visibility = start + i > idx ? "hidden" : "";
    else span.style.visibility = "";
  });
}
const cropVideo = $("#crop-source"),
  cropCanvases = [...document.querySelectorAll("[data-crop]")];
function loop() {
  if (!video.paused) draw();
  if (data && cropVideo.readyState >= 2 && !cropVideo.paused)
    drawCropComparison();
  requestAnimationFrame(loop);
}
video.addEventListener("loadeddata", draw);
video.addEventListener("seeked", draw);
window.addEventListener("resize", sync);
const observer = new IntersectionObserver(
  (entries) => {
    for (const entry of entries) {
      const v = entry.target;
      if (entry.isIntersecting && !globalPaused) v.play().catch(() => {});
      else v.pause();
    }
  },
  { threshold: 0.2 },
);
document.querySelectorAll("video.loop").forEach((v) => observer.observe(v));
function motion() {
  document.body.classList.toggle("motion-paused", globalPaused);
  document.querySelectorAll("video.loop").forEach((v) => {
    const r = v.getBoundingClientRect();
    if (!globalPaused && r.bottom > 0 && r.top < innerHeight)
      v.play().catch(() => {});
    else v.pause();
  });
}
motion();
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    video.pause();
    document.querySelectorAll("video.loop").forEach((v) => v.pause());
  } else motion();
});
const previewObserver = new IntersectionObserver(
  ([entry]) => {
    if (entry.isIntersecting && !globalPaused && data) play();
    else video.pause();
  },
  { threshold: 0.1 },
);
previewObserver.observe(video.parentElement);

// The published demo ships real transition textures with an alpha mask in the right half.
// Transition textures and their alpha masks
const effectVideo = document.createElement("video");
effectVideo.muted = true;
effectVideo.playsInline = true;
effectVideo.preload = "auto";
const effectCanvas = document.createElement("canvas"),
  effectCtx = effectCanvas.getContext("2d", { willReadFrequently: true });
let effectKey = "",
  effectCut = -1;
function drawEffect(t) {
  const key = state.transition,
    meta = data.effects[key];
  if (!meta) {
    effectVideo.pause();
    return;
  }
  if (effectKey !== key) {
    effectKey = key;
    effectCut = -1;
    effectVideo.src = "assets/" + meta.file;
    effectVideo.load();
    return;
  }
  const cut = data.cuts.find(
    (c) => t >= c - meta.impact && t < c - meta.impact + meta.duration,
  );
  if (cut === undefined) {
    effectVideo.pause();
    effectCut = -1;
    return;
  }
  const local = t - cut + meta.impact;
  if (
    effectVideo.readyState >= 1 &&
    !effectVideo.seeking &&
    (effectCut !== cut || Math.abs(effectVideo.currentTime - local) > 0.12)
  ) {
    effectVideo.currentTime = Math.max(0, local);
    effectCut = cut;
  }
  if (!video.paused && effectVideo.paused) effectVideo.play().catch(() => {});
  if (video.paused) effectVideo.pause();
  if (effectVideo.readyState < 2 || effectVideo.seeking) return;
  const ew = effectVideo.videoWidth,
    eh = effectVideo.videoHeight,
    half = ew >> 1;
  if (effectCanvas.width !== ew) {
    effectCanvas.width = ew;
    effectCanvas.height = eh;
  }
  effectCtx.drawImage(effectVideo, 0, 0);
  const rgb = effectCtx.getImageData(0, 0, half, eh),
    mask = effectCtx.getImageData(half, 0, half, eh);
  for (let i = 3; i < rgb.data.length; i += 4) rgb.data[i] = mask.data[i - 3];
  effectCtx.putImageData(rgb, 0, 0);
  ctx.drawImage(
    effectCanvas,
    0,
    0,
    half,
    eh,
    0,
    0,
    canvas.width,
    canvas.height,
  );
}
effectVideo.addEventListener("seeked", () => {
  if (video.paused) draw();
});
effectVideo.addEventListener("loadeddata", () => draw());
// Quick presets
const presets = {
  clean: {
    ...defaults,
    animation: "none",
    font: "SF",
    words: 4,
    size: 25,
    caps: false,
  },
  karaoke: { ...defaults },
  bold: {
    ...defaults,
    font: "SF",
    words: 2,
    size: 38,
    animation: "pop",
    backdrop: true,
  },
  cinema: {
    ...defaults,
    font: "SF",
    words: 4,
    size: 23,
    caps: false,
    color: "gold",
    intensity: 45,
    animation: "none",
  },
};
document.querySelectorAll("[data-preset]").forEach(
  (b) =>
    (b.onclick = () => {
      Object.assign(state, presets[b.dataset.preset]);
      document
        .querySelectorAll("[data-preset]")
        .forEach((p) => p.setAttribute("aria-pressed", String(p === b)));
      sync();
      if (video.paused) play();
    }),
);
$("#reset-settings").onclick = () => $("#reset").click();
function drawCropComparison() {
  const t = cropVideo.currentTime,
    vw = cropVideo.videoWidth,
    vh = cropVideo.videoHeight;
  if (!vw || !data) return;
  for (const target of cropCanvases) {
    const c = target.getContext("2d"),
      w = target.width,
      h = target.height;
    c.fillStyle = "#000";
    c.fillRect(0, 0, w, h);
    if (target.dataset.crop === "track") {
      const p = trackAt(t),
        sw = (vh * w) / h,
        sx = Math.max(0, Math.min(vw - sw, p.x * vw - sw / 2));
      c.drawImage(cropVideo, sx, 0, sw, vh, 0, 0, w, h);
    } else {
      if (target.dataset.crop === "blur") {
        const scale = h / vh;
        c.filter = "blur(14px)";
        c.drawImage(cropVideo, (w - vw * scale) / 2, 0, vw * scale, h);
        c.filter = "none";
      }
      const dh = (w * vh) / vw;
      c.drawImage(cropVideo, 0, (h - dh) / 2, w, dh);
    }
  }
}
cropVideo.addEventListener("loadeddata", () => {
  cropVideo.currentTime = 3.8;
  drawCropComparison();
});
cropVideo.addEventListener("seeked", drawCropComparison);
const cropObserver = new IntersectionObserver(
  ([e]) => {
    if (e.isIntersecting && !globalPaused) cropVideo.play().catch(() => {});
    else cropVideo.pause();
  },
  { threshold: 0.1 },
);
cropObserver.observe($(".crop-comparison"));
document.querySelectorAll("video").forEach((v) => {
  v.controls = false;
  v.addEventListener("contextmenu", (e) => e.preventDefault());
});
// Ambient motion and audience marquee
const marquee = $(".audiences>div");
function marqueeSpeed() {
  const speed = 1.5;
  marquee.style.animationDuration =
    marquee.scrollWidth / 2 / (speed * 16) + "s";
}
document.fonts.ready.then(marqueeSpeed);
new ResizeObserver(marqueeSpeed).observe(marquee);

// Load the real demo timing; leave the page usable if it fails.
try {
  const response = await fetch("assets/data.json");
  if (!response.ok) throw Error("data");
  data = await response.json();
  initTimeline(data, () => globalPaused);
  sync();
  loop();
  if (!globalPaused) play();
} catch {
  $("#media-error").hidden = false;
}

let demoWord = 0;
setInterval(() => {
  const words = [...document.querySelectorAll(".type-demo-text>span")];
  words.forEach((w, i) =>
    w.classList.toggle("active", i === demoWord % words.length),
  );
  demoWord++;
}, 650);
$("#save-template").onclick = () => {
  try {
    localStorage.setItem("clipmate-demo-template", JSON.stringify(state));
    $("#save-template-status").textContent =
      "Шаблон примера сохранён в этом браузере.";
    $("#save-template").textContent = "Шаблон сохранён";
  } catch {
    $("#save-template-status").textContent =
      "Не удалось сохранить в браузере. Проверьте настройки хранения данных.";
  }
};

catalogTemplates.forEach(([name], i) =>
  $("#catalog-template").add(new Option(name, i)),
);
$("#catalog-template").onchange = (e) => {
  if (e.target.value === "") return;
  const [name, frame, font] = catalogTemplates[Number(e.target.value)];
  Object.assign(state, defaults, { frame, font, caps: name.includes("Капс") });
  caption.style.webkitTextStroke = name.includes("Обводка") ? "1px #000" : "0";
  sync();
};
