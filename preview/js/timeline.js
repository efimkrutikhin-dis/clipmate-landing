// Timeline and editable transcript use the timing of the supplied demo.
export function initTimeline(data, isMotionReduced) {
  const $ = (selector) => document.querySelector(selector);
  const review = $("#review-video"),
    inInput = $("#trim-in"),
    outInput = $("#trim-out"),
    wave = $("#waveform");
  let trimIn = 1.2,
    trimOut = 3.6;
  // Illustrative waveform: the site's source file has no audio stream. Not a measured signal.
  for (let i = 0; i < 120; i++) {
    const h = 8 + Math.abs(Math.sin(i * 1.73) * Math.cos(i * 0.37)) * 48;
    const bar = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    bar.setAttribute("x", i * 6);
    bar.setAttribute("y", (70 - h) / 2);
    bar.setAttribute("width", "3");
    bar.setAttribute("height", h);
    bar.setAttribute("rx", "1");
    wave.append(bar);
  }
  function trim() {
    trimIn = Number(inInput.value);
    trimOut = Number(outInput.value);
    if (trimOut - trimIn < 0.5) {
      if (document.activeElement === inInput) {
        trimIn = Math.max(0, trimOut - 0.5);
        inInput.value = trimIn;
      } else {
        trimOut = Math.min(12, trimIn + 0.5);
        outInput.value = trimOut;
      }
    }
    $("#in-time").value = "00:" + trimIn.toFixed(1).padStart(4, "0");
    $("#out-time").value = "00:" + trimOut.toFixed(1).padStart(4, "0");
    $(".wave-selection").style.left = (trimIn / 12) * 100 + "%";
    $(".wave-selection").style.width = ((trimOut - trimIn) / 12) * 100 + "%";
    [...wave.children].forEach((r, i) =>
      r.setAttribute(
        "fill",
        (i / 120) * 12 >= trimIn && (i / 120) * 12 <= trimOut
          ? "#00e88f"
          : "#52685b",
      ),
    );
    if (review.currentTime < trimIn || review.currentTime > trimOut)
      review.currentTime = trimIn;
  }
  inInput.addEventListener("input", trim);
  outInput.addEventListener("input", trim);
  trim();
  review.addEventListener("timeupdate", () => {
    if (review.currentTime >= trimOut) review.currentTime = trimIn;
    $("#wave-playhead").style.left = (review.currentTime / 12) * 100 + "%";
  });
  const reviewObserver = new IntersectionObserver(
    ([e]) => {
      if (e.isIntersecting && !isMotionReduced()) review.play().catch(() => {});
      else review.pause();
    },
    { threshold: 0.1 },
  );
  reviewObserver.observe($(".source"));
  // Transcript stays attached to the real source timing and can be edited locally.
  const transcriptGroups = [];
  for (let i = 0; i < data.words.length; i += 6) {
    const words = data.words.slice(i, i + 6);
    transcriptGroups.push({
      start: words[0].start,
      end: words.at(-1).end,
      words,
    });
  }
  for (const group of transcriptGroups) {
    const row = document.createElement("div");
    row.className = "transcript-line";
    const seek = document.createElement("button");
    seek.type = "button";
    seek.textContent = group.start.toFixed(1) + " c";
    seek.setAttribute(
      "aria-label",
      "Перейти к " + group.start.toFixed(1) + " секунде",
    );
    seek.onclick = () => {
      review.currentTime = group.start;
      review.play().catch(() => {});
    };
    const text = document.createElement("span");
    text.contentEditable = "true";
    text.setAttribute("role", "textbox");
    text.setAttribute(
      "aria-label",
      "Текст субтитров с " + group.start.toFixed(1) + " секунды",
    );
    text.textContent = group.words.map((w) => w.text).join(" ");
    row.append(seek, text);
    $("#transcript-lines").append(row);
    group.row = row;
  }
  review.addEventListener("timeupdate", () =>
    transcriptGroups.forEach((g) =>
      g.row.classList.toggle(
        "active",
        review.currentTime >= g.start && review.currentTime < g.end,
      ),
    ),
  );
}
