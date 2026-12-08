# Firebase para Planeta Fitness — estado y pasos para Santiago

Proyecto Firebase: **planeta-fitness-ibague** (Firestore `(default)` en `southamerica-east1`, modo producción; Authentication con correo y contraseña).

## Dónde está la configuración

Un solo archivo: **`landing/firebase-config.js`**. Ahí van, entre comillas, `apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId` y `vapidKey` (ya están los del proyecto). Los mismos seis primeros valores están repetidos en `landing/firebase-messaging-sw.js` (service worker de notificaciones).

- Si `apiKey`, `projectId` y `appId` quedan vacíos, todo vuelve solo al **modo local** (localStorage, acceso de `admin-config.js`). Nada se rompe.
- Esos valores no son secretos; quien protege los datos son las reglas de Firestore (abajo).
- Mientras no exista el primer admin, el panel se puede abrir en modo local con `admin.html?modo=local`.

## Pasos en la consola (en este orden)

1. **Publicar las reglas.** Console → Firestore Database → pestaña **Reglas** → borrar todo, pegar el texto de la sección «Reglas» de más abajo (o el archivo `landing/firestore.rules`) → **Publicar**.
2. **Crear el usuario admin.** Console → Authentication → Users → **Add user** → correo y contraseña (mínimo 6 caracteres) → Add. Copia el **User UID** de esa fila.
3. **Registrarlo como admin.** Console → Firestore Database → Datos → **Iniciar colección** → ID de colección `admins` → ID de documento = el **User UID** copiado → añade el campo `activo` (boolean) = `true` → Guardar. (El valor del campo no importa; cuenta que el documento exista.)
4. Abrir `https://planeta-fitness-ibague.web.app/landing/admin.html` (también sirve `https://profesorvanncouverlanguage-art.github.io/planeta-fitness/landing/admin.html`; GitHub Pages se mantiene para los QR ya impresos), entrar con ese correo y contraseña.
5. En el panel: **Ajustes** (días de alerta, mes calendario o N días, valor mensual por defecto) → Guardar. Si en este navegador había socios en modo local, aparece **«Importar a Firestore los socios guardados en este navegador»** (se hace una vez; es idempotente y omite la demostración).
6. Más admins: repetir los pasos 2 y 3 para cada persona.

Dominios autorizados en Authentication → Settings → Authorized domains: `planeta-fitness-ibague.web.app`, `planeta-fitness-ibague.firebaseapp.com` (los añade el propio Firebase) y `profesorvanncouverlanguage-art.github.io` (ya estaba).

## Modelo de datos (Firestore)

- `miembros/{id}`: `nombre`, `telefono`, `correo`, `plan`, `valorMensual`, `fechaInicio`, `fechaVencimiento` (AAAA-MM-DD), `estadoPago` (`al-dia` | `por-vencer` | `vencido`; el panel siempre lo **calcula** al mostrar y lo deja guardado al crear, editar o registrar un pago), `notas`, `creadoEn`, `actualizadoEn`.
- `pagos/{id}`: `miembroId`, `nombreMiembro`, `monto`, `fecha`, `metodo`, `extendioVencimiento`, `registradoPor` (correo del admin), `creadoEn`. Al eliminar un socio sus pagos se conservan (registro contable).
- `config/general`: `diasAlertaVencimiento` (5), `modoMes` (`calendario` = mismo día del mes siguiente, o `dias`), `duracionMesDias` (30, solo con `modoMes: dias`), `valorMensualPorDefecto`. Por defecto el panel usa **mes calendario**, como hasta ahora; si Santiago quiere «30 días fijos» se cambia en Ajustes.
- `admins/{uid}`: solo para dar permisos; únicamente se crea a mano en la consola.
- `vencimientos/{hash}`: consulta pública mínima de la landing. `hash` = SHA-256 de `pf-ibague-v1:` + los últimos 10 dígitos del teléfono. Contiene solo `nombrePila`, `fechaVencimiento` y `actualizadoEn`. El panel lo crea, actualiza y borra solo cuando se guarda un socio, se registra un pago o se elimina.

Tiempo real: el panel usa `onSnapshot` sobre `miembros`, `pagos` y `config/general`; los totales y alertas se recalculan en cada cambio.

### Privacidad de `vencimientos`
Cualquiera puede **leer un documento si conoce su id** (no se puede listar la colección). Como el id sale del teléfono, alguien que pruebe números podría averiguar el nombre de pila y la fecha de vencimiento de un socio; no hay teléfono, correo, apellido, plan ni montos. Si eso se considera mucho, basta con vaciar el campo teléfono en el socio (o no usar la consulta): la landing sigue funcionando con la fecha local.

## Landing

El aviso de mensualidad sigue guardándose en el aparato de cada socio. Con Firebase activo aparece, dentro de ese mismo formulario, un campo opcional **Teléfono** y el botón **Consultar mi vencimiento**: trae el nombre de pila y la fecha desde `vencimientos`. El SDK de Firebase solo se descarga cuando se usa esa consulta.

La tarjeta «Entrar y ranking» (Google) sigue oculta porque el proveedor Google no está activado. Para usarla: activar Google en Authentication → Sign-in method y cambiar `data-cloud-social` por `data-cloud` en esa tarjeta (en `build_html.py`).

## Reglas (`firestore.rules`)

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function signedIn() {
      return request.auth != null;
    }
    function isOwner(uid) {
      return signedIn() && request.auth.uid == uid;
    }
    function noEmail(data) {
      return !data.keys().hasAny(['email', 'mail', 'correo']);
    }
    /* Administrador = existe el documento admins/{uid}. Ese documento solo se
       crea a mano desde la consola de Firebase (las reglas no dejan escribirlo). */
    function isAdmin() {
      return signedIn()
        && exists(/databases/$(database)/documents/admins/$(request.auth.uid));
    }

    /* ---------- Panel de administración ---------- */

    /* Cada usuario puede comprobar si su propio uid está en admins. Nadie escribe aquí. */
    match /admins/{uid} {
      allow get: if isOwner(uid);
      allow list, write: if false;
    }

    match /miembros/{id} {
      allow read, write: if isAdmin();
    }

    match /pagos/{id} {
      allow read, write: if isAdmin();
    }

    match /config/{doc} {
      allow read, write: if isAdmin();
    }

    /* Consulta pública mínima desde la landing. El id es el hash del teléfono.
       Solo se puede leer UN documento si se conoce su id (get); no se puede listar.
       Contiene únicamente nombre de pila y fecha de vencimiento. */
    match /vencimientos/{hash} {
      allow get: if true;
      allow list: if false;
      allow create, update: if isAdmin()
        && request.resource.data.keys().hasOnly(['nombrePila', 'fechaVencimiento', 'actualizadoEn'])
        && request.resource.data.nombrePila is string
        && request.resource.data.nombrePila.size() <= 24
        && request.resource.data.fechaVencimiento is string
        && request.resource.data.fechaVencimiento.size() == 10;
      allow delete: if isAdmin();
    }

    /* ---------- Landing: racha y ranking (ya existentes) ---------- */

    /* Cada usuario solo lee y escribe su documento. Sin email. */
    match /users/{uid} {
      allow read: if isOwner(uid);
      allow create, update: if isOwner(uid) && noEmail(request.resource.data);
      allow delete: if isOwner(uid);
    }

    /* Ranking público, de solo lectura, sin email.
       El dueño puede publicar únicamente campos seguros. */
    match /ranking/{uid} {
      allow read: if true;
      allow create, update: if isOwner(uid)
        && noEmail(request.resource.data)
        && request.resource.data.keys().hasOnly([
          'uid', 'displayName', 'streak', 'sets', 'updatedAt'
        ])
        && request.resource.data.uid == request.auth.uid
        && request.resource.data.displayName is string
        && request.resource.data.displayName.size() <= 40
        && request.resource.data.streak is int
        && request.resource.data.sets is int;
      allow delete: if isOwner(uid);
    }
  }
}
```

## Pruebas hechas

`tools/firebase-tests/` contiene las pruebas con el emulador de Firestore y Auth: 24 casos de reglas (admin sí; otro usuario y anónimo no; `vencimientos` solo `get`; campos extra rechazados) y un recorrido de extremo a extremo del panel y la landing (login, CRUD, pagos, ajustes, tiempo real, migración, consulta por teléfono, modo local sin config). Requieren Java 21+ y `npm i firebase-tools @firebase/rules-unit-testing firebase`.

## Anexo · Qué cubre el plan gratuito Spark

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


## Cuentas de socios (usuario y contraseña) — dic 2026

**Esquema elegido: Firebase Auth con correo y contraseña, pero el socio nunca ve un correo.**
- **Usuario** = su celular (10 dígitos). Si el socio no tiene celular en el Excel, o su celular lo comparte otra persona, el usuario es `nombre.apellido` (por ejemplo `carolina.paisa`).
- Por dentro, ese usuario se convierte en el correo `usuario@socios.planetafitness.app` (un dominio que no recibe correo). Así Firebase Auth guarda la contraseña de forma segura y el socio solo escribe su usuario.
- **Contraseña inicial**: 8 caracteres al azar (letras minúsculas y números, sin caracteres que se confundan como l/1/o/0). Cada socio puede cambiarla en `socios.html` → «Cambiar contraseña» (pide la actual).
- No hay contraseñas en texto plano en Firestore ni en el repositorio. La lista para entregar está solo en el box: `/workspace/planeta-audit/credenciales-miembros.csv` (permisos 600).

**Páginas**
- `socios.html`: entrar, ver hasta cuándo tiene membresía (al día / por vencer / vencida) y cambiar la contraseña. Enlace «Mi cuenta» en el pie de la landing.

**Colecciones nuevas**
- `cuentas/{uid}`: `usuario`, `miembroId`, `nombrePila`, `fechaVencimiento`, `plan`. El socio solo puede leer la suya; el admin lee y escribe.
- `reseteos/{uid}`: solicitudes de restablecimiento hechas desde el panel (botón «Clave» en cada socio). Guarda la contraseña nueva **cifrada** (RSA-OAEP, llave pública en `admin.js`). La llave privada está solo en el box (`/workspace/planeta-audit/claves/reset-private.pem`).
- `miembros/{id}` suma `usuario` y `authUid`.

**Restablecer la contraseña de un socio (admin)**
1. En el panel, botón **Clave** → se genera una contraseña temporal → **Guardar solicitud**.
2. Como el proyecto no tiene Cloud Functions (facturación desactivada), la solicitud se aplica desde el box con la sesión de Firebase CLI:
   `python3 /workspace/plan-planeta-fitness/tools/procesar-reseteos.py`
   El script descifra, cambia la contraseña en Firebase Auth y marca la solicitud como `aplicado`.
3. Hasta que se procese, sigue sirviendo la contraseña anterior.

**Medios de pago**
El panel tiene la tarjeta «Medios de pago» con el QR Bre-B de Bancolombia (llave `@gymplanetafitnes`) y la lista QR, Efectivo, Nequi, Bancolombia y DaviPlata. El selector de «Registrar pago» incluye QR y Bancolombia. Los pagos importados del Excel quedaron con método «No indicado» porque la hoja no dice cómo pagó cada persona.

**Importación del Excel de mensualidades (nov 2025 – oct 2026)**
- 2.768 filas → 1.030 socios (se unieron variantes de nombre cuando el celular coincidía) y 2.697 pagos (se quitaron 31 filas repetidas con la misma fecha y 40 filas sin valor, que eran continuaciones de planes prepagados).
- Vencimiento = fecha de pago + duración del plan (1 mes calendario; 15 días; 1 semana; 2 meses; 3 meses; 1 año; o «hasta <mes>» cuando el nombre lo dice). Si renueva antes de vencer (hasta 45 días antes), se suma desde el vencimiento anterior.
- IDs deterministas (`xl-…`, `xp-…`) y escritura solo si no existe: volver a importar no duplica ni pisa datos.

## Perfil del socio, fotos de progreso, pagos con código y tienda — dic 2026 (versión 20261207a)

### Por qué no se usa Firebase Storage
El proyecto está en el plan Spark sin facturación: la API de Storage está deshabilitada y los buckets nuevos exigen Blaze.
Por eso las imágenes (fotos de progreso, comprobantes, fotos de productos) se comprimen en el navegador (`img-tools.js`, WebP o JPEG) y se guardan como data URL en Firestore:
miniatura ≤ 80 KB en un documento y versión HD ≤ 560 KB en otro. Si algún día se pasa a Blaze, se pueden migrar a Storage.

### Colecciones nuevas
| Ruta | Quién lee | Quién escribe |
|---|---|---|
| `perfiles/{uid}` (`correoAvisos`) | el socio dueño y el admin | el socio dueño |
| `perfiles/{uid}/medidas/{id}` (fecha, peso, estatura) | dueño y admin | dueño (y admin) |
| `perfiles/{uid}/fotos/{id}` (miniatura) y `fotosHD/{id}` | dueño y admin | dueño |
| `codigosPago/{PF-XXXX}` | dueño y admin | socio crea (monto exacto de su mensualidad, validado contra `cuentas.valorMensual`) y solo puede marcar comprobante o anular mientras está pendiente y < 48 h; el admin aprueba/rechaza |
| `comprobantes/{PF-XXXX}` | dueño y admin | dueño, mientras el código está pendiente |
| `pedidos/{id}` | dueño y admin | socio crea junto con su código (validación cruzada con `getAfter`); el admin marca pagado/entregado |
| `productos/{id}` | público | solo admin (CRUD en admin.html) |
| `ajustesPublicos/pagos` | público | solo admin (llave Bre-B, Nequi, Bancolombia, DaviPlata, WhatsApp, QR) |

### Flujo de pago con código (mensualidad o pedido de la tienda)
1. El socio pulsa «Pagar mensualidad» o «Pagar pedido». Se crea `codigosPago/PF-XXXX` con el monto exacto y estado `pendiente` (la mensualidad reutiliza un código pendiente vigente).
2. La pantalla muestra el QR Bre-B del gym, el monto, el código (con botón copiar) y los demás medios configurados. Pide escribir el código en la descripción de la transferencia y subir la foto del comprobante.
3. En admin.html, «Por verificar» lista los códigos pendientes con su comprobante. Un clic en «Aprobar»: marca `verificado`, crea el pago en `pagos`, y si es mensualidad extiende el vencimiento (miembros, vencimientos y cuentas); si es pedido lo marca pagado y descuenta stock.
4. Los códigos pendientes con más de 48 h pasan a `expirado` (las reglas ya no dejan subir comprobante) y su pedido a `anulado`.

### Nequi y el QR con monto exacto
- Nequi solo genera QR dinámicos con monto vía la API comercial (Nequi Negocios / Conecta, servicio `generatecodeqr`): exige contrato, certificación, credenciales de cliente y un servidor propio. No es viable hoy.
- El QR Bre-B del gym es interoperable: se puede escanear desde Nequi, Bancolombia, DaviPlata y otros bancos. La app muestra el monto y el código bien visibles junto al QR.
- Hay una opción EXPERIMENTAL, apagada por defecto («QR con monto» en Medios de pago): inserta el monto (tag 54) en el QR Bre-B y recalcula el CRC. Como el QR trae un hash de seguridad de Redeban, algunos bancos podrían rechazarlo. Probar con un pago real pequeño antes de activarla.
- Los números de Nequi, Bancolombia y DaviPlata se ponen en admin.html → Medios de pago. Quedaron vacíos a propósito: no se inventaron.

### Brevo (solo correo de confirmación al cliente)
- Brevo NO lee pagos; solo envía el correo «tu pago fue confirmado».
- La clave va como secreto, nunca en el código del cliente:
  - Hoy (Spark): archivo `/workspace/planeta-audit/secretos/brevo.env` en el box, con `BREVO_API_KEY`, `BREVO_REMITENTE` (remitente verificado en Brevo) y `BREVO_REMITENTE_NOMBRE`. Se envía con `tools/enviar-confirmaciones.py --enviar` (sin `--enviar` es simulación).
  - Con Blaze: `firebase functions:secrets:set BREVO_API_KEY` y desplegar `tools/functions` (función `confirmarPago`, preparada y no desplegada).
- El correo del socio sale de `perfiles/{uid}.correoAvisos` (lo escribe el socio en su panel) o de `miembros.correo`.

### Validación automática por correo (preparada, NO activada)
`tools/validar-pagos-correo.py` lee los avisos de Bancolombia y Nequi por IMAP (o archivos `.eml`), busca el código PF-XXXX y el monto, y solo marca `autoCorreo` y `metodoSugerido` en el código; la aprobación sigue siendo un clic del admin. Para activarla falta:
1. Un buzón que reciba las alertas de Bancolombia y Nequi.
2. Una contraseña de aplicación IMAP en `/workspace/planeta-audit/secretos/correo-pagos.env`.
3. Correos reales de ejemplo para ajustar las expresiones de cada banco.
4. Una rutina programada que lo ejecute (por ejemplo cada 15 min).
5. `PF_VALIDACION_ACTIVA=1` y `--marcar`, con la aprobación de Santiago.

### Rutina (dic 2026)
- Se agregó el Sábado (espalda, bíceps y abdomen). Las series y repeticiones están en `SABADO_RECETA` al principio de la sección del sábado en `build_html.py`; las marcadas «supuesto» conviene confirmarlas.
- El sábado es opcional en la racha: si entrenas suma, si descansas no la rompe.
- Los ejercicios con barra, mancuernas o peso corporal ya no muestran una máquina: la tarjeta usa la miniatura del video de técnica como imagen de referencia (lista `SIN_MAQUINA` en `build_html.py`).
- Dirección actualizada a «Cra 14 # 146-52» (constante `DIR_CORTA`), con enlace a Google Maps.
