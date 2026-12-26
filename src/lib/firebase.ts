import { getApp, getApps, initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { hybridEnabled } from "./backend-mode";
import { getFirestore } from "firebase/firestore";
import { getDatabase } from "firebase/database";

// Public web configuration of the owner's Firebase project (safe to ship to the browser).
const firebaseConfig = {
  apiKey: "AIzaSyCGyUl2Kwra_CSMy66PJqMHEgWdNWHT-dY",
  authDomain: "cyber-rails.firebaseapp.com",
  projectId: "cyber-rails",
  storageBucket: "cyber-rails.firebasestorage.app",
  messagingSenderId: "238993616638",
  appId: "1:238993616638:web:bd6201c677564fb012ffaf",
  measurementId: "G-SMRBHMY83X",
  databaseURL: "https://cyber-rails-default-rtdb.firebaseio.com/",
};

// Created on first use, in the browser only: nothing here may run at module scope on the server.
const app = () => (getApps().length ? getApp() : initializeApp(firebaseConfig));
export const auth = () => getAuth(app());
// Explicit rollback only. A failed Edge request must never turn into a second write.
export const db = () => {
  if (hybridEnabled) throw new Error("Firestore desativado no modo Supabase.");
  return getFirestore(app());
};
export const realtime = () => getDatabase(app());
