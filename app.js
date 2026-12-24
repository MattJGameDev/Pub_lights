import {
  initializeApp, getAuth, signInAnonymously, connectAuthEmulator, getFirestore,
  connectFirestoreEmulator, collection, doc, setDoc, deleteDoc, onSnapshot, serverTimestamp,
} from "./vendor/firebase.js?v=2";
import { firebaseConfig, LIT_MESSAGE, LIGHT_HOURS } from "./config.js";

const $ = (id) => document.getElementById(id);
// `npm test` uses a local copy of Firebase rather than the real one.
const testing = location.hostname === "localhost" && location.search === "?emulator";
const app = initializeApp(testing ? { ...firebaseConfig, projectId: "demo-pub-lights" } : firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
if (testing) {
  connectAuthEmulator(auth, "http://localhost:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "localhost", 8080);
}

let uid;
let people = [];
let online = false;
let renaming = false;
let problem = "";

const me = () => people.find((p) => p.id === uid);
const isLit = (p) => Boolean(p?.litAt) && Date.now() - p.litAt.toMillis() < LIGHT_HOURS * 3600_000;

function render() {
  const lit = people.filter(isLit).length;
  $("status").textContent = problem || (!online ? "Connecting..."
    : lit ? `${lit} at the pub` : "Nobody at the pub yet");

  const sorted = [...people].sort((a, b) => isLit(b) - isLit(a) || a.name.localeCompare(b.name));
  $("people").replaceChildren(...sorted.map((p) => {
    const row = document.createElement("li");
    const light = document.createElement("i");
    const text = document.createElement("span");
    const name = document.createElement("strong");
    light.className = "light";
    light.setAttribute("aria-hidden", "true");
    name.textContent = p.name;
    text.append(name);
    if (isLit(p)) {
      row.className = "lit";
      text.append(` ${LIT_MESSAGE}`);
    }
    row.append(light, text);
    return row;
  }));

  const mine = me();
  // Wait for the server before asking for a name, in case we already have one.
  $("join").hidden = !(renaming || (online && !mine));
  $("mine").hidden = !mine || renaming;
  $("toggle").setAttribute("aria-pressed", String(isLit(mine)));
  $("toggle").textContent = isLit(mine) ? "Turn my light off" : "I'm at the pub";
}

async function save(data) {
  problem = "";
  try {
    await setDoc(doc(db, "people", uid), data);
  } catch (error) {
    console.error(error);
    problem = "That didn't save. Please try again.";
    render();
  }
}

$("toggle").addEventListener("click", () => {
  const mine = me();
  save({ name: mine.name, litAt: isLit(mine) ? null : serverTimestamp() });
});

$("rename").addEventListener("click", () => {
  renaming = true;
  $("name").value = me().name;
  render();
  $("name").focus();
});

$("remove").addEventListener("click", async () => {
  if (!confirm("Remove your name and light from the list?")) return;
  problem = "";
  $("name").value = "";
  try {
    await deleteDoc(doc(db, "people", uid));
  } catch (error) {
    console.error(error);
    problem = "Couldn't remove you. Please try again.";
    render();
  }
});

$("join").addEventListener("submit", (event) => {
  event.preventDefault();
  const name = $("name").value.trim();
  if (!name) return;
  renaming = false;
  save({ name, litAt: me()?.litAt ?? null });
  render();
});

function fail(error) {
  console.error(error);
  problem = "Couldn't connect. Check your signal and reload.";
  render();
}

try {
  uid = (await signInAnonymously(auth)).user.uid;
  onSnapshot(collection(db, "people"), { includeMetadataChanges: true }, (snap) => {
    online = !snap.metadata.fromCache;
    people = snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) }))
      .filter((p) => p.name); // the name can be deleted by hand in the Firebase console
    render();
  }, fail);
  setInterval(render, 30_000); // puts out lights that have timed out
} catch (error) {
  fail(error);
}
