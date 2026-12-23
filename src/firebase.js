// Bundled into vendor/firebase.js by `npm run vendor`.
export { initializeApp } from "firebase/app";
export { getAuth, signInAnonymously, connectAuthEmulator } from "firebase/auth";
export {
  getFirestore, connectFirestoreEmulator, collection, doc, setDoc, deleteDoc,
  onSnapshot, serverTimestamp,
} from "firebase/firestore";
