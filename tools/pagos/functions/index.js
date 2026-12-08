/* Cloud Functions PREPARADAS (no desplegadas). Requieren el plan Blaze del proyecto.
   Envía el correo de confirmación por Brevo cuando un código de pago pasa a «verificado».
   La clave vive en Secret Manager:  firebase functions:secrets:set BREVO_API_KEY
   Despliegue (cuando Santiago active Blaze):  cd tools/functions && npm i && firebase deploy --only functions */
const { onDocumentUpdated } = require("firebase-functions/v2/firestore");
const { defineSecret, defineString } = require("firebase-functions/params");
const admin = require("firebase-admin");
admin.initializeApp();
const BREVO_API_KEY = defineSecret("BREVO_API_KEY");
const REMITENTE = defineString("BREVO_REMITENTE", { default: "" });

exports.confirmarPago = onDocumentUpdated({ document: "codigosPago/{code}", secrets: [BREVO_API_KEY], region: "us-central1" }, async (ev) => {
  const antes = ev.data.before.data(), c = ev.data.after.data();
  if (antes.estado === "verificado" || c.estado !== "verificado" || c.correoEstado) return;
  const db = admin.firestore();
  let correo = "";
  if (c.uid) correo = ((await db.doc(`perfiles/${c.uid}`).get()).data() || {}).correoAvisos || "";
  if (!correo && c.miembroId) correo = ((await db.doc(`miembros/${c.miembroId}`).get()).data() || {}).correo || "";
  if (!correo || !REMITENTE.value()) { await ev.data.after.ref.update({ correoEstado: correo ? "sin-remitente" : "sin-correo" }); return; }
  const cop = (n) => "$ " + Number(n || 0).toLocaleString("es-CO");
  const r = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": BREVO_API_KEY.value(), "Content-Type": "application/json" },
    body: JSON.stringify({
      sender: { email: REMITENTE.value(), name: "Gym Planeta Fitness Ibagué" },
      to: [{ email: correo, name: c.nombre || "" }],
      subject: `Pago confirmado ${c.codigo} · Planeta Fitness`,
      htmlContent: `<p>Hola ${c.nombre || ""},</p><p>Tu pago <b>${c.codigo}</b> (${c.concepto || ""}) por <b>${cop(c.monto)}</b> quedó verificado.${c.vence ? " Membresía hasta " + c.vence + "." : ""}</p>`
    })
  });
  await ev.data.after.ref.update({ correoEstado: r.ok ? "enviado" : "error-" + r.status, correoEnviadoEn: admin.firestore.FieldValue.serverTimestamp() });
});
