"""Ayudas mínimas para hablar con Firestore por REST desde el box (sin dependencias).
Credencial: variable PF_OAUTH_TOKEN, o el token de la sesión del Firebase CLI que da
/workspace/plan-planeta-fitness/tools-local/get_token.js (fuera del repo). Nunca imprime tokens."""
import datetime, json, os, subprocess, urllib.error, urllib.request

PROJ = os.environ.get("PF_PROJECT", "planeta-fitness-ibague")
DOCS = f"projects/{PROJ}/databases/(default)/documents"
BASE = f"https://firestore.googleapis.com/v1/{DOCS}"
TOKEN_JS = os.environ.get("PF_TOKEN_JS", "/workspace/plan-planeta-fitness/tools-local/get_token.js")
_tok = None

def token():
    global _tok
    if _tok:
        return _tok
    _tok = os.environ.get("PF_OAUTH_TOKEN") or subprocess.run(["node", TOKEN_JS], check=True, capture_output=True, text=True).stdout.strip()
    return _tok

def req(method, url, body=None):
    data = None if body is None else json.dumps(body).encode()
    r = urllib.request.Request(url, data=data, method=method, headers={"Authorization": "Bearer " + token(), "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(r, timeout=90) as x:
            raw = x.read().decode()
            return x.status, (json.loads(raw) if raw else {})
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read() or b"{}")
        except Exception:
            return e.code, {}

def enc(v):
    if v is None: return {"nullValue": None}
    if isinstance(v, bool): return {"booleanValue": v}
    if isinstance(v, int): return {"integerValue": str(v)}
    if isinstance(v, float): return {"doubleValue": v}
    if isinstance(v, datetime.datetime): return {"timestampValue": v.astimezone(datetime.timezone.utc).isoformat().replace("+00:00", "Z")}
    if isinstance(v, dict): return {"mapValue": {"fields": {k: enc(x) for k, x in v.items()}}}
    if isinstance(v, (list, tuple)): return {"arrayValue": {"values": [enc(x) for x in v]}}
    return {"stringValue": str(v)}

def dec(v):
    k, x = next(iter(v.items()))
    if k == "integerValue": return int(x)
    if k == "doubleValue": return float(x)
    if k == "mapValue": return {a: dec(b) for a, b in x.get("fields", {}).items()}
    if k == "arrayValue": return [dec(i) for i in x.get("values", [])]
    if k == "nullValue": return None
    return x

def doc_dict(d):
    out = {a: dec(b) for a, b in d.get("fields", {}).items()}
    out["_id"] = d["name"].split("/")[-1]
    out["_name"] = d["name"]
    return out

def now():
    return datetime.datetime.now(datetime.timezone.utc)

def get(path):
    st, b = req("GET", f"{BASE}/{path}")
    return doc_dict(b) if st == 200 else None

def query(collection, field=None, op="EQUAL", value=None, limit=500):
    q = {"from": [{"collectionId": collection}], "limit": limit}
    if field:
        q["where"] = {"fieldFilter": {"field": {"fieldPath": field}, "op": op, "value": enc(value)}}
    st, b = req("POST", f"{BASE}:runQuery", {"structuredQuery": q})
    if st != 200:
        raise RuntimeError(f"runQuery {collection}: {st} {json.dumps(b)[:200]}")
    return [doc_dict(r["document"]) for r in b if "document" in r]

def commit(writes):
    st, b = req("POST", f"{BASE}:commit", {"writes": writes})
    if st != 200:
        raise RuntimeError(f"commit: {st} {json.dumps(b)[:300]}")
    return b

def w_update(path, fields, must_exist=True):
    w = {"update": {"name": f"{DOCS}/{path}", "fields": {k: enc(v) for k, v in fields.items()}},
         "updateMask": {"fieldPaths": list(fields.keys())}}
    if must_exist:
        w["currentDocument"] = {"exists": True}
    return w
