import { auth, db } from "../firebase.js";
import {
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  collection,
  onSnapshot,
  query,
  where
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const monthLabel = document.getElementById("month-label");
const heroLabel = document.getElementById("hero-label");
const totalEl = document.getElementById("total");
const totalSub = document.getElementById("total-sub");
const daysEl = document.getElementById("days");
const hoursEl = document.getElementById("hours");
const yearLabel = document.getElementById("year-label");
const yearTotal = document.getElementById("year-total");
const workplaceList = document.getElementById("workplace-list");
const workplaceEmpty = document.getElementById("workplace-empty");
const chartTitle = document.getElementById("chart-title");
const bars = document.getElementById("bars");

let shiftsRef = null;
let unsubscribe = null;
let listenedYear = null;
let yearShifts = [];

const now = new Date();
let year = now.getFullYear();
let monthIndex = now.getMonth(); // 0〜11

function pad(n) {
  return String(n).padStart(2, "0");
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

function yen(n) {
  return "¥" + Number(n).toLocaleString("ja-JP");
}

function shortYen(n) {
  if (n <= 0) return "";
  if (n >= 10000) return (n / 10000).toFixed(1) + "万";
  return String(n);
}

onAuthStateChanged(auth, (user) => {
  if (!user) {
    window.location.replace("../login/index.html");
    return;
  }
  document.getElementById("user-name").textContent =
    (user.displayName || user.email) + "さん";
  document.body.classList.remove("is-checking");

  shiftsRef = collection(db, "users", user.uid, "shifts");
  listenYear();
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

// 選んだ年のシフトを、まとめて受け取る
function listenYear() {
  if (unsubscribe) {
    unsubscribe();
  }
  listenedYear = year;
  const start = year + "-01-01";
  const end = (year + 1) + "-01-01";
  unsubscribe = onSnapshot(
    query(shiftsRef, where("date", ">=", start), where("date", "<", end)),
    (snapshot) => {
      yearShifts = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      render();
    },
    (error) => {
      console.error(error);
      workplaceEmpty.textContent = "読み込みに失敗しました。ページを読み込み直してください";
    }
  );
}

function render() {
  // 1件ごとに、給与(円未満は切り捨て)を計算する
  const calculated = yearShifts.map((s) => {
    const minutes = workedMinutes(s.start, s.end, s.breakMinutes);
    const wage = Math.floor((minutes * s.hourlyWage) / 60);
    return { ...s, minutes, wage };
  });

  // 月ごとの合計(給与 + 交通費)
  const monthTotals = new Array(12).fill(0);
  let yearSum = 0;
  for (const s of calculated) {
    const m = Number(s.date.slice(5, 7)) - 1;
    const amount = s.wage + s.transport;
    monthTotals[m] += amount;
    yearSum += amount;
  }

  // 選んだ月
  const key = year + "-" + pad(monthIndex + 1);
  const inMonth = calculated.filter((s) => s.date.slice(0, 7) === key);

  let wageSum = 0;
  let transportSum = 0;
  let minutesSum = 0;
  const days = new Set();
  const byWorkplace = new Map();

  for (const s of inMonth) {
    wageSum += s.wage;
    transportSum += s.transport;
    minutesSum += s.minutes;
    days.add(s.date);

    const id = s.workplaceId || s.workplaceName;
    if (!byWorkplace.has(id)) {
      byWorkplace.set(id, {
        name: s.workplaceName,
        minutes: 0,
        wage: 0,
        transport: 0,
        days: new Set()
      });
    }
    const group = byWorkplace.get(id);
    group.minutes += s.minutes;
    group.wage += s.wage;
    group.transport += s.transport;
    group.days.add(s.date);
  }

  // 上のカード
  monthLabel.textContent = year + "年" + (monthIndex + 1) + "月";
  heroLabel.textContent = (monthIndex + 1) + "月の見込み収入";
  totalEl.textContent = yen(wageSum + transportSum);
  totalSub.textContent = "給与 " + yen(wageSum) + " + 交通費 " + yen(transportSum);
  daysEl.textContent = days.size + "日";
  hoursEl.textContent = formatMinutes(minutesSum);
  yearLabel.textContent = year + "年の累計";
  yearTotal.textContent = yen(yearSum);

  // 勤務先ごと
  workplaceList.textContent = "";
  const groups = [...byWorkplace.values()].sort(
    (a, b) => b.wage + b.transport - (a.wage + a.transport)
  );
  for (const g of groups) {
    const li = document.createElement("li");
    li.className = "item";

    const body = document.createElement("div");
    body.className = "item__body";

    const title = document.createElement("p");
    title.className = "item__title";
    title.textContent = g.name;

    const meta = document.createElement("p");
    meta.className = "item__meta";
    meta.textContent =
      "出勤 " + g.days.size + "日 ・ 勤務 " + formatMinutes(g.minutes) +
      " ・ 給与 " + yen(g.wage) + " ・ 交通費 " + yen(g.transport);

    body.append(title, meta);

    const amount = document.createElement("span");
    amount.className = "item__amount";
    amount.textContent = yen(g.wage + g.transport);

    li.append(body, amount);
    workplaceList.append(li);
  }
  workplaceEmpty.textContent =
    groups.length === 0 ? "この月のシフトは、まだありません。" : "";

  // 棒グラフ
  chartTitle.textContent = year + "年の月ごとの収入";
  const max = Math.max(...monthTotals, 1);
  bars.textContent = "";
  for (let m = 0; m < 12; m++) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "bar" + (m === monthIndex ? " is-selected" : "");
    button.dataset.month = String(m);
    button.title = (m + 1) + "月: " + yen(monthTotals[m]);

    const value = document.createElement("span");
    value.className = "bar__value";
    value.textContent = shortYen(monthTotals[m]);

    const track = document.createElement("span");
    track.className = "bar__track";
    const fill = document.createElement("span");
    fill.className = "bar__fill";
    fill.style.height = (monthTotals[m] / max) * 100 + "%";
    track.append(fill);

    const label = document.createElement("span");
    label.className = "bar__label";
    label.textContent = (m + 1) + "月";

    button.append(value, track, label);
    bars.append(button);
  }
}

bars.addEventListener("click", (e) => {
  const button = e.target.closest(".bar");
  if (!button) {
    return;
  }
  monthIndex = Number(button.dataset.month);
  render();
});

document.getElementById("prev-month").addEventListener("click", () => {
  monthIndex -= 1;
  if (monthIndex < 0) {
    monthIndex = 11;
    year -= 1;
  }
  if (year !== listenedYear) {
    listenYear();
  } else {
    render();
  }
});

document.getElementById("next-month").addEventListener("click", () => {
  monthIndex += 1;
  if (monthIndex > 11) {
    monthIndex = 0;
    year += 1;
  }
  if (year !== listenedYear) {
    listenYear();
  } else {
    render();
  }
});