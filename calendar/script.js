import { auth, db } from "../firebase.js";
import {
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  collection,
  onSnapshot,
  query,
  where,
  Timestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const monthLabel = document.getElementById("month-label");
const summary = document.getElementById("summary");
const calEl = document.getElementById("cal");
const errorEl = document.getElementById("error");
const detailTitle = document.getElementById("detail-title");
const detailBody = document.getElementById("detail-body");

let shiftsRef = null;
let todosRef = null;
let unsubscribers = [];
let shifts = [];
let todos = [];

const today = new Date();
let year = today.getFullYear();
let monthIndex = today.getMonth();

function pad(n) {
  return String(n).padStart(2, "0");
}

function dateKey(d) {
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
}

function timeOf(d) {
  return pad(d.getHours()) + ":" + pad(d.getMinutes());
}

function toMinutes(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

// 日をまたぐシフト(終了が開始より前)は、翌日の終了として計算する
function workedMinutes(start, end, breakMinutes) {
  const total = (toMinutes(end) - toMinutes(start) + 1440) % 1440;
  return total - breakMinutes;
}

function formatMinutes(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (m === 0) return h + "時間";
  if (h === 0) return m + "分";
  return h + "時間" + m + "分";
}

let selectedKey = dateKey(today);

onAuthStateChanged(auth, (user) => {
  if (!user) {
    stopListening();
    window.location.replace("../login/index.html");
    return;
  }
  document.getElementById("user-name").textContent =
    (user.displayName || user.email) + "さん";
  document.body.classList.remove("is-checking");

  shiftsRef = collection(db, "users", user.uid, "shifts");
  todosRef = collection(db, "users", user.uid, "todos");
  listen();
});

window.addEventListener("pagehide", () => {
  document.body.classList.add("is-checking");
});

window.addEventListener("pageshow", (event) => {
  if (!event.persisted) {
    return;
  }
  if (auth.currentUser) {
    document.body.classList.remove("is-checking");
  } else {
    window.location.replace("../login/index.html");
  }
});

document.getElementById("logout").addEventListener("click", async (e) => {
  e.preventDefault();
  try {
    await signOut(auth);
  } catch (error) {
    console.error(error);
  }
});

function stopListening() {
  for (const unsubscribe of unsubscribers) {
    unsubscribe();
  }
  unsubscribers = [];
}

// 表示している6週間(日曜はじまり)の、開始日と終了日
function gridStart() {
  const d = new Date(year, monthIndex, 1);
  d.setDate(1 - d.getDay());
  return d;
}

function gridEnd(start) {
  return new Date(start.getFullYear(), start.getMonth(), start.getDate() + 42);
}

function listen() {
  stopListening();
  const start = gridStart();
  const end = gridEnd(start);

  const onError = (error) => {
    console.error(error);
    errorEl.textContent = "読み込みに失敗しました。ページを読み込み直してください";
  };

  unsubscribers.push(onSnapshot(
    query(shiftsRef, where("date", ">=", dateKey(start)), where("date", "<", dateKey(end))),
    (snapshot) => {
      shifts = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      render();
    },
    onError
  ));

  unsubscribers.push(onSnapshot(
    query(
      todosRef,
      where("dueAt", ">=", Timestamp.fromDate(start)),
      where("dueAt", "<", Timestamp.fromDate(end))
    ),
    (snapshot) => {
      todos = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      render();
    },
    onError
  ));
}

function setMonth(y, m) {
  year = y;
  monthIndex = m;
  selectedKey =
    y === today.getFullYear() && m === today.getMonth()
      ? dateKey(today)
      : y + "-" + pad(m + 1) + "-01";
  shifts = [];
  todos = [];
  listen();
  render();
}

function groupByDay() {
  const map = new Map();
  const get = (key) => {
    if (!map.has(key)) {
      map.set(key, { shifts: [], todos: [] });
    }
    return map.get(key);
  };

  for (const s of shifts) {
    get(s.date).shifts.push(s);
  }

  const nowMs = Date.now();
  for (const t of todos) {
    const due = t.dueAt.toDate();
    get(dateKey(due)).todos.push({
      ...t,
      dueDate: due,
      overdue: !t.done && due.getTime() < nowMs
    });
  }

  for (const group of map.values()) {
    group.shifts.sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
    group.todos.sort((a, b) => a.dueDate - b.dueDate);
  }
  return map;
}

function makeChip(className, text) {
  const chip = document.createElement("span");
  chip.className = "chip " + className;
  chip.textContent = text;
  return chip;
}

function render() {
  errorEl.textContent = "";
  monthLabel.textContent = year + "年" + (monthIndex + 1) + "月";

  const byDay = groupByDay();
  const start = gridStart();
  const todayKey = dateKey(today);

  calEl.textContent = "";
  for (let i = 0; i < 42; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const key = dateKey(d);
    const group = byDay.get(key) || { shifts: [], todos: [] };

    const cell = document.createElement("button");
    cell.type = "button";
    cell.dataset.key = key;
    cell.className = "day";
    if (d.getMonth() !== monthIndex) cell.classList.add("is-other");
    if (key === todayKey) cell.classList.add("is-today");
    if (key === selectedKey) cell.classList.add("is-selected");
    if (d.getDay() === 0) cell.classList.add("is-sun");
    if (d.getDay() === 6) cell.classList.add("is-sat");

    const num = document.createElement("span");
    num.className = "day__num";
    num.textContent = d.getDate();

    const chips = document.createElement("span");
    chips.className = "day__chips";

    const all = [];
    for (const s of group.shifts) {
      all.push(makeChip("chip--shift", s.start + " " + s.workplaceName));
    }
    for (const t of group.todos) {
      const cls = t.done ? "chip--done" : t.overdue ? "chip--overdue" : "chip--todo";
      all.push(makeChip(cls, timeOf(t.dueDate) + " " + t.title));
    }
    const maxChips = 3;
    for (const chip of all.slice(0, maxChips)) {
      chips.append(chip);
    }
    if (all.length > maxChips) {
      chips.append(makeChip("chip--more", "ほか " + (all.length - maxChips) + "件"));
    }

    cell.append(num, chips);
    cell.setAttribute(
      "aria-label",
      (d.getMonth() + 1) + "月" + d.getDate() + "日 シフト" + group.shifts.length +
        "件 TODO" + group.todos.length + "件"
    );
    calEl.append(cell);
  }

  // 月のまとめ(表示している月だけを数える)
  const prefix = year + "-" + pad(monthIndex + 1);
  const monthShifts = shifts.filter((s) => s.date.slice(0, 7) === prefix);
  const monthTodos = todos.filter((t) => dateKey(t.dueAt.toDate()).slice(0, 7) === prefix);
  const openTodos = monthTodos.filter((t) => !t.done).length;
  const parts = [];
  parts.push("シフト " + monthShifts.length + "件");
  parts.push("TODOの期限 " + monthTodos.length + "件(未完了 " + openTodos + "件)");
  summary.textContent = parts.join(" ・ ");

  renderDetail(byDay);
}

function makeItem(timeText, timeClass, titleText, metaText, statusText, statusClass) {
  const li = document.createElement("li");
  li.className = "item";

  const time = document.createElement("span");
  time.className = "item__time " + timeClass;
  time.textContent = timeText;

  const body = document.createElement("div");
  body.className = "item__body";

  const title = document.createElement("p");
  title.className = "item__title";
  title.textContent = titleText;
  body.append(title);

  if (metaText) {
    const meta = document.createElement("p");
    meta.className = "item__meta";
    meta.textContent = metaText;
    body.append(meta);
  }

  li.append(time, body);

  if (statusText) {
    const status = document.createElement("span");
    status.className = "status " + statusClass;
    status.textContent = statusText;
    li.append(status);
  }
  return li;
}

function makeGroup(titleText, items) {
  const group = document.createElement("div");
  group.className = "detail-group";

  const title = document.createElement("p");
  title.className = "detail-group__title";
  title.textContent = titleText;

  const list = document.createElement("ul");
  list.className = "list";
  list.append(...items);

  group.append(title, list);
  return group;
}

function renderDetail(byDay) {
  const selected = new Date(selectedKey + "T00:00:00");
  detailTitle.textContent = selected.toLocaleDateString("ja-JP", {
    month: "long",
    day: "numeric",
    weekday: "short"
  });

  const group = byDay.get(selectedKey) || { shifts: [], todos: [] };
  detailBody.textContent = "";

  if (group.shifts.length === 0 && group.todos.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent = "この日の予定は、ありません。";
    detailBody.append(empty);
  }

  if (group.shifts.length > 0) {
    const items = group.shifts.map((s) => {
      const minutes = workedMinutes(s.start, s.end, s.breakMinutes);
      return makeItem(
        s.start + "〜" + s.end,
        "item__time--shift",
        s.workplaceName,
        "勤務 " + formatMinutes(minutes) + "(休憩 " + s.breakMinutes + "分)",
        null,
        null
      );
    });
    detailBody.append(makeGroup("シフト", items));
  }

  if (group.todos.length > 0) {
    const items = group.todos.map((t) =>
      makeItem(
        timeOf(t.dueDate) + " まで",
        t.overdue ? "item__time--overdue" : "item__time--todo",
        t.title,
        null,
        t.done ? "完了" : t.overdue ? "期限切れ" : null,
        t.done ? "status--done" : "status--overdue"
      )
    );
    detailBody.append(makeGroup("TODOの期限", items));
  }

  const links = document.createElement("div");
  links.className = "detail-links";
  const shiftLink = document.createElement("a");
  shiftLink.className = "detail-link";
  shiftLink.href = "../shift/index.html";
  shiftLink.textContent = "シフトを登録する";
  const todoLink = document.createElement("a");
  todoLink.className = "detail-link";
  todoLink.href = "../todo/index.html";
  todoLink.textContent = "TODOを追加する";
  links.append(shiftLink, todoLink);
  detailBody.append(links);
}

calEl.addEventListener("click", (e) => {
  const cell = e.target.closest(".day");
  if (!cell) {
    return;
  }
  const key = cell.dataset.key;
  const d = new Date(key + "T00:00:00");
  if (d.getFullYear() !== year || d.getMonth() !== monthIndex) {
    // 前後の月のマスを押したら、その月に切り替える
    setMonth(d.getFullYear(), d.getMonth());
  }
  selectedKey = key;
  render();
});

document.getElementById("prev-month").addEventListener("click", () => {
  setMonth(monthIndex === 0 ? year - 1 : year, monthIndex === 0 ? 11 : monthIndex - 1);
});

document.getElementById("next-month").addEventListener("click", () => {
  setMonth(monthIndex === 11 ? year + 1 : year, monthIndex === 11 ? 0 : monthIndex + 1);
});

document.getElementById("today-btn").addEventListener("click", () => {
  const now = new Date();
  setMonth(now.getFullYear(), now.getMonth());
});

// 期限切れの表示を、1分ごとに更新する
setInterval(render, 60000);