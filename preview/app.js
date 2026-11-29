(() => {
  const data = JSON.parse(document.getElementById("demo-data").textContent);

  // Timeline and editable transcript use the timing of the supplied demo.
  function initTimeline(data, isMotionReduced) {
    const $ = (selector) => document.querySelector(selector);
    const review = $("#review-video"),
      inInput = $("#trim-in"),
      outInput = $("#trim-out"),
      wave = $("#waveform");
    let trimIn = Number(inInput.value),
      trimOut = Number(outInput.value);
    const duration = data.duration;
    const track = $(".wave-track");
    const handles = [$(".in-marker"), $(".out-marker")];
    // Illustrative waveform: the site's source file has no audio stream. Not a measured signal.
    for (let i = 0; i < 120; i++) {
      const h = 8 + Math.abs(Math.sin(i * 1.73) * Math.cos(i * 0.37)) * 48;
      const bar = document.createElementNS(
        "http://www.w3.org/2000/svg",
        "rect",
      );
      bar.setAttribute("x", i * 6);
      bar.setAttribute("y", (70 - h) / 2);
      bar.setAttribute("width", "3");
      bar.setAttribute("height", h);
      bar.setAttribute("rx", "1");
      wave.append(bar);
    }
    function trim(origin = document.activeElement) {
      trimIn = Number(inInput.value);
      trimOut = Number(outInput.value);
      if (trimOut - trimIn < 0.5) {
        if (origin === inInput) {
          trimIn = Math.max(0, trimOut - 0.5);
          inInput.value = trimIn;
        } else {
          trimOut = Math.min(12, trimIn + 0.5);
          outInput.value = trimOut;
        }
      }
      $("#in-time").value = "00:" + trimIn.toFixed(1).padStart(4, "0");
      $("#out-time").value = "00:" + trimOut.toFixed(1).padStart(4, "0");
      $(".wave-selection").style.left = (trimIn / duration) * 100 + "%";
      $(".wave-selection").style.width =
        ((trimOut - trimIn) / duration) * 100 + "%";
      handles[0].setAttribute("aria-valuenow", trimIn.toFixed(1));
      handles[0].setAttribute("aria-valuemax", (trimOut - 0.5).toFixed(1));
      handles[1].setAttribute("aria-valuenow", trimOut.toFixed(1));
      handles[1].setAttribute("aria-valuemin", (trimIn + 0.5).toFixed(1));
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
    inInput.addEventListener("input", () => trim(inInput));
    outInput.addEventListener("input", () => trim(outInput));
    function moveBoundary(input, value) {
      const min = input === inInput ? 0 : trimIn + 0.5;
      const max = input === inInput ? trimOut - 0.5 : duration;
      input.value = Math.max(min, Math.min(max, value)).toFixed(1);
      trim(input);
      review.currentTime =
        input === inInput ? trimIn : Math.max(trimIn, trimOut - 0.15);
    }
    handles.forEach((handle, index) => {
      const input = index === 0 ? inInput : outInput;
      function move(event) {
        const bounds = track.getBoundingClientRect();
        moveBoundary(
          input,
          ((event.clientX - bounds.left) / bounds.width) * duration,
        );
      }
      handle.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        handle.focus({ preventScroll: true });
        handle.setPointerCapture(event.pointerId);
      });
      handle.addEventListener("pointermove", (event) => {
        if (handle.hasPointerCapture(event.pointerId)) move(event);
      });
      handle.addEventListener("pointerup", (event) => {
        if (handle.hasPointerCapture(event.pointerId)) {
          move(event);
          handle.releasePointerCapture(event.pointerId);
        }
      });
      handle.addEventListener("keydown", (event) => {
        const steps = {
          ArrowLeft: -0.1,
          ArrowDown: -0.1,
          ArrowRight: 0.1,
          ArrowUp: 0.1,
        };
        if (event.key in steps) {
          event.preventDefault();
          moveBoundary(input, Number(input.value) + steps[event.key]);
        }
      });
    });
    track.addEventListener("click", (event) => {
      if (event.target.closest("button")) return;
      const bounds = track.getBoundingClientRect();
      const time = ((event.clientX - bounds.left) / bounds.width) * duration;
      review.currentTime = Math.max(trimIn, Math.min(trimOut - 0.1, time));
      if (!isMotionReduced()) review.play().catch(() => {});
    });
    trim();
    review.addEventListener("timeupdate", () => {
      if (review.currentTime >= trimOut) review.currentTime = trimIn;
      $("#wave-playhead").style.left =
        (review.currentTime / duration) * 100 + "%";
    });
    const reviewObserver = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting && !isMotionReduced())
          review.play().catch(() => {});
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

  // Keep the original motion timings; only visible Figma blocks are mounted.
  const $ = (selector) => document.querySelector(selector);
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const cropVideo = $("#crop-source");
  const cropCanvases = [...document.querySelectorAll("[data-crop]")];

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

  initTimeline(data, () => reducedMotion);
  drawCropComparison();
  render();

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
  // Only the second section gets this scroll-triggered assembly experiment.
  const selectionScene = document.querySelector(".selection");
  if (selectionScene && !reducedMotion) {
    const parts = [
      ["#selection-title", "0s", "-80vw", "0px", "-3deg"],
      [".split-heading > p", "0.2s", "80vw", "24px", "2deg"],
      [".source", "0.5s", "-80vw", "60px", "-2deg"],
      [".proof-copy", "0.7s", "80vw", "40px", "2deg"],
    ];
    for (const [selector, delay, x, y, rotation] of parts) {
      const part = selectionScene.querySelector(selector);
      part.classList.add("selection-build-part");
      part.style.setProperty("--part-delay", delay);
      part.style.setProperty("--part-entry-x", x);
      part.style.setProperty("--part-entry-y", y);
      part.style.setProperty("--part-entry-rotation", rotation);
    }
    selectionScene.classList.add("selection-scene-ready");
    const assemblyObserver = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        selectionScene.classList.add("selection-scene-building");
        assemblyObserver.disconnect();
      },
      { rootMargin: "0px 0px -12% 0px", threshold: 0 },
    );
    assemblyObserver.observe(selectionScene);
  }

  // Observe each item's resting layout, so tall mobile sections build on screen.
  // Only start the transform after intersection; never move an observer target
  // off screen while it is still waiting to be discovered.
  if (!reducedMotion) {
    const assemblyParts = [
      ...document.querySelectorAll(
        ".examples .split-heading > *, .examples .video-pin, .examples .source-link, " +
          ".technology > h2, .tech-row > div, .gift-section > div, " +
          ".workflow > div, .workflow li, .faq > h2, .faq-list > details, " +
          ".final > h2, .final > p, .final-actions, " +
          ".footer-brand, .seo-links, .footer-bottom, .legal-note",
      ),
    ];
    const assemblyObserver = new IntersectionObserver(
      (entries) => {
        const visibleParts = entries.filter((entry) => entry.isIntersecting);
        visibleParts.forEach(({ target: part }, index) => {
          assemblyObserver.unobserve(part);
          if (part.contains(document.activeElement)) return;
          part.style.setProperty("--part-delay", `${Math.min(index, 2) * 0.2}s`);
          const cursor = document.createElement("span");
          cursor.className = "assembly-cursor";
          cursor.setAttribute("aria-hidden", "true");
          const cursorHost = part.matches("details")
            ? part.querySelector("summary")
            : part;
          cursorHost.append(cursor);
          part.classList.add("assembly-part-building");
          const finish = () => {
            part.classList.remove("assembly-part-building");
            cursor.remove();
            part.removeEventListener("animationend", onAnimationEnd);
            part.removeEventListener("focusin", finish);
          };
          const onAnimationEnd = (event) => {
            if (event.target === part && event.animationName === "selection-part-place")
              finish();
          };
          part.addEventListener("animationend", onAnimationEnd);
          part.addEventListener("focusin", finish);
        });
      },
      { rootMargin: "0px 0px 8% 0px", threshold: 0 },
    );
    assemblyParts.forEach((part, index) => {
      part.classList.add("assembly-part");
      part.style.setProperty("--part-entry-x", index % 2 ? "80vw" : "-80vw");
      part.style.setProperty("--part-entry-y", index % 2 ? "24px" : "40px");
      part.style.setProperty("--part-entry-rotation", index % 2 ? "2deg" : "-2deg");
      assemblyObserver.observe(part);
    });
  }
})();
