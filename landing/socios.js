/* Planeta Fitness — cuenta del socio: entrar con usuario (celular) y contraseña, ver vencimiento, cambiar contraseña. */
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const L = window.PFAdminLogic;
  const DOMINIO = "socios.planetafitness.app";
  const SDK = "https://www.gstatic.com/firebasejs/10.14.1";
  let auth = null, db = null;

  const normUsuario = (u) => {
    let s = String(u || "").trim().toLowerCase().replace(/\s+/g, "");
    const d = s.replace(/\D/g, "");
    if (d.length >= 10 && /^[\d+\-().]+$/.test(s)) s = d.slice(-10);
    return s;
  };
  const emailDe = (u) => `${normUsuario(u)}@${DOMINIO}`;

  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = src; s.onload = res; s.onerror = () => rej(new Error("No se pudo cargar " + src));
      document.head.appendChild(s);
    });
  }
  let ready = null;
  function init() {
    if (ready) return ready;
    ready = (async () => {
      await loadScript(SDK + "/firebase-app-compat.js");
      await loadScript(SDK + "/firebase-auth-compat.js");
      await loadScript(SDK + "/firebase-firestore-compat.js");
      const c = window.PF_FIREBASE_CONFIG;
      if (!firebase.apps.length) {
        firebase.initializeApp({ apiKey: c.apiKey, authDomain: c.authDomain, projectId: c.projectId, storageBucket: c.storageBucket, messagingSenderId: c.messagingSenderId, appId: c.appId });
      }
      auth = firebase.auth();
      db = firebase.firestore();
      const emu = window.PF_FIREBASE_EMULATOR;
      if (emu) { auth.useEmulator("http://" + emu.host + ":" + emu.authPort, { disableWarnings: true }); db.useEmulator(emu.host, emu.firestorePort); }
      try { await auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL); } catch (e) {}
    })();
    return ready;
  }
  function msg(id, text, ok) {
    const el = $(id);
    if (!el) return;
    el.hidden = !text;
    el.textContent = text || "";
    el.classList.toggle("ok", Boolean(ok));
  }
  function fmtFecha(iso) {
    const d = L.parseISO(iso);
    return d ? d.toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric" }) : "—";
  }
  function show(logged) {
    $("#socio-login").classList.toggle("hidden", logged);
    $("#socio-panel").classList.toggle("hidden", !logged);
    $("#socio-salir").hidden = !logged;
  }

  async function renderCuenta(user) {
    let data = null;
    try {
      const snap = await db.collection("cuentas").doc(user.uid).get();
      data = snap.exists ? snap.data() : null;
    } catch (e) { data = null; }
    if (!data) {
      // No es un socio (por ejemplo, el administrador): no mostramos datos.
      show(false);
      msg("#socio-login-error", "Esta cuenta no es de socio. Si eres administrador, entra por el panel de administración.");
      await auth.signOut();
      return;
    }
    show(true);
    const nombre = data.nombrePila || "";
    $("#socio-hola").textContent = nombre ? `Hola, ${nombre}` : "Hola";
    $("#socio-user").textContent = data.usuario || "—";
    const vence = data.fechaVencimiento || "";
    $("#socio-vence").textContent = vence ? fmtFecha(vence) : "Sin fecha";
    const card = $("#socio-estado-card");
    card.classList.remove("ok", "soon", "missed");
    const txt = $("#socio-estado-txt");
    const ren = $("#socio-renovar");
    if (!vence) {
      txt.textContent = "Pregunta en recepción hasta cuándo tienes membresía.";
      ren.hidden = true;
    } else {
      const n = L.daysUntil(vence);
      if (n < 0) { txt.textContent = `Tu membresía venció hace ${Math.abs(n)} día${Math.abs(n) === 1 ? "" : "s"}.`; card.classList.add("missed"); ren.hidden = false; }
      else if (n <= 5) { txt.textContent = n === 0 ? "Tu membresía vence hoy." : `Tu membresía vence en ${n} día${n === 1 ? "" : "s"}.`; card.classList.add("soon"); ren.hidden = false; }
      else { txt.textContent = "Tu membresía está activa."; card.classList.add("ok"); ren.hidden = true; }
    }
    $("#socio-plan").textContent = data.plan ? `Plan: ${data.plan}` : "";
  }

  function authMsg(err) {
    const c = (err && err.code) || "";
    if (/invalid-credential|wrong-password|user-not-found|invalid-email/.test(c)) return "Usuario o contraseña incorrectos.";
    if (/too-many-requests/.test(c)) return "Demasiados intentos. Espera unos minutos.";
    if (/network/.test(c)) return "Sin conexión. Revisa tu internet.";
    if (/user-disabled/.test(c)) return "Esta cuenta está desactivada. Pregunta en recepción.";
    return "No se pudo entrar. Intenta de nuevo.";
  }

  $("#socio-login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    msg("#socio-login-error", "");
    const u = normUsuario($("#socio-usuario").value);
    const p = $("#socio-clave").value;
    if (!u || !p) return;
    try {
      await init();
      await auth.signInWithEmailAndPassword(emailDe(u), p);
    } catch (err) { msg("#socio-login-error", authMsg(err)); }
  });

  $("#socio-salir").addEventListener("click", async () => {
    try { await auth.signOut(); } catch (e) {}
    $("#socio-login-form").reset();
  });

  $("#socio-clave-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const actual = $("#clave-actual").value;
    const nueva = $("#clave-nueva").value;
    const nueva2 = $("#clave-nueva2").value;
    if (nueva.length < 6) { msg("#socio-clave-msg", "La nueva contraseña debe tener al menos 6 caracteres."); return; }
    if (nueva !== nueva2) { msg("#socio-clave-msg", "Las dos contraseñas nuevas no coinciden."); return; }
    const user = auth.currentUser;
    if (!user) return;
    try {
      const cred = firebase.auth.EmailAuthProvider.credential(user.email, actual);
      await user.reauthenticateWithCredential(cred);
      await user.updatePassword(nueva);
      $("#socio-clave-form").reset();
      msg("#socio-clave-msg", "Contraseña cambiada.", true);
    } catch (err) {
      const c = (err && err.code) || "";
      if (/invalid-credential|wrong-password/.test(c)) msg("#socio-clave-msg", "La contraseña actual no es correcta.");
      else if (/weak-password/.test(c)) msg("#socio-clave-msg", "La nueva contraseña es muy débil.");
      else msg("#socio-clave-msg", "No se pudo cambiar la contraseña. Intenta de nuevo.");
    }
  });

  (async () => {
    try {
      await init();
      auth.onAuthStateChanged((user) => {
        if (!user) { show(false); return; }
        renderCuenta(user);
      });
    } catch (e) {
      msg("#socio-login-error", "No se pudo cargar. Revisa tu conexión.");
    }
  })();
})();
