import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import { getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, sendPasswordResetEmail, signOut } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, onSnapshot, serverTimestamp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const $ = (id) => document.getElementById(id);
const configured = Object.values(firebaseConfig).every(v => typeof v === "string" && v && !/PASTE_|YOUR_/i.test(v));
window.CCFB_STATE = { configured, authenticated: false, syncing: false, email: "" };
let auth = null, db = null, user = null, stopWatch = null, syncReady = false, applyingRemote = false, pendingTimer = null;

function announce() { window.dispatchEvent(new Event("cc:firebase-state")); }
function status(main, info = "") {
  if ($("fb-status")) $("fb-status").textContent = main;
  if ($("fb-info")) $("fb-info").textContent = info;
}
function showSession(on) {
  if ($("fb-auth")) $("fb-auth").style.display = on ? "none" : "block";
  if ($("fb-session")) $("fb-session").style.display = on ? "block" : "none";
  if ($("fb-user-email")) $("fb-user-email").textContent = user?.email || "";
}
function errorText(e) {
  const map = {
    "auth/invalid-email":"Format email tidak valid.",
    "auth/email-already-in-use":"Email sudah terdaftar.",
    "auth/weak-password":"Kata sandi minimal 6 karakter.",
    "auth/invalid-credential":"Email atau kata sandi salah.",
    "auth/user-not-found":"Akun tidak ditemukan.",
    "auth/too-many-requests":"Terlalu banyak percobaan. Coba lagi nanti.",
    "auth/network-request-failed":"Koneksi internet bermasalah.",
    "permission-denied":"Firestore menolak akses. Periksa Firestore Security Rules."
  };
  return map[e?.code] || e?.message || "Terjadi kesalahan Firebase.";
}
function localSave() {
  try { return JSON.parse(localStorage.getItem("cce_save_v2") || "null"); }
  catch { return null; }
}
function playerRef() { return doc(db, "players", user.uid); }
function payload(gameSave) {
  return { uid:user.uid, email:user.email || "", displayName:String(gameSave?.name || "Pemain").slice(0,16), schemaVersion:2, gameSave, updatedAt:serverTimestamp() };
}
function stopSync() { if (stopWatch) stopWatch(); stopWatch=null; syncReady=false; window.CCFB_STATE.syncing=false; }
function startSync() {
  stopSync();
  stopWatch = onSnapshot(playerRef(), snap => {
    if (!snap.exists()) return;
    const cloud = snap.data()?.gameSave;
    if (cloud && !applyingRemote && typeof window.CC_APPLY_SAVE === "function") {
      applyingRemote = true;
      try { window.CC_APPLY_SAVE(cloud); } finally { setTimeout(() => { applyingRemote=false; }, 0); }
    }
    syncReady = true;
    window.CCFB_STATE.syncing = true;
    if ($("fb-sync")) $("fb-sync").textContent = "Aktif · tersinkron";
    announce();
  }, e => {
    syncReady=false; window.CCFB_STATE.syncing=false;
    if ($("fb-sync")) $("fb-sync").textContent = errorText(e);
    status("Gagal sinkron", errorText(e)); announce();
  });
}
async function uploadLocal() {
  const data=localSave();
  if (!data) throw new Error("Save lokal tidak ditemukan.");
  await setDoc(playerRef(), payload(data), {merge:true});
  startSync();
  status("Save lokal diunggah", "Cadangan lokal tetap disimpan di perangkat ini.");
  if ($("fb-sync")) $("fb-sync").textContent="Aktif · tersinkron";
  announce();
}
async function downloadCloud() {
  const snap=await getDoc(playerRef());
  const data=snap.data()?.gameSave;
  if (!snap.exists() || !data) throw new Error("Save cloud belum tersedia.");
  applyingRemote=true;
  try { window.CC_APPLY_SAVE(data); } finally { setTimeout(()=>{applyingRemote=false;},0); }
  startSync();
  status("Save cloud diterapkan", "Save lokal sebelumnya tetap ada di cadangan browser hanya jika diekspor terlebih dahulu.");
  announce();
}
async function initAccount(u) {
  stopSync(); user=u;
  window.CCFB_STATE.authenticated=!!u;
  window.CCFB_STATE.email=u?.email || "";
  showSession(!!u);
  if (!u) {
    status(configured ? "Belum masuk" : "Firebase belum dikonfigurasi", configured ? "Masuk atau daftar untuk mengaktifkan cloud save." : "Isi firebase-config.js dan aktifkan Email/Password serta Firestore di Firebase Console.");
    announce(); return;
  }
  status("Memeriksa save cloud…", "Akun: "+(u.email||u.uid));
  try {
    const snap=await getDoc(playerRef());
    if (!snap.exists()) {
      const data=localSave() || {};
      await setDoc(playerRef(), payload(data));
      startSync();
      status("Akun Firebase aktif", "Save lokal pertama berhasil disalin ke Firestore. Save lokal tetap dipertahankan.");
    } else {
      status("Save cloud ditemukan", "Pilih sumber data sebelum sinkronisasi agar progres lama tidak tertimpa.");
      if ($("fb-sync")) $("fb-sync").textContent="Menunggu pilihan sumber save";
    }
  } catch(e) { status("Firebase error", errorText(e)); }
  announce();
}

if (!configured) {
  status("Firebase belum dikonfigurasi", "Isi firebase-config.js dengan konfigurasi Web App Firebase milikmu.");
  announce();
} else {
  try {
    const app=initializeApp(firebaseConfig);
    auth=getAuth(app); db=getFirestore(app);
    onAuthStateChanged(auth, u => initAccount(u).catch(e=>status("Firebase error",errorText(e))));
    status("Firebase siap", "Belum masuk ke akun.");
  } catch(e) { status("Firebase gagal dimulai", errorText(e)); }
}

document.addEventListener("click", async e => {
  const b=e.target.closest("[data-a]");
  const action=b?.dataset.a;
  if (!action?.startsWith("fb-")) return;
  e.preventDefault();
  try {
    if (!configured || !auth) throw new Error("Firebase belum dikonfigurasi. Isi firebase-config.js terlebih dahulu.");
    const email=$("fb-email")?.value.trim() || "";
    const password=$("fb-password")?.value || "";
    if (action==="fb-register") {
      if(password.length<6) throw new Error("Kata sandi minimal 6 karakter.");
      await createUserWithEmailAndPassword(auth,email,password);
    } else if (action==="fb-login") {
      await signInWithEmailAndPassword(auth,email,password);
    } else if (action==="fb-reset") {
      if(!email) throw new Error("Isi email terlebih dahulu.");
      await sendPasswordResetEmail(auth,email);
      status("Tautan reset dikirim", "Periksa kotak masuk email kamu.");
    } else if (action==="fb-logout") {
      stopSync(); await signOut(auth);
    } else if (action==="fb-upload") {
      if(!user) throw new Error("Masuk terlebih dahulu.");
      if(!confirm("Unggah save dari perangkat ini dan ganti save cloud? Save cloud lama akan ditimpa.")) return;
      await uploadLocal();
    } else if (action==="fb-download") {
      if(!user) throw new Error("Masuk terlebih dahulu.");
      if(!confirm("Gunakan save cloud? Save aktif di perangkat ini akan diganti. Pastikan sudah mengekspor save lokal jika ingin menyimpannya.")) return;
      await downloadCloud();
    }
  } catch(err) { status("Tidak berhasil", errorText(err)); }
});

window.addEventListener("cc:save", e => {
  if (!user || !syncReady || applyingRemote || !e.detail?.save) return;
  clearTimeout(pendingTimer);
  pendingTimer=setTimeout(async()=>{
    try { await setDoc(playerRef(), payload(e.detail.save), {merge:true}); }
    catch(err) { if($("fb-sync")) $("fb-sync").textContent="Gagal: "+errorText(err); }
  },1200);
});
