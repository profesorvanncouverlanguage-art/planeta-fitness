# Firebase para Planeta Fitness — guía para Santiago

La landing ya funciona sin cuentas: racha, nombre, series e historial local van en `localStorage`. El código de nube está listo detrás de una `firebaseConfig` vacía. Mientras esa config no tenga `apiKey` y `projectId`, no se carga el SDK, y el login y el ranking permanecen ocultos.

## Qué cubre el plan gratuito Spark

Fuentes oficiales (consultadas el 2 de diciembre de 2026):

- Precios: https://firebase.google.com/pricing
- Planes Spark y Blaze: https://firebase.google.com/docs/projects/billing/firebase-pricing-plans
- Cuotas de Firestore: https://firebase.google.com/docs/firestore/quotas
- Límites de Authentication: https://firebase.google.com/docs/auth/limits
- Authentication con Identity Platform: https://firebase.google.com/docs/auth
- Cuotas de FCM: https://firebase.google.com/docs/cloud-messaging/throttling-and-quotas
- Cloud Functions exige Blaze: https://firebase.google.com/docs/functions/faq-and-troubleshooting
- Funciones programadas: https://firebase.google.com/docs/functions/schedule-functions

En Spark, sin tarjeta:

- **Authentication.** Los métodos “otros” (correo y contraseña, Google y demás redes, anónimo) están incluidos en el plan sin costo. El auth por teléfono (SMS) no aplica en Spark; pasa a Blaze y se cobra por SMS. Si se actualiza a Identity Platform, Spark queda limitado a 3.000 usuarios activos al día (2 si es SAML/OIDC). El correo de restablecimiento de contraseña en Spark tiene cupo de 150 correos al día.
- **Cloud Firestore.** 1 GiB de almacenamiento, 50.000 lecturas/día, 20.000 escrituras/día, 20.000 borrados/día y 10 GiB de salida al mes. Una sola base gratuita por proyecto. Es suficiente para racha, perfil y un ranking chico.
- **Cloud Messaging (FCM).** Es un producto sin costo en Spark y en Blaze. El envío al dispositivo es gratis; lo que no es gratis es el *disparador* automático (ver abajo). Cupo por defecto: 600.000 mensajes por minuto.

## Recordatorios «te toca hoy»: el hueco del plan gratis

FCM entrega el aviso, pero alguien tiene que decir «envía esto a las 6 a. m.». Las **Cloud Functions programadas** (`onSchedule`) usan Cloud Scheduler y **exigen el plan Blaze**, con una cuenta de facturación y tarjeta. Lo dice la documentación de Functions: el proyecto debe estar en Blaze para desplegar funciones. Blaze sigue incluyendo un cupo mensual sin costo de invocaciones, pero hay que vincular una tarjeta.

Alternativa sin pasar a Blaze: un **cron de GitHub Actions** (gratis en repositorios públicos, con los minutos del plan en los privados) que una o dos veces al día llame a la [API HTTP v1 de FCM](https://firebase.google.com/docs/cloud-messaging/migrate-v1) con una cuenta de servicio. El flujo sería: leer en Firestore quién pidió recordatorios y tiene token, y mandar «{nombre}, hoy te toca {foco}». Hay que guardar el JSON de la cuenta de servicio como secreto del repositorio, nunca en el código público.

## iPhone y notificaciones web

En iPhone y iPad, las notificaciones web solo funcionan a partir de **iOS / iPadOS 16.4**, y únicamente si la persona **agrega la página a la pantalla de inicio**. Lo documenta WebKit: [Web Push for Web Apps on iOS and iPadOS](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/) y Apple: [Sending web push notifications in web apps and browsers](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers). Hace falta un manifiesto con `display: "standalone"` (ya está en `manifest.webmanifest`). En Safari, sin el ícono en inicio, el permiso de push no está disponible. En Android y escritorio, el navegador puede pedirlo sin ese paso.

## Qué tiene que hacer Santiago (o lo que haríamos en el navegador con su sesión de Google)

1. Entrar a [https://console.firebase.google.com](https://console.firebase.google.com) con su cuenta de Google.
2. Crear un proyecto, por ejemplo `planeta-fitness-ibague`. Google Analytics es opcional.
3. Dejar el proyecto en el **plan Spark**. No hace falta tarjeta para cuentas, racha, historial ni ranking.
4. Añadir una app web (`</>`), con el apodo Planeta Fitness, y copiar el objeto `firebaseConfig` (`apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`).
5. En Authentication → Sign-in method, activar **Google** y, si quiere, **Correo/contraseña**. Añadir como dominio autorizado `profesorvanncouverlanguage-art.github.io`.
6. En Firestore, crear la base en modo producción (región cercana, por ejemplo `southamerica-east1` o `us-central1`) y pegar las reglas de `site/firestore.rules`. Crear no hace falta a mano las colecciones `users` y `ranking`: salen al primer inicio de sesión.
7. En Configuración del proyecto → Cloud Messaging → Certificados de Web Push, generar un par de claves y copiar la **clave de pares (VAPID)**.
8. Entregar estos datos (se pegan en `firebase-config.js` y en `firebase-messaging-sw.js`):
   - el objeto `firebaseConfig` completo
   - la clave VAPID
9. Si más adelante quiere los recordatorios «te toca hoy» sin Blaze: crear en Google Cloud una cuenta de servicio con permiso para FCM, descargar el JSON y guardarlo como secreto de GitHub. Si prefiere Functions programadas, pasar a Blaze (tarjeta) y avisar.

Con eso se puede activar login, sincronizar racha y nombre, mostrar el ranking (nombre visible, racha y series; nunca el correo) y, cuando exista un disparador, los avisos.
