# v2.2 probe — page boot errors + dealer_hands / shotgun model orientation info
import os, sys, threading, http.server, socketserver, functools, json, time
from playwright.sync_api import sync_playwright
ROOT = '/workspace/bluff-club'; PORT = 8991; OUT = '/workspace/bluff-club/tests/tmp'
CHROME = '/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV = dict(os.environ); ENV['LD_LIBRARY_PATH'] = '/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:' + ENV.get('LD_LIBRARY_PATH', '')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
socketserver.TCPServer.allow_reuse_address = True
srv = socketserver.TCPServer(('127.0.0.1', PORT), functools.partial(Q, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{PORT}/'
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--ignore-gpu-blocklist','--no-sandbox','--disable-dev-shm-usage'], env=ENV)
    ctx = b.new_context(viewport={'width': 1024, 'height': 768})
    pg = ctx.new_page(); pg.set_default_timeout(30000)
    errs = []
    pg.on('pageerror', lambda e: (errs.append('PAGEERR ' + str(e)[:500]), print('!! PAGEERR', str(e)[:600], flush=True)))
    pg.on('console', lambda m: (errs.append('CON ' + m.text[:300]), print('!! CON', m.type, m.text[:300], flush=True)) if m.type in ('error',) else None)
    pg.add_init_script("localStorage.setItem('bluffclub.whatsnew.shown.v1','v2.2'); window.__BLUFF_QA__={skippedGlide:true, speed:1, noCloudPush:true};")
    pg.goto(BASE + '#/lobby', wait_until='domcontentloaded')
    pg.wait_for_timeout(2500)
    print('lobby errors so far:', len(errs), flush=True)
    pg.goto(BASE + '#/buckshot?diff=normal&instant=1', wait_until='domcontentloaded')
    try:
        pg.wait_for_function("(() => { const v=window.__bluff.getView(); return v&&v.debug&&v.debug().scene3d && v.debug().scene3d.ready===true; })()", timeout=40000, polling=150)
    except Exception as e:
        print('scene not ready:', str(e)[:200], flush=True)
    pg.wait_for_timeout(1500)
    info = pg.evaluate("""() => {
      const s = window.__BS_SCENES__.at(-1); if (!s) return { no: true };
      const out = { mode: s.mode, ready: s.ready };
      const tmpl = s._handsTemplate || [];
      out.handsTemplates = tmpl.map((h, i) => {
        h.updateMatrixWorld(true);
        h.geometry && h.geometry.computeBoundingBox && h.geometry.computeBoundingBox();
        const b = new (h.position.constructor)(); // Vector3
        let names = [];
        h.traverse(o => { if (o.isMesh) names.push(o.name + '|' + (o.material && o.material.name) + '|' + (o.parent && o.parent.name)); });
        const bb = { min: null, max: null };
        // compute local bbox via three-free traversal
        const THREE_Box = s.gunPivot.position.constructor;
        return { names: names.slice(0, 6), scale: h.scale.toArray().map(v=>+v.toFixed(3)), pos: h.position.toArray().map(v=>+v.toFixed(3)) };
      });
      // use renderer's scene to compute box via a tiny helper on window
      const Box3 = s.mat ? s.mat.geometry.boundingBox.constructor : null;
      window.__THREE_BOX3__ = s.scene ? (function(){ const g = s.scene.children[0]; return null; })() : null;
      out.dealer = { pos: s.dealer.position.toArray().map(v=>+v.toFixed(3)), scale: s.dealer.scale.toArray().map(v=>+v.toFixed(3)) };
      if (s.dealer && s.dealer.userData.hands) out.handInst = s.dealer.userData.hands.map(h => ({ pos: h.position.toArray().map(v=>+v.toFixed(3)), rot: [h.rotation.x, h.rotation.y, h.rotation.z].map(v=>+v.toFixed(3)) }));
      out.cam = s.camera.position.toArray().map(v=>+v.toFixed(2));
      return out;
    }""")
    print('info:', json.dumps(info, ensure_ascii=False)[:1500], flush=True)
    # bbox via page-side THREE import
    bbox = pg.evaluate("""async () => {
      const THREE = await import('./assets/vendor/three.module.js');
      const s = window.__BS_SCENES__.at(-1);
      const tmpl = s._handsTemplate || [];
      const out = { tmpl: tmpl.map(h => { const b = new THREE.Box3().setFromObject(h); const sz = b.getSize(new THREE.Vector3()); return { size: sz.toArray().map(v=>+v.toFixed(3)), min: b.min.toArray().map(v=>+v.toFixed(3)), max: b.max.toArray().map(v=>+v.toFixed(3)) }; }),
                    handInst: (s.dealer.userData.hands||[]).map(h => { const b = new THREE.Box3().setFromObject(h); const sz = b.getSize(new THREE.Vector3()); return { size: sz.toArray().map(v=>+v.toFixed(3)) }; }) };
      const raw = s.models.dealer_hands;
      if (raw) { raw.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(raw); out.rawSize = b.getSize(new THREE.Vector3()).toArray().map(v=>+v.toFixed(3)); out.rawMeshes = []; raw.traverse(o => { if (o.isMesh) { const bb = new THREE.Box3().setFromObject(o); out.rawMeshes.push({ name: o.name, parent: o.parent && o.parent.name, size: bb.getSize(new THREE.Vector3()).toArray().map(v=>+v.toFixed(3)) }); } }); }
      return out;
    }""")
    print('bbox:', json.dumps(bbox, ensure_ascii=False)[:1800], flush=True)
    print('total errs:', len(errs), flush=True)
    for e in errs[:8]: print('ERR', e, flush=True)
    ctx.close(); b.close()
