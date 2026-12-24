import os, sys, time, json, threading, http.server, socketserver, functools, shutil, subprocess
from playwright.sync_api import sync_playwright
ROOT='/workspace/bluff-club'; PORT=9483; OUT=f'{ROOT}/screenshots/v34'; os.makedirs(OUT, exist_ok=True)
VID='/workspace/v34-work/vid2'; os.makedirs(VID, exist_ok=True)
CHROME='/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV=dict(os.environ); ENV['LD_LIBRARY_PATH']='/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:'+ENV.get('LD_LIBRARY_PATH','')
ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox','--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required','--disable-gpu-watchdog']
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
    def handle(self):
        try: super().handle()
        except Exception: pass
socketserver.ThreadingTCPServer.allow_reuse_address=True
httpd=socketserver.ThreadingTCPServer(('127.0.0.1',PORT),functools.partial(Q,directory=ROOT))
threading.Thread(target=httpd.serve_forever,daemon=True).start()
BASE=f'http://127.0.0.1:{PORT}/'
SCALE=float(os.environ.get('VSCALE','0.42'))
DST=os.environ.get('VDST', f'{OUT}/v34_jackpot_slot_machine.mp4')
qa=open('/workspace/bluff-club/tests/v34_qa.py').read()
seg=qa[qa.index('def seed_js('):qa.index('def newpage(')]
ns={'json':json}; exec(seg,ns)
seed=ns['seed_js']().replace("window.__BLUFF_QA__={skippedGlide:true,speed:1,dtMax:0.3,noCloudPush:true};", "window.__BLUFF_QA__={skippedGlide:true,speed:1,dtMax:0.3,noCloudPush:true,jpTimeScale:%s};" % SCALE)
def R(sec):  # real seconds for `sec` seconds of animation (slow-motion capture → re-timed)
    return sec/SCALE
shutil.rmtree(VID, ignore_errors=True); os.makedirs(VID, exist_ok=True)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME,args=ARGS,env=ENV)
    ctx=b.new_context(viewport={'width':1280,'height':720}, device_scale_factor=1, record_video_dir=VID, record_video_size={'width':1280,'height':720})
    pg=ctx.new_page(); pg.set_default_timeout(30000); pg.add_init_script(seed)
    pg.on('pageerror', lambda e: print('PAGEERR', str(e)[:200]))
    pg.goto(BASE+'index.html', wait_until='domcontentloaded'); time.sleep(3)
    pg.evaluate("() => { location.hash='#/jackpot'; }")
    for _ in range(200):
        if pg.evaluate("() => { const v=window.__bluff.getView(); const d=v&&v.debug&&v.debug(); return !!(d && d.scene3d && d.scene3d.ready); }"): break
        time.sleep(0.25)
    time.sleep(R(1.6))
    pg.evaluate("() => window.__bluff.getView().qaForceReels(['seven','seven','seven'])")
    time.sleep(R(0.5))
    pg.evaluate("() => { const b=document.querySelector('#jpSpinBtn'); if (b) b.click(); }")
    t0=time.time()
    for _ in range(300):
        d=pg.evaluate("() => window.__bluff.getView().debug()")
        if d['busy'] is False and d['lastTierId'] == 'triple_seven': break
        time.sleep(0.2)
    print('spin done after real', round(time.time()-t0,1), 's → anim', round((time.time()-t0)*SCALE,2), flush=True)
    time.sleep(R(3.4))
    pg.evaluate("() => window.__bluff.getView().qaOpenTable()"); time.sleep(R(1.8))
    pg.evaluate("() => { const x=document.querySelector('.modal-back [data-close]'); if (x) x.click(); }"); time.sleep(R(0.6))
    video = pg.video; ctx.close(); b.close()
    src = video.path()
    raw = f'{VID}/raw.webm'; shutil.copy(src, raw)
    dst_mp4 = DST
    r = subprocess.run(['ffmpeg','-y','-v','error','-i',raw,'-vf',f'setpts={SCALE}*PTS,fps=60','-r','60','-c:v','libx264','-pix_fmt','yuv420p','-crf','19','-preset','medium','-movflags','+faststart','-an',dst_mp4], capture_output=True, text=True)
    print('ffmpeg', r.returncode, r.stderr[:300])
    pr = subprocess.run(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=width,height,r_frame_rate,avg_frame_rate,nb_frames,duration','-of','default=nw=1',dst_mp4], capture_output=True, text=True)
    print(pr.stdout.strip())
    print('size', os.path.getsize(dst_mp4))
