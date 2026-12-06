import { auth } from "../firebase.js";
import {
  createUserWithEmailAndPassword,
  updateProfile,
  signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

const form = document.getElementById("signup-form");
const nickname = document.getElementById("nickname");
const email = document.getElementById("email");
const password = document.getElementById("password");
const passwordConfirm = document.getElementById("password-confirm");
const submitButton = form.querySelector(".submit");
const formError = document.getElementById("form-error");

function setError(input, errorId, message) {
  document.getElementById(errorId).textContent = message;
  input.classList.toggle("is-invalid", message !== "");
  return message === "";
}

password.addEventListener("input", () => {
  const v = password.value;
  let score = 0;
  if (v.length >= 8) score++;
  if (/[a-z]/.test(v) && /[A-Z]/.test(v)) score++;
  if (/\d/.test(v)) score++;
  if (/[^A-Za-z0-9]/.test(v)) score++;
  if (v === "") score = 0;

  document.getElementById("strength").dataset.level = score;
  document.getElementById("strength-label").textContent =
    ["", "弱い", "もう少し", "良い", "強い"][score];
});

function messageFor(code) {
  switch (code) {
    case "auth/email-already-in-use":
      return "このメールアドレスは、すでに登録されています";
    case "auth/invalid-email":
      return "メールアドレスの形式が正しくありません";
    case "auth/weak-password":
      return "パスワードが弱すぎます。もっと長くしてください";
    case "auth/network-request-failed":
      return "通信に失敗しました。接続を確認してください";
    default:
      return "登録に失敗しました。時間をおいて、もう一度お試しください";
  }
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  formError.textContent = "";

  const nicknameOk = setError(
    nickname, "nickname-error",
    nickname.value.trim() === "" ? "ニックネームを入力してください" : ""
  );

  let emailMessage = "";
  if (email.value.trim() === "") {
    emailMessage = "メールアドレスを入力してください";
  } else if (!email.value.includes("@")) {
    emailMessage = "メールアドレスの形式が正しくありません";
  }
  const emailOk = setError(email, "email-error", emailMessage);

  let passwordMessage = "";
  if (password.value === "") {
    passwordMessage = "パスワードを入力してください";
  } else if (password.value.length < 8) {
    passwordMessage = "パスワードは8文字以上で入力してください";
  }
  const passwordOk = setError(password, "password-error", passwordMessage);

  const confirmOk = setError(
    passwordConfirm, "password-confirm-error",
    passwordConfirm.value !== password.value ? "パスワードが一致しません" : ""
  );

  if (!(nicknameOk && emailOk && passwordOk && confirmOk)) {
    return;
  }

  submitButton.disabled = true;
  submitButton.textContent = "登録中…";

  try {
    const credential = await createUserWithEmailAndPassword(
      auth,
      email.value.trim(),
      password.value
    );
    await updateProfile(credential.user, { displayName: nickname.value.trim() });
    // 登録後は、ログイン画面でもう一度入力してもらうので、いったんログアウトする
    await signOut(auth);
    window.location.href = "../login/index.html?registered=1";
  } catch (error) {
    console.error(error);
    formError.textContent = messageFor(error.code);
    submitButton.disabled = false;
    submitButton.textContent = "登録する";
  }
});