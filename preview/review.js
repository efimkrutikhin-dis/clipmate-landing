// Lightweight review tools for this static preview. Comments stay in this
// browser until the reviewer copies them into the conversation.
const reviewVersion = "2026-11-28-r1";
const storageKey = `clipmate-review:${location.pathname}`;
const reviewRoot = document.createElement("div");
reviewRoot.dataset.reviewUi = "true";
reviewRoot.className = "review-root";
reviewRoot.innerHTML = `
  <button class="review-launcher" type="button" aria-label="Открыть режим правок">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-9l-6 4v-4H3a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z"/></svg>
    Правки к макету
  </button>
  <div class="review-toolbar" role="region" aria-label="Обсуждение макета" hidden>
    <button class="review-pick" type="button" aria-pressed="false">Отметить место</button>
    <button class="review-comments" type="button" aria-expanded="false" aria-controls="review-panel">Правки (0)</button>
    <button class="review-share" type="button">Поделиться</button>
    <button class="review-close" type="button" aria-label="Закрыть режим правок"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button>
  </div>
  <aside class="review-panel" id="review-panel" aria-label="Правки к макету" hidden>
    <div class="review-panel-heading"><h2>Правки к макету</h2><button class="review-panel-close" type="button" aria-label="Скрыть список правок"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div>
    <p class="review-help">Отметьте место и напишите, что изменить. Затем скопируйте правки и отправьте в чат.</p>
    <form class="review-form" hidden>
      <p class="review-target"></p>
      <label for="review-comment">Что изменить?</label>
      <textarea id="review-comment" rows="4" maxlength="2000" required placeholder="Например: увеличить заголовок или заменить этот текст…"></textarea>
      <div class="review-form-actions"><button class="review-save" type="submit">Сохранить правку</button><button class="review-cancel" type="button">Отмена</button></div>
    </form>
    <div class="review-list"></div>
    <button class="review-copy" type="button" disabled>Скопировать правки в чат</button>
    <p class="review-local-note">Правки хранятся в этом браузере. Отправка в чат выполняется после копирования.</p>
  </aside>
  <div class="review-pins"></div>
  <div class="review-highlight" hidden></div>
  <p class="review-status" role="status" aria-live="polite" hidden></p>
  <div class="review-copy-fallback" hidden><label for="review-copy-text">Скопируйте текст вручную</label><textarea id="review-copy-text" readonly rows="6"></textarea><button type="button">Закрыть</button></div>
`;
document.body.append(reviewRoot);
const ui = (selector) => reviewRoot.querySelector(selector);
let comments = readComments();
let enabled = new URL(location.href).searchParams.get("review") === "1";
let picking = false;
let draft = null;

let statusTimer;
let framePending = false;

function readComments() {
  try {
    const items = JSON.parse(localStorage.getItem(storageKey) || "[]");
    return Array.isArray(items)
      ? items
          .filter(
            (item) =>
              item &&
              typeof item.id === "string" &&
              typeof item.selector === "string" &&
              typeof item.text === "string",
          )
          .slice(0, 100)
      : [];
  } catch {
    return [];
  }
}

function announce(message, duration = 4500) {
  clearTimeout(statusTimer);
  ui(".review-status").textContent = message;
  ui(".review-status").hidden = false;
  statusTimer = setTimeout(() => {
    ui(".review-status").hidden = true;
  }, duration);
}

function persist() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(comments));
  } catch {
    announce(
      "Не удалось сохранить в браузере. Скопируйте правки, чтобы не потерять их.",
    );
  }
  render();
}

function setPanel(open) {
  ui(".review-panel").hidden = !open;
  ui(".review-comments").setAttribute("aria-expanded", String(open));
}

function setEnabled(next) {
  enabled = next;
  ui(".review-launcher").hidden = next;
  ui(".review-toolbar").hidden = !next;
  const url = new URL(location.href);
  if (next) url.searchParams.set("review", "1");
  else url.searchParams.delete("review");
  history.replaceState(null, "", url);
  if (!next) {
    setPicking(false);
    setPanel(false);
  }
  render();
}

function setPicking(next) {
  picking = next;
  document.documentElement.toggleAttribute("data-review-picking", next);
  ui(".review-pick").setAttribute("aria-pressed", String(next));
  ui(".review-pick").textContent = next ? "Выберите место…" : "Отметить место";
  ui(".review-highlight").hidden = true;
  if (next) {
    setPanel(false);
    announce("Нажмите на место, которое нужно изменить. Esc — отмена.");
  }
}

function chooseTarget(element) {
  if (!(element instanceof Element) || element.closest("[data-review-ui]"))
    return null;
  return (
    element.closest(
      "h1,h2,h3,p,video,canvas,figure,article,a,button,input,select,.source,.preview,.hero-mosaic,.type-demo,.preset-strip,section,footer",
    ) || element
  );
}

function selectorFor(element) {
  if (element.id) return `#${CSS.escape(element.id)}`;
  const segments = [];
  for (
    let node = element;
    node && node !== document.body;
    node = node.parentElement
  ) {
    if (node.id) {
      segments.unshift(`#${CSS.escape(node.id)}`);
      break;
    }
    let segment = node.tagName.toLowerCase();
    const classes = Array.from(node.classList).filter(
      (name) => !["active", "caps", "backdrop"].includes(name),
    );
    if (classes.length)
      segment += "." + classes.map((name) => CSS.escape(name)).join(".");
    const siblings = node.parentElement
      ? Array.from(node.parentElement.children).filter(
          (sibling) => sibling.tagName === node.tagName,
        )
      : [];
    if (siblings.length > 1)
      segment += `:nth-of-type(${siblings.indexOf(node) + 1})`;
    segments.unshift(segment);
  }
  return segments.join(" > ");
}

function findTarget(comment) {
  try {
    return document.querySelector(comment.selector);
  } catch {
    return null;
  }
}

function beginComment(target, point) {
  if (comments.filter((item) => !item.removed).length >= 100) {
    announce(
      "Уже сохранено 100 правок. Скопируйте их в чат перед следующей проверкой.",
    );
    return;
  }
  const box = target.getBoundingClientRect();
  draft = {
    id: crypto.randomUUID(),
    selector: selectorFor(target),
    quote: (
      target.innerText ||
      target.getAttribute("aria-label") ||
      target.getAttribute("alt") ||
      target.tagName
    )
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 240),
    point: {
      x: Math.max(
        0,
        Math.min(1, (point.x - box.left) / Math.max(box.width, 1)),
      ),
      y: Math.max(
        0,
        Math.min(1, (point.y - box.top) / Math.max(box.height, 1)),
      ),
    },
    viewport: { width: innerWidth, height: innerHeight },
    version: reviewVersion,
    createdAt: new Date().toISOString(),
  };
  setPicking(false);
  showForm("");
  announce("Место выбрано. Опишите, что нужно изменить.");
}

function showForm(text) {
  ui(".review-target").textContent = draft.quote || "Выбранный элемент";
  ui("#review-comment").value = text;
  ui(".review-form").hidden = false;
  setPanel(true);
  ui("#review-comment").focus();
}

function render() {
  const visible = comments.filter((item) => !item.removed);
  ui(".review-comments").textContent = `Правки (${visible.length})`;
  ui(".review-copy").disabled = !visible.length;
  ui(".review-list").replaceChildren();
  ui(".review-pins").replaceChildren();
  if (!visible.length) {
    const empty = document.createElement("p");
    empty.className = "review-empty";
    empty.textContent =
      "Пока нет правок. Нажмите «Отметить место» и выберите элемент страницы.";
    ui(".review-list").append(empty);
  }
  visible.forEach((comment, index) => {
    const item = document.createElement("article");
    item.className = "review-item";
    const locate = document.createElement("button");
    locate.type = "button";
    locate.className = "review-locate";
    locate.textContent = `${index + 1}. ${comment.quote || "Выбранный элемент"}`;
    locate.onclick = () => {
      const target = findTarget(comment);
      if (target)
        target.scrollIntoView({
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "instant"
            : "smooth",
          block: "center",
        });
      else announce("Этот элемент изменился. Текст правки сохранён ниже.");
    };
    const text = document.createElement("p");
    text.textContent = comment.text;
    const actions = document.createElement("div");
    actions.className = "review-item-actions";
    const edit = document.createElement("button");
    edit.type = "button";
    edit.textContent = "Изменить";
    edit.onclick = () => {
      draft = { ...comment };
      showForm(comment.text);
    };
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Убрать";
    remove.onclick = () => {
      comment.removed = true;
      persist();
      announce("Правка убрана. Её можно вернуть кнопкой ниже.");
    };
    actions.append(edit, remove);
    item.append(locate, text, actions);
    ui(".review-list").append(item);
    if (enabled) {
      const pin = document.createElement("button");
      pin.type = "button";
      pin.className = "review-pin";
      pin.dataset.commentId = comment.id;
      pin.textContent = String(index + 1);
      pin.setAttribute(
        "aria-label",
        `Правка ${index + 1}: ${comment.text.slice(0, 90)}`,
      );
      pin.onclick = () => {
        draft = { ...comment };
        showForm(comment.text);
      };
      ui(".review-pins").append(pin);
    }
  });
  const removed = comments.filter((item) => item.removed);
  if (removed.length) {
    const restore = document.createElement("button");
    restore.type = "button";
    restore.className = "review-restore";
    restore.textContent = `Вернуть убранные правки (${removed.length})`;
    restore.onclick = () => {
      comments.forEach((item) => {
        item.removed = false;
      });
      persist();
    };
    ui(".review-list").append(restore);
  }
  positionPins();
}

function positionPins() {
  framePending = false;
  for (const pin of ui(".review-pins").children) {
    const comment = comments.find((item) => item.id === pin.dataset.commentId);
    const target = comment && findTarget(comment);
    const box = target?.getBoundingClientRect();
    pin.hidden =
      !box ||
      !box.width ||
      !box.height ||
      box.bottom < 0 ||
      box.top > innerHeight;
    if (!pin.hidden) {
      pin.style.left = `${box.left + box.width * (comment.point?.x ?? 0.5)}px`;
      pin.style.top = `${box.top + box.height * (comment.point?.y ?? 0.5)}px`;
    }
  }
}

function schedulePositions() {
  if (!framePending) {
    framePending = true;
    requestAnimationFrame(positionPins);
  }
}

function pageUrl() {
  const url = new URL(location.href);
  url.search = "?review=1";
  url.hash = "";
  return url.href;
}

async function copy(text, success) {
  try {
    await navigator.clipboard.writeText(text);
    announce(success);
  } catch {
    ui(".review-copy-fallback").hidden = false;
    ui("#review-copy-text").value = text;
    ui("#review-copy-text").focus();
    ui("#review-copy-text").select();
  }
}

ui(".review-launcher").onclick = () => setEnabled(true);
ui(".review-close").onclick = () => setEnabled(false);
ui(".review-comments").onclick = () => {
  setPicking(false);
  setPanel(ui(".review-panel").hidden);
};
ui(".review-panel-close").onclick = () => {
  setPanel(false);
  ui(".review-comments").focus();
};
ui(".review-pick").onclick = () => setPicking(!picking);
ui(".review-cancel").onclick = () => {
  draft = null;
  ui(".review-form").hidden = true;
};
ui(".review-copy-fallback button").onclick = () => {
  ui(".review-copy-fallback").hidden = true;
};
ui(".review-form").onsubmit = (event) => {
  event.preventDefault();
  const text = ui("#review-comment").value.trim();
  if (!draft || !text) return;
  const record = { ...draft, text };
  const index = comments.findIndex((item) => item.id === record.id);
  if (index >= 0) comments[index] = record;
  else comments.push(record);
  draft = null;
  ui(".review-form").hidden = true;
  persist();
  announce("Правка сохранена. Когда закончите, скопируйте замечания в чат.");
};
ui(".review-share").onclick = async () => {
  const url = pageUrl();
  if (navigator.share) {
    try {
      await navigator.share({ title: "Клипмейт — макет для обсуждения", url });
      return;
    } catch (error) {
      if (error.name === "AbortError") return;
    }
  }
  await copy(url, "Ссылка на макет скопирована. Можно отправить команде.");
};
ui(".review-copy").onclick = () => {
  const items = comments.filter((item) => !item.removed);
  const text = [
    `Правки к макету Клипмейта`,
    pageUrl(),
    `Версия: ${reviewVersion}`,
    "",
    ...items.flatMap((item, index) => [
      `${index + 1}. ${item.text}`,
      `Элемент: ${item.quote}`,
      `Селектор: ${item.selector}`,
      `Экран: ${item.viewport?.width || "—"} × ${item.viewport?.height || "—"}; версия при отметке: ${item.version || "—"}`,
      "",
    ]),
  ].join("\n");
  copy(text, "Правки скопированы. Вставьте их в этот чат — я внесу изменения.");
};
document.addEventListener("pointermove", (event) => {
  if (!picking) return;
  const activeTarget = chooseTarget(event.target);
  const highlight = ui(".review-highlight");
  highlight.hidden = !activeTarget;
  if (activeTarget) {
    const box = activeTarget.getBoundingClientRect();
    Object.assign(highlight.style, {
      left: `${box.left}px`,
      top: `${box.top}px`,
      width: `${box.width}px`,
      height: `${box.height}px`,
    });
  }
});
document.addEventListener(
  "click",
  (event) => {
    if (!picking || event.target.closest("[data-review-ui]")) return;
    const target = chooseTarget(event.target);
    if (!target) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    beginComment(target, { x: event.clientX, y: event.clientY });
  },
  true,
);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    setPicking(false);
    setPanel(false);
    ui(".review-form").hidden = true;
  }
  if (
    picking &&
    event.key === "Enter" &&
    !event.target.closest("[data-review-ui]")
  ) {
    const target = chooseTarget(event.target);
    if (target) {
      event.preventDefault();
      const box = target.getBoundingClientRect();
      beginComment(target, {
        x: box.x + box.width / 2,
        y: box.y + box.height / 2,
      });
    }
  }
});
window.addEventListener("scroll", schedulePositions, { passive: true });
window.addEventListener("resize", schedulePositions);
new ResizeObserver(schedulePositions).observe(document.body);
setEnabled(enabled);
