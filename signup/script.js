const form = document.getElementById("signup-form");
const nickname = document.getElementById("nickname");
const email = document.getElementById("email");
const password = document.getElementById("password");
const passwordConfirm = document.getElementById("password-confirm");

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

form.addEventListener("submit", (e) => {
  e.preventDefault();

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

  if (nicknameOk && emailOk && passwordOk && confirmOk) {
    // 登録処理は後のissueで実装。今は仮でログイン画面に移動する
    window.location.href = "../login/index.html?registered=1";
  }
});