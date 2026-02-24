// ייבוא הפונקציות הנדרשות מ-Firebase
import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyAMZIzL0CPWULl9zSCg6_FdaNrOnQDGcP8",
  authDomain: "aperio-6cbc7.firebaseapp.com",
  projectId: "aperio-6cbc7",
  storageBucket: "aperio-6cbc7.firebasestorage.app",
  messagingSenderId: "219907071411",
  appId: "1:219907071411:web:618e23877cf60e60e0bfc6",
  measurementId: "G-5NS9R71FXR"
};


// אתחול המערכת
const app = initializeApp(firebaseConfig);

// ייצוא שירותי ההזדהות ומסד הנתונים כדי שנוכל להשתמש בהם ב-App.jsx
export const auth = getAuth(app);
export const provider = new GoogleAuthProvider();
export const db = getFirestore(app);