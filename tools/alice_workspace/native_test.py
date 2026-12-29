"""Exercise the WebView2 page and real stdio exchange with a test-only owner."""
import json
import os
from pathlib import Path
import subprocess
import time

ROOT = Path(__file__).resolve().parents[2]
QA = ROOT/'work/qa'
QA.mkdir(exist_ok=True)
LOG = QA/'accept-status.txt'
binary = ROOT/'work/alice-desktop-build/build/OfflineTest.exe'
payload = {'major':'金融工程', 'term':'2620', 'year':2026, 'filters':{'early':True, 'days':[4]}, 'codes':['MAT1002']}
start = time.time()
child = subprocess.Popen([str(binary), '--alice-page'], cwd=ROOT, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                         stderr=subprocess.DEVNULL, text=True, encoding='utf-8')
def wait_for(marker):
    for _ in range(180):
        if LOG.exists() and LOG.stat().st_mtime > start-1 and marker in LOG.read_text(encoding='utf-8'):
            return
        if child.poll() is not None:
            break
        time.sleep(.1)
    raise RuntimeError('WebView test failed at %s, exit %s, status %s' % (marker, child.poll(),
                       LOG.read_text(encoding='utf-8')[-1500:] if LOG.exists() else '(no log)'))

try:
    for seq,(screen, marker) in enumerate([('home','return OK'),('planner','draft and settings OK'),('late','Exit 0')], 1):
        child.stdin.write(json.dumps(dict(seq=seq, v=1, screen=screen, state=payload), ensure_ascii=False)+'\n')
        child.stdin.flush()
        wait_for(marker)
    assert child.wait(12)==0
    assert child.stdout.read().splitlines()==['ready 1','ready 2','ready 3']
    print(LOG.read_text(encoding='utf-8'))
finally:
    if child.poll() is None:
        child.terminate()
        child.wait(12)
