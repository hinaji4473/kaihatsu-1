import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyB_PPg3LfBL9PcYC7PhPKBVXgNa5G42BpQ",
  authDomain: "najinchu-349e9.firebaseapp.com",
  projectId: "najinchu-349e9",
  storageBucket: "najinchu-349e9.firebasestorage.app",
  messagingSenderId: "559090876275",
  appId: "1:559090876275:web:dfbd117ad1fff670028f06"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);