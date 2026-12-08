#!/usr/bin/env python3
"""Envía por Brevo el correo de CONFIRMACIÓN al socio cuando el admin aprueba un pago
(codigosPago con estado «verificado»). Brevo se usa solo para enviar; nunca para leer pagos.

La clave de Brevo es un secreto y nunca va en el sitio ni en el repo:
  - En el box: /workspace/planeta-audit/secretos/brevo.env  (BREVO_API_KEY=xkeysib-...)
  - En Cloud Functions (si se activa el plan Blaze): firebase functions:secrets:set BREVO_API_KEY
Remitente: BREVO_REMITENTE y BREVO_REMITENTE_NOMBRE en el mismo archivo (el remitente debe
estar verificado en Brevo → Senders & IP).
Correo del socio: perfiles/{uid}.correoAvisos (lo pone el socio en Mi cuenta) o miembros/{id}.correo.

Uso: python3 enviar-confirmaciones.py            (prueba: muestra a quién enviaría)
     python3 enviar-confirmaciones.py --enviar   (envía y marca correoEstado)"""
import html, json, os, sys, urllib.error, urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import pf_firestore as F

SECRETO = Path(os.environ.get("PF_BREVO_ENV", "/workspace/planeta-audit/secretos/brevo.env"))
if SECRETO.exists():
    for line in SECRETO.read_text().splitlines():
        if "=" in line and not line.strip().startswith("#"):
            k, v = line.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip())
KEY = os.environ.get("BREVO_API_KEY", "")
REMITENTE = os.environ.get("BREVO_REMITENTE", "")
NOMBRE = os.environ.get("BREVO_REMITENTE_NOMBRE", "Gym Planeta Fitness Ibagué")
ENVIAR = "--enviar" in sys.argv

def cop(n):
    return "$ " + f"{int(n):,}".replace(",", ".")

def cuerpo(c, nombre):
    filas = [("Código", c["codigo"]), ("Concepto", c.get("concepto", "")), ("Monto", cop(c.get("monto", 0))), ("Método", c.get("metodo", ""))]
    if c.get("vence"):
        filas.append(("Membresía hasta", c["vence"]))
    tr = "".join(f"<tr><td style='padding:6px 12px;color:#7a7366'>{html.escape(a)}</td><td style='padding:6px 12px;color:#14110b'><b>{html.escape(str(b))}</b></td></tr>" for a, b in filas)
    return f"""<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;border:1px solid #e0b03a;border-radius:16px;overflow:hidden">
<div style="background:#070706;color:#f3c95a;padding:18px 20px;font-size:20px;letter-spacing:2px">PLANETA FITNESS · IBAGUÉ</div>
<div style="padding:20px"><p>Hola {html.escape(nombre or '')},</p><p>Tu pago quedó <b>verificado</b>. ¡Gracias!</p>
<table style="border-collapse:collapse;width:100%;background:#faf6ec;border-radius:12px">{tr}</table>
<p style="color:#7a7366;font-size:13px">Puedes ver tus pagos en Mi cuenta: https://planeta-fitness-ibague.web.app/landing/socios.html#pagos</p></div></div>"""

def main():
    if not KEY or not REMITENTE:
        print(f"Brevo no está configurado: falta BREVO_API_KEY o BREVO_REMITENTE en {SECRETO}. No se envió nada.")
        if not ENVIAR:
            print("(se muestra igual qué correos se enviarían)")
        else:
            return
    desde = datetime.now(timezone.utc) - timedelta(days=7)
    cods = [c for c in F.query("codigosPago", "estado", "EQUAL", "verificado")
            if not c.get("correoEstado") and c.get("verificadoEn") and datetime.fromisoformat(c["verificadoEn"].replace("Z", "+00:00")) > desde]
    print("verificados sin correo:", len(cods))
    for c in cods:
        correo, nombre = "", c.get("nombre", "")
        if c.get("uid"):
            p = F.get(f"perfiles/{c['uid']}")
            correo = (p or {}).get("correoAvisos", "")
        if not correo and c.get("miembroId"):
            m = F.get(f"miembros/{c['miembroId']}")
            correo = (m or {}).get("correo", "")
        if not correo:
            print(f"  {c['codigo']}: sin correo")
            if ENVIAR:
                F.commit([F.w_update(f"codigosPago/{c['codigo']}", {"correoEstado": "sin-correo"})])
            continue
        if not ENVIAR or not KEY:
            print(f"  {c['codigo']}: enviaría a {correo[:2]}***@{correo.split('@')[-1]}")
            continue
        body = {"sender": {"email": REMITENTE, "name": NOMBRE}, "to": [{"email": correo, "name": nombre}],
                "subject": f"Pago confirmado {c['codigo']} · Planeta Fitness", "htmlContent": cuerpo(c, nombre)}
        r = urllib.request.Request("https://api.brevo.com/v3/smtp/email", data=json.dumps(body).encode(), method="POST",
                                   headers={"api-key": KEY, "Content-Type": "application/json", "Accept": "application/json"})
        try:
            with urllib.request.urlopen(r, timeout=30) as x:
                mid = json.loads(x.read() or b"{}").get("messageId", "")
            F.commit([F.w_update(f"codigosPago/{c['codigo']}", {"correoEstado": "enviado", "correoEnviadoEn": F.now(), "brevoMessageId": mid})])
            print(f"  {c['codigo']}: enviado")
        except urllib.error.HTTPError as e:
            print(f"  {c['codigo']}: Brevo respondió {e.code}")

if __name__ == "__main__":
    main()
