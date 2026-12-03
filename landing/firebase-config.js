/* Planeta Fitness — configuración de Firebase (proyecto planeta-fitness-ibague).
   Pega aquí, entre las comillas, los valores de Configuración del proyecto →
   Tus apps → SDK. Si dejas apiKey, projectId y appId vacíos, el sitio vuelve solo
   al modo local (localStorage) y el panel usa el acceso de admin-config.js.
   Estos valores NO son secretos: la seguridad la dan las reglas de Firestore. */
window.PF_FIREBASE_CONFIG = {
  apiKey: "AIzaSyB6QMs51oWQdWUbHadSysQ3PGNpO6-ks8k",
  authDomain: "planeta-fitness-ibague.firebaseapp.com",
  projectId: "planeta-fitness-ibague",
  storageBucket: "planeta-fitness-ibague.firebasestorage.app",
  messagingSenderId: "113178735083",
  appId: "1:113178735083:web:eb492d64e1aab5e451a9ae",
  vapidKey: "BFv7YILWbh1f9dtCHXRPNymT4vVm4M38quFvOQAMfE3YnafybO8vzlqPR0fjSchVrtSnV4mOJNOr5MpETkgH_0k"
};

window.PF_firebaseEnabled = function () {
  const c = window.PF_FIREBASE_CONFIG || {};
  return Boolean(c.apiKey && c.projectId && c.appId);
};
