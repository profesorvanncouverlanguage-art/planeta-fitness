#!/usr/bin/env python3
"""Aplica las solicitudes de restablecimiento de contraseña (colección reseteos) hechas por el admin.
Descifra la contraseña con la llave privada local, la cambia en Firebase Auth y marca la solicitud como aplicada.
Nunca imprime contraseñas. Uso: python3 procesar-reseteos.py [--dry]"""
import base64, json, os, sys, subprocess, urllib.request, urllib.error
from pathlib import Path
from cryptography.hazmat.primitives import serialization, hashes
from cryptography.hazmat.primitives.asymmetric import padding

PRIV = Path("/workspace/planeta-audit/claves/reset-private.pem")
PROJ = "planeta-fitness-ibague"
BASE = f"https://firestore.googleapis.com/v1/projects/{PROJ}/databases/(default)/documents"
DRY = "--dry" in sys.argv

sys.path.insert(0, str(Path(__file__).resolve().parent))
import pf_firestore  # token de la sesión del Firebase CLI (fuera del repo)
TOK = pf_firestore.token()

def req(method, url, body=None):
    data = None if body is None else json.dumps(body).encode()
    r = urllib.request.Request(url, data=data, headers={"Authorization": "Bearer " + TOK, "Content-Type": "application/json"}, method=method)
    try:
        with urllib.request.urlopen(r, timeout=60) as x:
            raw = x.read().decode(); return x.status, (json.loads(raw) if raw else {})
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"{}")

priv = serialization.load_pem_private_key(PRIV.read_bytes(), password=None)
def decrypt(b64):
    return priv.decrypt(base64.b64decode(b64), padding.OAEP(mgf=padding.MGF1(hashes.SHA256()), algorithm=hashes.SHA256(), label=None)).decode()

st, b = req("GET", f"{BASE}/reseteos?pageSize=300")
docs = b.get("documents", []) if st == 200 else []
pend = [d for d in docs if d.get("fields", {}).get("estado", {}).get("stringValue") == "pendiente"]
print("solicitudes pendientes:", len(pend))
for d in pend:
    name = d["name"]  # projects/.../documents/reseteos/{uid}
    uid = name.split("/")[-1]
    f = d["fields"]
    usuario = f.get("usuario", {}).get("stringValue", "")
    try:
        pw = decrypt(f["claveCifrada"]["stringValue"])
    except Exception:
        print("  no se pudo descifrar:", usuario); continue
    if DRY:
        print("  (dry) aplicaría a", usuario); continue
    st, r = req("POST", f"https://identitytoolkit.googleapis.com/v1/projects/{PROJ}/accounts:update", {"localId": uid, "password": pw})
    if st == 200:
        req("PATCH", f"https://firestore.googleapis.com/{name}?updateMask.fieldPaths=estado&updateMask.fieldPaths=aplicadoEn",
            {"fields": {"estado": {"stringValue": "aplicado"}, "aplicadoEn": {"timestampValue": __import__("datetime").datetime.utcnow().isoformat() + "Z"}}})
        print("  aplicado:", usuario)
    else:
        print("  error al cambiar contraseña:", usuario, st, json.dumps(r)[:150])
