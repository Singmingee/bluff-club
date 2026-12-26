# DEBT PIT v2.4.1 — 30스핀 스트레스 baseline ↔ after 비교표 생성
import json, sys, os
R = os.path.dirname(os.path.abspath(__file__)) + '/results'
SNAPS = ['S0_init', 'S1_modals', 'S2_spin10', 'S3_spin20', 'S4_spin30', 'S5_deadline3', 'S6_roundtrip']


def load(tag):
    return json.load(open(f'{R}/debt_pit_v241_stress_{tag}.json', encoding='utf-8'))['views'][0]


def row(s):
    a = s['audio']; f = s.get('fx', {}); fr = s.get('frames') or {}
    return {
        'geo': s['r']['geo'], 'tex': s['r']['tex'], 'calls': s['r']['calls'], 'tris': s['r']['tris'],
        'heap': s['heapMB'], 'dom': s['dom']['total'],
        'fxP': f.get('parts', 0), 'fxL': f.get('lines', 0), 'rp': s.get('particles', 0),
        'rafP': s['raf']['pending'], 'iv': s['timers']['intervals']['alive'], 'to': s['timers']['timeouts']['created'],
        'ag': a['gainCreated'] - a['gainDisconnected'], 'as': a['srcCreated'] - a['srcEnded'],
        'ls': s['ls']['run'], 'idleR': s['idle2s']['renders'], 'skips': s['idle2s']['skips'],
        'avg': fr.get('avg'), 'p95': fr.get('p95'), 'max': fr.get('max'), 'settled': s.get('settled'),
    }


def main():
    for mode in ('desktop', 'mobile'):
        b = load(f'baseline_{mode}'); a = load(f'after_{mode}')
        print(f'\n### {mode.upper()} ({a["label"]}) — spins ok={a["spin_ok"]} miss={a["spin_miss"]} ctxlost={a["ctxlost"]} errs={len(a["err_logs"])}  (baseline ok={b["spin_ok"]} miss={b["spin_miss"]} ctxlost={b["ctxlost"]} errs={len(b["err_logs"])})')
        keys = ['geo', 'tex', 'calls', 'heap', 'dom', 'fxP', 'rp', 'rafP', 'iv', 'ag', 'as', 'ls', 'idleR', 'p95', 'max', 'settled']
        print('| 시점 | 구분 | ' + ' | '.join(keys) + ' |')
        print('|' + '---|' * (len(keys) + 2))
        for sn in SNAPS:
            for nm, d in (('before', b), ('after', a)):
                s = d['snaps'].get(sn)
                if not s: continue
                r = row(s)
                print(f'| {sn} | {nm} | ' + ' | '.join(str(r[k]) for k in keys) + ' |')


if __name__ == '__main__':
    main()
