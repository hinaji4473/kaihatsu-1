import { auth, db } from "../firebase.js";
import {
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  collection,
  addDoc,
  doc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  where,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const wpForm = document.getElementById("workplace-form");
const wpName = document.getElementById("workplace-name");
const wpWage = document.getElementById("workplace-wage");
const wpTransport = document.getElementById("workplace-transport");
const wpError = document.getElementById("workplace-error");
const wpList = document.getElementById("workplace-list");
const wpEmpty = document.getElementById("workplace-empty");

const shiftForm = document.getElementById("shift-form");
const shiftWorkplace = document.getElementById("shift-workplace");
const shiftDate = document.getElementById("shift-date");
const shiftStart = document.getElementById("shift-start");
const shiftEnd = document.getElementById("shift-end");
const shiftBreak = document.getElementById("shift-break");
const shiftTransport = document.getElementById("shift-transport");
const shiftError = document.getElementById("shift-error");
const shiftList = document.getElementById("shift-list");
const shiftEmpty = document.getElementById("shift-empty");
const summary = document.getElementById("summary");
const monthLabel = document.getElementById("month-label");

let workplacesRef = null;
let shiftsRef = null;
let unsubWorkplaces = null;
let unsubShifts = null;
let workplaces = [];
let shifts = [];

const today = new Date();
let month = new Date(today.getFullYear(), today.getMonth(), 1);

function pad(n) {
  return String(n).padStart(2, "0");
}

function monthKey(d) {
  return d.getFullYear() + "-" + pad(d.getMonth() + 1);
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

shiftDate.value = today.getFullYear() + "-" + pad(today.getMonth() + 1) + "-" + pad(today.getDate());

onAuthStateChanged(auth, (user) => {
  if (!user) {
    window.location.replace("../login/index.html");
    return;
  }
  document.getElementById("user-name").textContent =
    (user.displayName || user.email) + "さん";
  document.body.classList.remove("is-checking");

  workplacesRef = collection(db, "users", user.uid, "workplaces");
  shiftsRef = collection(db, "users", user.uid, "shifts");
  listenWorkplaces();
  listenShifts();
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

/* 勤務先 */

function listenWorkplaces() {
  if (unsubWorkplaces) {
    unsubWorkplaces();
  }
  unsubWorkplaces = onSnapshot(
    query(workplacesRef, orderBy("createdAt", "asc")),
    (snapshot) => {
      workplaces = snapshot.docs.map((d) => ({
        id: d.id,
        ...d.data({ serverTimestamps: "estimate" })
      }));
      renderWorkplaces();
    },
    (error) => {
      console.error(error);
      wpError.textContent = "読み込みに失敗しました。ページを読み込み直してください";
    }
  );
}

function renderWorkplaces() {
  wpList.textContent = "";
  for (const wp of workplaces) {
    const li = document.createElement("li");
    li.className = "item";

    const body = document.createElement("div");
    body.className = "item__body";

    const title = document.createElement("p");
    title.className = "item__title";
    title.textContent = wp.name;

    const meta = document.createElement("p");
    meta.className = "item__meta";
    meta.textContent = "時給 " + yen(wp.hourlyWage) + " ・ 1日の交通費 " + yen(wp.transport);

    body.append(title, meta);

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "item__delete";
    remove.textContent = "削除";
    remove.addEventListener("click", () => removeWorkplace(wp));

    li.append(body, remove);
    wpList.append(li);
  }
  wpEmpty.textContent =
    workplaces.length === 0 ? "まだ勤務先がありません。上の欄から、追加してみましょう。" : "";

  // シフト入力の、勤務先の選択肢
  const selected = shiftWorkplace.value;
  shiftWorkplace.textContent = "";
  if (workplaces.length === 0) {
    const option = document.createElement("option");
    option.value = "";
    option.textContent = "先に勤務先を登録してください";
    shiftWorkplace.append(option);
  } else {
    for (const wp of workplaces) {
      const option = document.createElement("option");
      option.value = wp.id;
      option.textContent = wp.name;
      shiftWorkplace.append(option);
    }
    if (workplaces.some((wp) => wp.id === selected)) {
      shiftWorkplace.value = selected;
    } else {
      applyWorkplaceTransport();
    }
  }
}

function applyWorkplaceTransport() {
  const wp = workplaces.find((w) => w.id === shiftWorkplace.value);
  if (wp) {
    shiftTransport.value = wp.transport;
  }
}

shiftWorkplace.addEventListener("change", applyWorkplaceTransport);

async function removeWorkplace(wp) {
  wpError.textContent = "";
  if (!window.confirm("「" + wp.name + "」を削除しますか?\n登録済みのシフトは残ります。")) {
    return;
  }
  try {
    await deleteDoc(doc(workplacesRef, wp.id));
  } catch (error) {
    console.error(error);
    wpError.textContent = "削除に失敗しました";
  }
}

wpForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  wpError.textContent = "";

  const name = wpName.value.trim();
  const wage = Number(wpWage.value);
  const transport = wpTransport.value === "" ? 0 : Number(wpTransport.value);

  if (name === "") {
    wpError.textContent = "勤務先の名前を入力してください";
    return;
  }
  if (wpWage.value === "" || !Number.isInteger(wage) || wage < 0) {
    wpError.textContent = "時給は、0以上の整数で入力してください";
    return;
  }
  if (!Number.isInteger(transport) || transport < 0) {
    wpError.textContent = "交通費は、0以上の整数で入力してください";
    return;
  }

  const button = wpForm.querySelector(".btn");
  button.disabled = true;
  try {
    await addDoc(workplacesRef, {
      name: name,
      hourlyWage: wage,
      transport: transport,
      createdAt: serverTimestamp()
    });
    wpName.value = "";
    wpWage.value = "";
    wpTransport.value = "0";
    wpName.focus();
  } catch (error) {
    console.error(error);
    wpError.textContent = "追加に失敗しました。時間をおいて、もう一度お試しください";
  } finally {
    button.disabled = false;
  }
});

/* シフト */

function listenShifts() {
  if (unsubShifts) {
    unsubShifts();
  }
  const start = monthKey(month) + "-01";
  const next = new Date(month.getFullYear(), month.getMonth() + 1, 1);
  const end = monthKey(next) + "-01";
  monthLabel.textContent = month.getFullYear() + "年" + (month.getMonth() + 1) + "月";

  unsubShifts = onSnapshot(
    query(shiftsRef, where("date", ">=", start), where("date", "<", end), orderBy("date")),
    (snapshot) => {
      shifts = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      renderShifts();
    },
    (error) => {
      console.error(error);
      shiftError.textContent = "読み込みに失敗しました。ページを読み込み直してください";
    }
  );
}

function renderShifts() {
  const sorted = [...shifts].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    return a.start < b.start ? -1 : a.start > b.start ? 1 : 0;
  });

  let totalMinutes = 0;
  const days = new Set();

  shiftList.textContent = "";
  for (const shift of sorted) {
    const minutes = workedMinutes(shift.start, shift.end, shift.breakMinutes);
    totalMinutes += minutes;
    days.add(shift.date);

    const li = document.createElement("li");
    li.className = "item";

    const date = document.createElement("span");
    date.className = "item__date";
    date.textContent = new Date(shift.date + "T00:00:00").toLocaleDateString("ja-JP", {
      month: "numeric",
      day: "numeric",
      weekday: "short"
    });

    const body = document.createElement("div");
    body.className = "item__body";

    const title = document.createElement("p");
    title.className = "item__title";
    title.textContent = shift.workplaceName + "  " + shift.start + "〜" + shift.end;

    const meta = document.createElement("p");
    meta.className = "item__meta";
    meta.textContent =
      "勤務 " + formatMinutes(minutes) +
      "(休憩 " + shift.breakMinutes + "分) ・ 交通費 " + yen(shift.transport);

    body.append(title, meta);

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "item__delete";
    remove.textContent = "削除";
    remove.addEventListener("click", () => removeShift(shift));

    li.append(date, body, remove);
    shiftList.append(li);
  }

  shiftEmpty.textContent = sorted.length === 0 ? "この月のシフトは、まだありません。" : "";
  summary.textContent =
    sorted.length === 0
      ? ""
      : "出勤 " + days.size + " 日 ・ 合計 " + formatMinutes(totalMinutes);
}

async function removeShift(shift) {
  shiftError.textContent = "";
  try {
    await deleteDoc(doc(shiftsRef, shift.id));
  } catch (error) {
    console.error(error);
    shiftError.textContent = "削除に失敗しました";
  }
}

document.getElementById("prev-month").addEventListener("click", () => {
  month = new Date(month.getFullYear(), month.getMonth() - 1, 1);
  listenShifts();
});

document.getElementById("next-month").addEventListener("click", () => {
  month = new Date(month.getFullYear(), month.getMonth() + 1, 1);
  listenShifts();
});

shiftForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  shiftError.textContent = "";

  const wp = workplaces.find((w) => w.id === shiftWorkplace.value);
  if (!wp) {
    shiftError.textContent = "勤務先を選んでください。先に、上で登録します";
    return;
  }
  if (shiftDate.value === "") {
    shiftError.textContent = "日付を入力してください";
    return;
  }
  if (shiftStart.value === "" || shiftEnd.value === "") {
    shiftError.textContent = "開始と終了の時刻を入力してください";
    return;
  }
  if (shiftStart.value === shiftEnd.value) {
    shiftError.textContent = "開始と終了が同じ時刻です";
    return;
  }

  const breakMinutes = shiftBreak.value === "" ? 0 : Number(shiftBreak.value);
  const transport = shiftTransport.value === "" ? 0 : Number(shiftTransport.value);
  if (!Number.isInteger(breakMinutes) || breakMinutes < 0) {
    shiftError.textContent = "休憩は、0以上の整数(分)で入力してください";
    return;
  }
  if (!Number.isInteger(transport) || transport < 0) {
    shiftError.textContent = "交通費は、0以上の整数で入力してください";
    return;
  }
  if (workedMinutes(shiftStart.value, shiftEnd.value, breakMinutes) <= 0) {
    shiftError.textContent = "休憩が長すぎます。勤務時間が0以下になります";
    return;
  }

  const button = shiftForm.querySelector(".btn");
  button.disabled = true;
  try {
    await addDoc(shiftsRef, {
      date: shiftDate.value,
      start: shiftStart.value,
      end: shiftEnd.value,
      breakMinutes: breakMinutes,
      workplaceId: wp.id,
      workplaceName: wp.name,
      hourlyWage: wp.hourlyWage,
      transport: transport,
      createdAt: serverTimestamp()
    });

    // 追加した日が、表示中の月と違えば、その月に切り替える
    const addedMonth = shiftDate.value.slice(0, 7);
    if (addedMonth !== monthKey(month)) {
      const [y, m] = addedMonth.split("-").map(Number);
      month = new Date(y, m - 1, 1);
      listenShifts();
    }

    shiftStart.value = "";
    shiftEnd.value = "";
    shiftBreak.value = "0";
    applyWorkplaceTransport();
  } catch (error) {
    console.error(error);
    shiftError.textContent = "追加に失敗しました。時間をおいて、もう一度お試しください";
  } finally {
    button.disabled = false;
  }
});