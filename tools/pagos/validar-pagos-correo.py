#!/usr/bin/env python3
"""Validación automática de pagos con los correos de aviso de Bancolombia y Nequi.
PREPARADO, SIN ACTIVAR. No aprueba pagos: solo marca en codigosPago/{código} el campo
`autoCorreo` cuando un correo del banco coincide en MONTO y CÓDIGO (o solo en monto, como
"posible"). El admin ve la marca «Coincide con correo del banco» y aprueba con un clic.

Fuentes de correo:
  --eml CARPETA      lee archivos .eml guardados (para probar sin buzón)
  --imap             lee el buzón por IMAP (variables en el archivo de secretos, ver abajo)
Modos:
  (por defecto)      solo muestra lo que encontró; no escribe nada
  --marcar           escribe autoCorreo en Firestore (requiere PF_VALIDACION_ACTIVA=1)

Secretos (fuera del repo): /workspace/planeta-audit/secretos/correo-pagos.env con
  PF_IMAP_HOST=imap.gmail.com
  PF_IMAP_USER=correo-que-recibe-las-alertas@...
  PF_IMAP_PASS=contraseña de aplicación
  PF_VALIDACION_ACTIVA=1        (solo cuando Santiago lo apruebe)
Los formatos de los correos de los bancos cambian: los patrones de abajo son una base y hay
que ajustarlos con 2 o 3 correos reales antes de activar."""
import email, email.policy, imaplib, json, os, re, sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
SECRETOS = Path(os.environ.get("PF_SECRETOS", "/workspace/planeta-audit/secretos/correo-pagos.env"))
ESTADO = Path(os.environ.get("PF_ESTADO_CORREO", "/workspace/planeta-audit/secretos/correos-procesados.json"))
ALFABETO = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"
RE_CODIGO = re.compile(r"PF[\s\-_.]?([" + ALFABETO + r"]{4})(?![0-9A-Z])")
# Monto en pesos: "$80.000", "$ 80,000.00", "COP 80.000"
RE_MONTO = re.compile(r"(?:\$|COP)\s?([0-9]{1,3}(?:[.,][0-9]{3})+|[0-9]+)(?:[.,]([0-9]{2}))?(?![0-9])")
BANCOS = {
    "Bancolombia": re.compile(r"bancolombia", re.I),
    "Nequi": re.compile(r"nequi", re.I),
}
# Palabras que indican dinero que ENTRA (no compras ni pagos que hace el gimnasio).
RE_ENTRADA = re.compile(r"recibi|recepci[oó]n|te (?:envi|lleg)|abono|consignaci|transferencia recibida|te pagaron", re.I)

def cargar_secretos():
    if SECRETOS.exists():
        for line in SECRETOS.read_text().splitlines():
            if "=" in line and not line.strip().startswith("#"):
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip())

def monto_de(texto):
    vals = []
    for m in RE_MONTO.finditer(texto):
        entero = re.sub(r"[.,]", "", m.group(1))
        try:
            vals.append(int(entero))
        except ValueError:
            pass
    return vals

def analizar(remitente, asunto, cuerpo):
    """Devuelve {banco, montos, codigo, entrada} o None si no es un aviso de banco."""
    banco = next((b for b, rx in BANCOS.items() if rx.search(remitente or "")), None)
    if not banco:
        return None
    texto = f"{asunto}\n{cuerpo}"
    c = RE_CODIGO.search(texto.upper())
    return {"banco": banco, "montos": monto_de(texto), "codigo": ("PF-" + c.group(1)) if c else None,
            "entrada": bool(RE_ENTRADA.search(texto))}

def texto_de(msg):
    partes = []
    for p in (msg.walk() if msg.is_multipart() else [msg]):
        ct = p.get_content_type()
        if ct in ("text/plain", "text/html"):
            try:
                t = p.get_content()
            except Exception:
                t = (p.get_payload(decode=True) or b"").decode("utf-8", "replace")
            if ct == "text/html":
                t = re.sub(r"<[^>]+>", " ", t)
            partes.append(t)
    return re.sub(r"\s+", " ", " ".join(partes))

def leer_eml(carpeta):
    for f in sorted(Path(carpeta).glob("*.eml")):
        m = email.message_from_bytes(f.read_bytes(), policy=email.policy.default)
        yield (m.get("Message-ID") or f.name), m

def leer_imap(dias=3):
    host, user, pw = os.environ.get("PF_IMAP_HOST"), os.environ.get("PF_IMAP_USER"), os.environ.get("PF_IMAP_PASS")
    if not (host and user and pw):
        sys.exit(f"Faltan PF_IMAP_HOST / PF_IMAP_USER / PF_IMAP_PASS en {SECRETOS}. No se leyó ningún correo.")
    im = imaplib.IMAP4_SSL(host)
    im.login(user, pw)
    im.select("INBOX", readonly=True)
    desde = (datetime.now() - timedelta(days=dias)).strftime("%d-%b-%Y")
    _, ids = im.search(None, f'(SINCE "{desde}")')
    for i in ids[0].split():
        _, data = im.fetch(i, "(RFC822)")
        m = email.message_from_bytes(data[0][1], policy=email.policy.default)
        yield (m.get("Message-ID") or i.decode()), m
    im.logout()

def emparejar(aviso, pendientes):
    """Coincidencia fuerte: mismo código y mismo monto. Débil: sin código, un único pendiente con ese monto."""
    if not aviso or not aviso["entrada"]:
        return None, None
    if aviso["codigo"]:
        c = next((p for p in pendientes if p.get("codigo") == aviso["codigo"]), None)
        if c and int(c.get("monto", 0)) in aviso["montos"]:
            return c, "codigo+monto"
        return None, None
    cands = [p for p in pendientes if int(p.get("monto", 0)) in aviso["montos"]]
    return (cands[0], "solo-monto") if len(cands) == 1 else (None, None)

def main():
    cargar_secretos()
    marcar = "--marcar" in sys.argv
    if marcar and os.environ.get("PF_VALIDACION_ACTIVA") != "1":
        sys.exit("La validación automática no está activada (PF_VALIDACION_ACTIVA=1). No se escribió nada.")
    if "--eml" in sys.argv:
        fuente = leer_eml(sys.argv[sys.argv.index("--eml") + 1])
    elif "--imap" in sys.argv:
        fuente = leer_imap()
    else:
        sys.exit(__doc__)
    import pf_firestore as F
    limite = datetime.now(timezone.utc) - timedelta(hours=48)
    pendientes = [p for p in F.query("codigosPago", "estado", "EQUAL", "pendiente")
                  if p.get("creadoEn") and datetime.fromisoformat(p["creadoEn"].replace("Z", "+00:00")) > limite]
    vistos = set(json.loads(ESTADO.read_text())) if ESTADO.exists() else set()
    print(f"pendientes vigentes: {len(pendientes)}")
    nuevos = 0
    for mid, m in fuente:
        if mid in vistos:
            continue
        aviso = analizar(str(m.get("From", "")), str(m.get("Subject", "")), texto_de(m))
        c, tipo = emparejar(aviso, pendientes)
        if not aviso:
            continue
        print(f"- {aviso['banco']}: montos={aviso['montos']} código={aviso['codigo']} entrada={aviso['entrada']} -> {c['codigo'] + ' (' + tipo + ')' if c else 'sin coincidencia'}")
        if c and marcar:
            F.commit([F.w_update(f"codigosPago/{c['codigo']}", {"autoCorreo": {"tipo": tipo, "banco": aviso["banco"], "mensajeId": str(mid)[:200], "detectadoEn": F.now()}, "metodoSugerido": "Nequi" if aviso["banco"] == "Nequi" else "QR"})])
            nuevos += 1
        vistos.add(mid)
    if marcar:
        ESTADO.parent.mkdir(parents=True, exist_ok=True)
        ESTADO.write_text(json.dumps(sorted(vistos)))
    print(f"marcados: {nuevos}" if marcar else "modo prueba: no se escribió nada")

if __name__ == "__main__":
    main()
