import { auth, db } from "../firebase.js";
import {
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  collection,
  addDoc,
  doc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp,
  Timestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const form = document.getElementById("todo-form");
const input = document.getElementById("todo-input");
const dueInput = document.getElementById("due-input");
const addButton = form.querySelector("button");
const formError = document.getElementById("form-error");
const list = document.getElementById("list");
const empty = document.getElementById("empty");
const count = document.getElementById("count");
const filters = document.getElementById("filters");

let todosRef = null;
let unsubscribe = null;
let todos = [];
let currentFilter = "all";

onAuthStateChanged(auth, (user) => {
  if (!user) {
    window.location.replace("../login/index.html");
    return;
  }
  document.getElementById("user-name").textContent =
    (user.displayName || user.email) + "さん";
  document.body.classList.remove("is-checking");
  startListening(user.uid);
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

// 自分のTODOを、変更があるたびに受け取る
function startListening(uid) {
  todosRef = collection(db, "users", uid, "todos");
  if (unsubscribe) {
    unsubscribe();
  }
  unsubscribe = onSnapshot(
    query(todosRef, orderBy("createdAt", "desc")),
    (snapshot) => {
      todos = snapshot.docs.map((d) => ({
        id: d.id,
        ...d.data({ serverTimestamps: "estimate" })
      }));
      render();
    },
    (error) => {
      console.error(error);
      formError.textContent = "読み込みに失敗しました。ページを読み込み直してください";
    }
  );
}

// 未完了を先に、期限が近い順に、期限なしは最後に並べる
function sortTodos(items) {
  return [...items].sort((a, b) => {
    if (a.done !== b.done) {
      return a.done ? 1 : -1;
    }
    const aDue = a.dueAt ? a.dueAt.toMillis() : Infinity;
    const bDue = b.dueAt ? b.dueAt.toMillis() : Infinity;
    if (aDue !== bDue) {
      return aDue < bDue ? -1 : 1;
    }
    return 0;
  });
}

function formatDue(timestamp) {
  return timestamp.toDate().toLocaleString("ja-JP", {
    month: "numeric",
    day: "numeric",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function render() {
  const active = todos.filter((t) => !t.done).length;
  count.textContent = todos.length === 0 ? "" : "残り " + active + " 件";

  const shown = sortTodos(todos).filter((t) => {
    if (currentFilter === "active") return !t.done;
    if (currentFilter === "done") return t.done;
    return true;
  });

  const now = Date.now();
  list.textContent = "";
  for (const todo of shown) {
    const li = document.createElement("li");
    li.className = "todo" + (todo.done ? " is-done" : "");

    const check = document.createElement("button");
    check.type = "button";
    check.className = "todo__check";
    check.setAttribute("aria-label", todo.done ? "未完了に戻す" : "完了にする");
    check.addEventListener("click", () => toggleTodo(todo));

    const body = document.createElement("div");
    body.className = "todo__body";

    const text = document.createElement("span");
    text.className = "todo__text";
    text.textContent = todo.title;
    body.append(text);

    if (todo.dueAt) {
      const due = document.createElement("span");
      const overdue = !todo.done && todo.dueAt.toMillis() < now;
      due.className = "todo__due" + (overdue ? " is-overdue" : "");
      due.textContent = (overdue ? "期限切れ " : "") + formatDue(todo.dueAt);
      body.append(document.createElement("br"), due);
    }

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "todo__delete";
    remove.textContent = "削除";
    remove.addEventListener("click", () => removeTodo(todo));

    li.append(check, body, remove);
    list.append(li);
  }

  if (shown.length === 0) {
    if (todos.length === 0) {
      empty.textContent = "まだTODOがありません。上の欄から、追加してみましょう。";
    } else if (currentFilter === "active") {
      empty.textContent = "未完了のTODOは、ありません。";
    } else {
      empty.textContent = "完了したTODOは、まだありません。";
    }
  } else {
    empty.textContent = "";
  }
}

async function toggleTodo(todo) {
  formError.textContent = "";
  try {
    await updateDoc(doc(todosRef, todo.id), { done: !todo.done });
  } catch (error) {
    console.error(error);
    formError.textContent = "更新に失敗しました";
  }
}

async function removeTodo(todo) {
  formError.textContent = "";
  try {
    await deleteDoc(doc(todosRef, todo.id));
  } catch (error) {
    console.error(error);
    formError.textContent = "削除に失敗しました";
  }
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  formError.textContent = "";

  const title = input.value.trim();
  if (title === "") {
    formError.textContent = "やることを入力してください";
    return;
  }

  let dueAt = null;
  if (dueInput.value !== "") {
    const date = new Date(dueInput.value);
    if (Number.isNaN(date.getTime())) {
      formError.textContent = "期限の日時が正しくありません";
      return;
    }
    dueAt = Timestamp.fromDate(date);
  }

  addButton.disabled = true;
  try {
    await addDoc(todosRef, {
      title: title,
      done: false,
      dueAt: dueAt,
      createdAt: serverTimestamp()
    });
    input.value = "";
    dueInput.value = "";
    input.focus();
  } catch (error) {
    console.error(error);
    formError.textContent = "追加に失敗しました。時間をおいて、もう一度お試しください";
  } finally {
    addButton.disabled = false;
  }
});

filters.addEventListener("click", (e) => {
  const button = e.target.closest(".filter");
  if (!button) {
    return;
  }
  currentFilter = button.dataset.filter;
  for (const f of filters.querySelectorAll(".filter")) {
    f.classList.toggle("is-active", f === button);
  }
  render();
});

// 期限切れの表示を、1分ごとに更新する
setInterval(render, 60000);