import json, subprocess, time, urllib.request, sys, hashlib, re
from pathlib import Path
from playwright.sync_api import sync_playwright

SITE = "http://127.0.0.1:8123/"
FS = "http://127.0.0.1:8089/v1/projects/demo-pf/databases/(default)/documents"
AUTH = "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=x"
OUT = Path("/workspace/planeta-audit")
res = []
def ok(n, c, d=""):
    res.append(bool(c)); print("PASS" if c else "FAIL", n, d)

def req(method, url, body=None, headers=None):
    h = {"Content-Type": "application/json", "Authorization": "Bearer owner"}; h.update(headers or {})
    r = urllib.request.Request(url, data=json.dumps(body).encode() if body is not None else None, method=method, headers=h)
    try:
        return json.loads(urllib.request.urlopen(r).read() or b"{}")
    except urllib.error.HTTPError as e:
        return {"error": e.code}

def signup(email):
    r = urllib.request.Request(AUTH, data=json.dumps({"email": email, "password": "Pass1234", "returnSecureToken": True}).encode(), method="POST", headers={"Content-Type": "application/json"})
    return json.loads(urllib.request.urlopen(r).read())["localId"]

def fsget(path, want=None):
    for _ in range(40):
        r = req("GET", f"{FS}/{path}")
        if want is None and "fields" in r: return r
        if want is not None and want(r): return r
        time.sleep(0.25)
    return r
def fslist(col, n=1):
    for _ in range(40):
        d = req("GET", f"{FS}/{col}").get("documents", [])
        if len(d) >= n: return d
        time.sleep(0.25)
    return d
def fsset(path, fields):
    return req("PATCH", f"{FS}/{path}", {"fields": fields})
def sval(v): return {"stringValue": v}

def tel_hash(t):
    d = re.sub(r"\D", "", t)[-10:]
    return hashlib.sha256(("pf-ibague-v1:" + d).encode()).hexdigest()

CONFIG_JS = """
window.PF_FIREBASE_CONFIG={apiKey:"x",authDomain:"localhost",projectId:"demo-pf",storageBucket:"",messagingSenderId:"1",appId:"1:1:web:1",vapidKey:""};
window.PF_firebaseEnabled=function(){return true};
window.PF_FIREBASE_EMULATOR={host:"127.0.0.1",authPort:9099,firestorePort:8089};
"""
EMPTY_JS = 'window.PF_FIREBASE_CONFIG={apiKey:"",authDomain:"",projectId:"",storageBucket:"",messagingSenderId:"",appId:"",vapidKey:""};window.PF_firebaseEnabled=function(){const c=window.PF_FIREBASE_CONFIG||{};return Boolean(c.apiKey&&c.projectId&&c.appId)};'

srv = subprocess.Popen([sys.executable, "-m", "http.server", "8123", "--bind", "127.0.0.1"], cwd="/workspace/plan-planeta-fitness/site", stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
try:
    admin_uid = signup("admin@pf.test"); signup("otro@pf.test")
    fsset(f"admins/{admin_uid}", {"ok": {"booleanValue": True}})

    with sync_playwright() as p:
        b = p.chromium.launch(headless=True)
        ctx = b.new_context(viewport={"width": 1280, "height": 900})
        ctx.route("**/firebase-config.js*", lambda r: r.fulfill(status=200, content_type="application/javascript", body=CONFIG_JS))
        # datos locales previos para la migración
        local = {"version": 1, "demo": False, "members": [
            {"id": "loc-1", "nombre": "Rosa Pérez", "telefono": "311 222 3344", "correo": "", "plan": "Full", "valor": 90000, "vence": "2027-02-10",
             "pagos": [{"id": "loc-p1", "monto": 90000, "fecha": "2026-12-01", "metodo": "Nequi", "extendio": True}]},
            {"id": "demo-x", "nombre": "Demo Persona", "telefono": "300 000 0000", "plan": "Básico", "valor": 80000, "vence": "2027-01-01", "pagos": []}]}
        ctx.add_init_script(script="if(!localStorage.getItem('pf-ibague-admin-socios-v1')) localStorage.setItem('pf-ibague-admin-socios-v1', %r)" % json.dumps(local))
        pg = ctx.new_page()
        pg.on("pageerror", lambda e: print("PAGEERROR", e))
        pg.goto(SITE + "admin.html"); pg.wait_for_selector("#admin-form")
        pg.wait_for_timeout(1500)
        ok("login con correo", pg.locator("#admin-user").get_attribute("type") == "email")
        ok("sin banner local en modo Firebase", pg.locator("#login-modo").is_hidden())
        # mala contraseña
        pg.fill("#admin-user", "admin@pf.test"); pg.fill("#admin-pass", "mala"); pg.click("#admin-form button[type=submit]")
        pg.wait_for_selector("#login-error:not([hidden])")
        ok("clave mala rechazada", "incorrectos" in pg.inner_text("#login-error"), pg.inner_text("#login-error"))
        # no admin
        pg.fill("#admin-user", "otro@pf.test"); pg.fill("#admin-pass", "Pass1234"); pg.click("#admin-form button[type=submit]")
        pg.wait_for_function("document.querySelector('#login-error').textContent.includes('permiso')", timeout=10000)
        ok("no-admin rechazado", True, pg.inner_text("#login-error")[:70])
        ok("panel sigue oculto", pg.locator("#admin-panel").is_hidden())
        # admin
        pg.fill("#admin-user", "admin@pf.test"); pg.fill("#admin-pass", "Pass1234"); pg.click("#admin-form button[type=submit]")
        pg.wait_for_selector("#admin-panel:not(.hidden)", timeout=10000)
        ok("admin entra", True)
        ok("modo conectado", "Conectado a Firebase" in pg.inner_text("#admin-modo"))
        ok("sin demo sembrada en modo Firebase", pg.locator("#tabla-miembros tr[data-id]").count() == 0)
        ok("botón migrar visible", pg.locator("#btn-migrar").is_visible())

        # crear socio
        pg.click("#btn-nuevo")
        pg.fill("#socio-nombre", "Ana María Ruiz"); pg.fill("#socio-telefono", "317 386 3239"); pg.fill("#socio-valor", "85000")
        pg.fill("#socio-vence", "2026-12-06"); pg.fill("#socio-notas", "prueba")
        pg.click("#form-socio button[type=submit]")
        pg.wait_for_selector("#tabla-miembros tr[data-id]")
        ok("socio aparece (onSnapshot)", "Ana María Ruiz" in pg.inner_text("#tabla-miembros"))
        docs = fslist("miembros")
        ok("doc en miembros", len(docs) == 1 and docs[0]["fields"]["valorMensual"]["integerValue"] == "85000" and "creadoEn" in docs[0]["fields"] and "actualizadoEn" in docs[0]["fields"] and docs[0]["fields"]["estadoPago"]["stringValue"] == "por-vencer", str(list(docs[0]["fields"].keys())))
        mid = docs[0]["name"].split("/")[-1]
        h = tel_hash("317 386 3239")
        v = fsget(f"vencimientos/{h}")
        ok("vencimientos/{hash} escrito", v.get("fields", {}).get("nombrePila", {}).get("stringValue") == "Ana" and set(v["fields"].keys()) <= {"nombrePila", "fechaVencimiento", "actualizadoEn"}, str(v.get("fields", v)))
        ok("alerta por vencer", "Ana María Ruiz" in pg.inner_text("#admin-alertas"))

        # pago con extensión
        pg.click(f"[data-act=pago][data-id='{mid}']"); pg.fill("#pago-monto", "85000"); pg.click("#form-pago button[type=submit]")
        pg.wait_for_function("document.querySelector('#kpi-total').textContent.includes('85.000')", timeout=10000)
        pagos = fslist("pagos")
        f = pagos[0]["fields"]
        ok("doc en pagos", len(pagos) >= 1 and f["miembroId"]["stringValue"] == mid and f["nombreMiembro"]["stringValue"] == "Ana María Ruiz" and f["extendioVencimiento"]["booleanValue"] is True and f["registradoPor"]["stringValue"] == "admin@pf.test", str(list(f.keys())))
        m2 = fsget(f"miembros/{mid}", lambda r: r.get("fields", {}).get("fechaVencimiento", {}).get("stringValue") == "2027-01-06")["fields"]
        ok("vencimiento +1 mes (calendario)", m2["fechaVencimiento"]["stringValue"] == "2027-01-06", m2["fechaVencimiento"]["stringValue"])
        v = fsget(f"vencimientos/{h}", lambda r: r.get("fields", {}).get("fechaVencimiento", {}).get("stringValue") == "2027-01-06")["fields"]
        ok("vencimiento público actualizado", v["fechaVencimiento"]["stringValue"] == "2027-01-06")
        ok("total del mes", "85.000" in pg.inner_text("#kpi-total"))

        # ajustes: modo días
        pg.fill("#cfg-dias", "10"); pg.select_option("#cfg-modo", "dias"); pg.fill("#cfg-duracion", "30"); pg.fill("#cfg-valor", "95000")
        pg.click("#form-config button[type=submit]")
        pg.wait_for_function("document.querySelector('#kpi-porvencer-sub').textContent.includes('10')", timeout=10000)
        cfg = fsget("config/general", lambda r: r.get("fields", {}).get("modoMes", {}).get("stringValue") == "dias")["fields"]
        ok("config/general guardado", cfg["diasAlertaVencimiento"]["integerValue"] == "10" and cfg["modoMes"]["stringValue"] == "dias" and cfg["valorMensualPorDefecto"]["integerValue"] == "95000", str(list(cfg.keys())))
        pg.click("#btn-nuevo"); ok("valor por defecto en el formulario", pg.input_value("#socio-valor") == "95000"); pg.click("#modal-socio [data-close-modal]")
        pg.click(f"[data-act=pagado][data-id='{mid}']")
        pg.wait_for_function("document.querySelector('#admin-toast-line').textContent.includes('Marcado')", timeout=10000)
        m3 = fsget(f"miembros/{mid}", lambda r: r.get("fields", {}).get("fechaVencimiento", {}).get("stringValue") == "2027-02-05")["fields"]
        ok("modo días: +30 días", m3["fechaVencimiento"]["stringValue"] == "2027-02-05", m3["fechaVencimiento"]["stringValue"])

        # tiempo real: otro cliente escribe un socio
        fsset("miembros/rt-1", {"nombre": sval("Tiempo Real"), "telefono": sval("300 111 2222"), "plan": sval("Full"), "valorMensual": {"integerValue": "70000"}, "fechaVencimiento": sval("2027-03-01")})
        pg.wait_for_function("document.querySelector('#tabla-miembros').textContent.includes('Tiempo Real')", timeout=10000)
        ok("tiempo real sin recargar", True)

        # migración
        pg.once("dialog", lambda d: d.accept())
        pg.click("#btn-migrar")
        pg.wait_for_function("document.querySelector('#admin-toast-line').textContent.includes('Migración lista')", timeout=15000)
        ok("migración 1 socio real (sin demo)", "1 socio(s) y 1 pago(s)" in pg.inner_text("#admin-toast-line"), pg.inner_text("#admin-toast-line"))
        pg.wait_for_function("document.querySelector('#tabla-miembros').textContent.includes('Rosa')", timeout=10000)
        ok("Rosa en Firestore + hash", fsget("miembros/loc-1").get("fields") is not None and fsget(f"vencimientos/{tel_hash('311 222 3344')}").get("fields") is not None and fsget("pagos/loc-p1").get("fields") is not None)
        ok("demo no migrado", fsget("miembros/demo-x", lambda r: r.get("error") == 404).get("error") == 404)
        # idempotente
        pg.once("dialog", lambda d: d.accept()); pg.click("#btn-migrar")
        pg.wait_for_function("document.querySelector('#admin-toast-line').textContent.includes('Migración lista')", timeout=15000)
        ok("migrar de nuevo no duplica", len(fslist("pagos", 3)) == 3 and len([d for d in fslist("miembros") if d['name'].endswith('/loc-1')]) == 1)

        pg.screenshot(path=str(OUT / "emu-admin-firebase-panel.png"))

        # landing: consulta por teléfono
        land = ctx.new_page(); land.on("pageerror", lambda e: print("LANDERR", e))
        land.add_init_script(script="localStorage.setItem('pf-ibague-perfil-v1', JSON.stringify({nombre:'Santiago',estilo:'intenso'}))")
        land.goto(SITE + "index.html"); land.wait_for_selector("#dues-form"); land.wait_for_timeout(2500)
        ok("landing muestra campo teléfono con Firebase", land.locator("#dues-tel").is_visible() and land.locator("#dues-consultar").is_visible())
        land.fill("#dues-tel", "+57 317 386 3239"); land.click("#dues-consultar")
        land.wait_for_function("document.querySelector('#dues-msg').textContent.includes('Ana')", timeout=10000)
        ok("landing recibe nombre de pila y vencimiento", "Ana" in land.inner_text("#dues-msg") and "Ruiz" not in land.inner_text("#dues-msg"), land.inner_text("#dues-msg"))
        land.fill("#dues-tel", "399 999 9999"); land.click("#dues-consultar")
        land.wait_for_function("document.querySelector('#dues-msg').textContent.includes('No encontramos')", timeout=10000)
        ok("teléfono inexistente: mensaje amable", True)
        # público no puede listar ni leer miembros (REST sin token de admin)
        anon = lambda path: urllib.request.urlopen(urllib.request.Request(f"{FS}/{path}"))
        def denied(path):
            try: anon(path); return False
            except urllib.error.HTTPError as e: return e.code in (401, 403)
        ok("REST anónimo: miembros denegado", denied("miembros"))
        ok("REST anónimo: lista vencimientos denegada", denied("vencimientos"))
        ok("REST anónimo: get vencimiento permitido", not denied(f"vencimientos/{h}"))

        # eliminar socio borra su vencimiento público
        pg.click(f"[data-act=borrar][data-id='{mid}']"); pg.click("#borrar-confirmar")
        pg.wait_for_function("!document.querySelector('#tabla-miembros').textContent.includes('Ana María')", timeout=10000)
        ok("borrar quita vencimiento público", fsget(f"vencimientos/{h}", lambda r: r.get("error") == 404).get("error") == 404)
        ok("pagos se conservan", len(fslist("pagos", 3)) == 3)
        # salir
        pg.click("#admin-salir"); pg.wait_for_selector("#admin-login:not(.hidden)", timeout=10000)
        ok("salir vuelve al login", True)
        b.close()

    # modo sin config: nada se rompe
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True)
        ctx = b.new_context(viewport={"width": 1280, "height": 900})
        ctx.route("**/firebase-config.js*", lambda r: r.fulfill(status=200, content_type="application/javascript", body=EMPTY_JS))
        pg = ctx.new_page(); pg.on("pageerror", lambda e: print("PAGEERROR", e))
        pg.goto(SITE + "admin.html"); pg.wait_for_selector("#admin-form")
        ok("local: aviso de modo local visible", pg.locator("#login-modo").is_visible() and "Modo local/demo" in pg.inner_text("#login-modo"))
        ok("local: campo usuario sigue siendo texto", pg.locator("#admin-user").get_attribute("type") != "email")
        pg.fill("#admin-user", "santiago"); pg.fill("#admin-pass", "templo2026"); pg.click("#admin-form button[type=submit]")
        pg.wait_for_selector("#admin-panel:not(.hidden)")
        ok("local: demo con 10 socios", pg.locator("#tabla-miembros tr[data-id]").count() == 10)
        ok("local: banner demo visible", pg.locator("#demo-banner").is_visible())
        ok("local: botón migrar oculto", pg.locator("#btn-migrar").is_hidden())
        ok("local: modo local en panel", "Modo local" in pg.inner_text("#admin-modo"))
        pg.click("#btn-nuevo"); pg.fill("#socio-nombre", "Local Prueba"); pg.fill("#socio-telefono", "300 9"); pg.click("#form-socio button[type=submit]")
        pg.wait_for_selector("text=Local Prueba")
        ok("local: crear socio", True)
        row = pg.locator("tr", has_text="Local Prueba"); row.locator("[data-act=pagado]").click()
        pg.wait_for_function("document.querySelector('#admin-toast-line').textContent.includes('Marcado')")
        ok("local: marcar pagado", True)
        pg.fill("#cfg-dias", "12"); pg.click("#form-config button[type=submit]")
        pg.reload(); pg.wait_for_selector("#admin-panel:not(.hidden)")
        ok("local: ajustes persisten", pg.input_value("#cfg-dias") == "12")
        land = ctx.new_page()
        land.goto(SITE + "index.html"); land.wait_for_selector("#dues-form")
        ok("landing sin config: sin campo teléfono", land.locator("#dues-tel").is_hidden() and land.locator("#dues-consultar").is_hidden())
        b.close()
finally:
    srv.terminate()
print("RESULT", sum(res), "/", len(res))
sys.exit(0 if all(res) else 1)
