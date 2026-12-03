/* Planeta Fitness — config de Firebase.
   Déjala vacía para que la página funcione solo con localStorage.
   Cuando Santiago cree el proyecto, pega aquí apiKey, authDomain, projectId,
   storageBucket, messagingSenderId, appId y vapidKey. */
window.PF_FIREBASE_CONFIG = {
  apiKey: "",
  authDomain: "",
  projectId: "",
  storageBucket: "",
  messagingSenderId: "",
  appId: "",
  vapidKey: ""
};

window.PF_firebaseEnabled = function () {
  const c = window.PF_FIREBASE_CONFIG || {};
  return Boolean(c.apiKey && c.projectId && c.appId);
};
