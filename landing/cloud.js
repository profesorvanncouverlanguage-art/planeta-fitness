/* Capa de nube modular. Si firebaseConfig está vacía, no carga el SDK,
   oculta login y ranking, y todo sigue en localStorage. */
(function () {
  const enabled = typeof window.PF_firebaseEnabled === "function" && window.PF_firebaseEnabled();
  document.documentElement.classList.toggle("pf-cloud", enabled);
  document.querySelectorAll("[data-cloud]").forEach((el) => {
    el.hidden = !enabled;
  });
  window.PFCloud = {
    enabled,
    async ready() { return null; },
    async signIn() { return null; },
    async signOut() {},
    async syncProfile() {},
    async syncRacha() {},
    async loadRanking() { return []; },
    async getVencimiento() { return null; }
  };
  if (!enabled) return;

  /* Se activa solo cuando hay proyecto configurado. */
  const conf = window.PF_FIREBASE_CONFIG;
  const sdk = "https://www.gstatic.com/firebasejs/10.14.1";
  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = src;
      s.onload = res;
      s.onerror = () => rej(new Error("No se pudo cargar " + src));
      document.head.appendChild(s);
    });
  }
  let app, auth, db, messaging, initPromise;
  async function init() {
    if (initPromise) return initPromise;
    initPromise = (async () => {
      await loadScript(sdk + "/firebase-app-compat.js");
      await loadScript(sdk + "/firebase-auth-compat.js");
      await loadScript(sdk + "/firebase-firestore-compat.js");
      await loadScript(sdk + "/firebase-messaging-compat.js");
      app = firebase.initializeApp({
        apiKey: conf.apiKey,
        authDomain: conf.authDomain,
        projectId: conf.projectId,
        storageBucket: conf.storageBucket,
        messagingSenderId: conf.messagingSenderId,
        appId: conf.appId
      });
      auth = firebase.auth();
      db = firebase.firestore();
      const emu = window.PF_FIREBASE_EMULATOR; /* solo pruebas */
      if (emu) {
        auth.useEmulator("http://" + emu.host + ":" + emu.authPort, { disableWarnings: true });
        db.useEmulator(emu.host, emu.firestorePort);
      }
      try { messaging = firebase.messaging(); } catch (e) { messaging = null; }
      auth.onAuthStateChanged((user) => {
        document.dispatchEvent(new CustomEvent("pf:auth", { detail: { user } }));
        if (user) {
          window.PFCloud.syncProfile();
          window.PFCloud.syncRacha();
        }
      });
      return { app, auth, db, messaging };
    })();
    return initPromise;
  }
  window.PFCloud.ready = init;
  window.PFCloud.signIn = async function () {
    const { auth } = await init();
    const provider = new firebase.auth.GoogleAuthProvider();
    return auth.signInWithPopup(provider);
  };
  window.PFCloud.signOut = async function () {
    const { auth } = await init();
    return auth.signOut();
  };
  window.PFCloud.syncProfile = async function () {
    const { auth, db } = await init();
    const user = auth.currentUser;
    if (!user) return;
    const perfil = window.PFPerfil && window.PFPerfil.get && window.PFPerfil.get();
    const payload = {
      displayName: (perfil && perfil.nombre) || user.displayName || "Atleta",
      style: (perfil && perfil.style) || "intenso",
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    };
    await db.collection("users").doc(user.uid).set(payload, { merge: true });
  };
  window.PFCloud.syncRacha = async function () {
    const { auth, db } = await init();
    const user = auth.currentUser;
    if (!user || !window.PFRacha) return;
    const snap = window.PFRacha.snapshot();
    const perfil = window.PFPerfil && window.PFPerfil.get && window.PFPerfil.get();
    const publicRank = {
      uid: user.uid,
      displayName: (perfil && perfil.nombre) || user.displayName || "Atleta",
      streak: snap.streak || 0,
      sets: snap.sets || 0,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    };
    /* El ranking público nunca incluye email. */
    await db.collection("users").doc(user.uid).set({
      days: snap.days || {},
      badges: snap.badges || [],
      longest: snap.longest || 0,
      sets: snap.sets || 0
    }, { merge: true });
    await db.collection("ranking").doc(user.uid).set(publicRank, { merge: true });
  };
  window.PFCloud.loadRanking = async function () {
    const { db } = await init();
    const qs = await db.collection("ranking").orderBy("streak", "desc").limit(20).get();
    return qs.docs.map((d) => d.data());
  };
  /* Consulta pública mínima: vencimientos/{hash del teléfono} con solo nombre de pila y fecha. */
  window.PFCloud.getVencimiento = async function (telefono) {
    const { db } = await init();
    const L = window.PFAdminLogic;
    if (!L || !L.telValido(telefono)) return null;
    const snap = await db.collection("vencimientos").doc(await L.hashTel(telefono)).get();
    return snap.exists ? snap.data() : null;
  };
  window.PFCloud.requestNotifications = async function () {
    const { messaging } = await init();
    if (!messaging || !conf.vapidKey) return null;
    const perm = await Notification.requestPermission();
    if (perm !== "granted") return null;
    const token = await messaging.getToken({ vapidKey: conf.vapidKey });
    const { auth, db } = await init();
    if (auth.currentUser && token) {
      await db.collection("users").doc(auth.currentUser.uid).set({
        fcmToken: token,
        fcmUpdatedAt: firebase.firestore.FieldValue.serverTimestamp()
      }, { merge: true });
    }
    return token;
  };
  /* El SDK se carga solo cuando hace falta (consulta de vencimiento, login), no al abrir la página. */
})();
