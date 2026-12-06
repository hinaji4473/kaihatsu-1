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
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const form = document.getElementById("todo-form");
const input = document.getElementById("todo-input");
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

function render() {
  const active = todos.filter((t) => !t.done).length;
  count.textContent = todos.length === 0 ? "" : "残り " + active + " 件";

  const shown = todos.filter((t) => {
    if (currentFilter === "active") return !t.done;
    if (currentFilter === "done") return t.done;
    return true;
  });

  list.textContent = "";
  for (const todo of shown) {
    const li = document.createElement("li");
    li.className = "todo" + (todo.done ? " is-done" : "");

    const check = document.createElement("button");
    check.type = "button";
    check.className = "todo__check";
    check.setAttribute("aria-label", todo.done ? "未完了に戻す" : "完了にする");
    check.addEventListener("click", () => toggleTodo(todo));

    const text = document.createElement("span");
    text.className = "todo__text";
    text.textContent = todo.title;

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "todo__delete";
    remove.textContent = "削除";
    remove.addEventListener("click", () => removeTodo(todo));

    li.append(check, text, remove);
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

  addButton.disabled = true;
  try {
    await addDoc(todosRef, {
      title: title,
      done: false,
      createdAt: serverTimestamp()
    });
    input.value = "";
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