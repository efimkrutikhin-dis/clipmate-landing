import { initTimeline } from "./js/timeline.js";

// Keep the original motion timings; only visible Figma blocks are mounted.
const $ = (selector) => document.querySelector(selector);
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const cropVideo = $("#crop-source");
const cropCanvases = [...document.querySelectorAll("[data-crop]")];
let data;

function trackAt(time) {
  const index = data.track.findIndex((point) => point.t > time);
  if (index < 0) return data.track.at(-1);
  if (index === 0) return data.track[0];
  const previous = data.track[index - 1];
  const next = data.track[index];
  if (next.cut) return previous;
  const progress = (time - previous.t) / (next.t - previous.t);
  return {
    x: previous.x + (next.x - previous.x) * progress,
    y: previous.y + (next.y - previous.y) * progress,
  };
}

function drawCropComparison() {
  if (!data || cropVideo.readyState < 2) return;
  const sourceWidth = cropVideo.videoWidth;
  const sourceHeight = cropVideo.videoHeight;
  for (const canvas of cropCanvases) {
    const context = canvas.getContext("2d");
    const { width, height } = canvas;
    context.fillStyle = "#000";
    context.fillRect(0, 0, width, height);
    if (canvas.dataset.crop === "track") {
      const point = trackAt(cropVideo.currentTime);
      const cropWidth = (sourceHeight * width) / height;
      const left = Math.max(
        0,
        Math.min(
          sourceWidth - cropWidth,
          point.x * sourceWidth - cropWidth / 2,
        ),
      );
      context.drawImage(
        cropVideo,
        left,
        0,
        cropWidth,
        sourceHeight,
        0,
        0,
        width,
        height,
      );
    } else {
      if (canvas.dataset.crop === "blur") {
        const scale = height / sourceHeight;
        context.filter = "blur(14px)";
        context.drawImage(
          cropVideo,
          (width - sourceWidth * scale) / 2,
          0,
          sourceWidth * scale,
          height,
        );
        context.filter = "none";
      }
      const scaledHeight = (width * sourceHeight) / sourceWidth;
      context.drawImage(
        cropVideo,
        0,
        (height - scaledHeight) / 2,
        width,
        scaledHeight,
      );
    }
  }
}

function render() {
  if (!cropVideo.paused) drawCropComparison();
  requestAnimationFrame(render);
}

// Autoplay clips only while they are visible; keep player controls hidden.
const loopObserver = new IntersectionObserver(
  (entries) => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting && !reducedMotion && !document.hidden)
        target.play().catch(() => {});
      else target.pause();
    }
  },
  { threshold: 0.2 },
);
document
  .querySelectorAll("video.loop")
  .forEach((video) => loopObserver.observe(video));
document.querySelectorAll("video").forEach((video) => {
  video.controls = false;
  video.addEventListener("contextmenu", (event) => event.preventDefault());
});
document.body.classList.toggle("motion-paused", reducedMotion);

const cropObserver = new IntersectionObserver(
  ([entry]) => {
    if (entry.isIntersecting && !reducedMotion && !document.hidden)
      cropVideo.play().catch(() => {});
    else cropVideo.pause();
  },
  { threshold: 0.1 },
);
cropObserver.observe($(".crop-comparison"));
cropVideo.addEventListener("loadeddata", () => {
  cropVideo.currentTime = 3.8;
  drawCropComparison();
});
cropVideo.addEventListener("seeked", drawCropComparison);
document.addEventListener("visibilitychange", () => {
  for (const video of document.querySelectorAll("video")) {
    if (document.hidden || reducedMotion) video.pause();
    else {
      const surface = video === cropVideo ? $(".crop-comparison") : video;
      const bounds = surface.getBoundingClientRect();
      if (bounds.bottom > 0 && bounds.top < innerHeight)
        video.play().catch(() => {});
    }
  }
});

// The same audience speed and subtitle accent cadence as the original site.
const marquee = $(".audiences > div");
function marqueeSpeed() {
  const speed = 1.5;
  marquee.style.animationDuration =
    marquee.scrollWidth / 2 / (speed * 16) + "s";
}
document.fonts.ready.then(marqueeSpeed);
new ResizeObserver(marqueeSpeed).observe(marquee);
let demoWord = 0;
setInterval(() => {
  const words = [...document.querySelectorAll(".type-demo-text > span")];
  words.forEach((word, index) =>
    word.classList.toggle("active", index === demoWord % words.length),
  );
  demoWord++;
}, 650);

try {
  const response = await fetch("assets/data.json");
  if (!response.ok) throw Error("Demo timing unavailable");
  data = await response.json();
  initTimeline(data, () => reducedMotion);
  drawCropComparison();
  render();
} catch (error) {
  console.warn("Не удалось загрузить таймкоды демонстрации.", error);
}

// This is the small save demonstration shown in the technology card, not an editor.
$("#save-template").addEventListener("click", () => {
  try {
    localStorage.setItem(
      "clipmate-demo-template",
      JSON.stringify({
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
      }),
    );
    $("#save-template-status").textContent =
      "Шаблон примера сохранён в этом браузере.";
    $("#save-template").textContent = "Шаблон сохранён";
  } catch {
    $("#save-template-status").textContent =
      "Не удалось сохранить в браузере. Проверьте настройки хранения данных.";
  }
});
