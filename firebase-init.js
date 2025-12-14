// firebase-init.js
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDbkKgEqGLx-3Ai8ZSoAUdvQXX4YTNFi_0",
  authDomain: "nexocash-8b9a1.firebaseapp.com",
  projectId: "nexocash-8b9a1",
  storageBucket: "nexocash-8b9a1.firebasestorage.app",
  messagingSenderId: "909727798292",
  appId: "1:909727798292:web:f10f4e8eb89d9e797c0301"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Services
const auth = getAuth(app);
const db = getFirestore(app);

// Export for other pages
export { auth, db };


