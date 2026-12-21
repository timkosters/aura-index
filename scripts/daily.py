"""Collect completed dates only. Review seven days of overlap and log upstream revisions."""
import datetime as dt
import hashlib
import json
import math
import os
import re
import subprocess
import urllib.request

import snapshot as src

FINAL = dt.date(2026, 12, 30)
CLIENT = ('https://raw.githubusercontent.com/dkships/llm-moods/'
          '0a9be34dad2959fe486ae58360f4c6b372800114/src/integrations/supabase/client.ts')
CLIENT_DIGEST = '6e45e1354bf8a756786968aa28930d02b0a0e7efcc557692201fc44e483d0a61'


def public_access():
    # The publisher embeds a public anonymous credential in its pinned web client.
    # Never execute fetched code or put the public credential into a build artifact.
    if os.environ.get('VIBES_PUBLIC_ANON_KEY'):
        return
    with urllib.request.urlopen(CLIENT, timeout=20) as response:
        body = response.read(65536)
    if hashlib.sha256(body).hexdigest() != CLIENT_DIGEST:
        raise ValueError('Upstream client changed. Check the public configuration.')
    key = re.search(rb'eyJ[.A-Za-z0-9_-]{50,}', body)
    if key is None:
        raise ValueError('Public client configuration unavailable')
    os.environ['VIBES_PUBLIC_ANON_KEY'] = key.group().decode('ascii')


def number(v, lo, hi):
    return type(v) in (float, int) and math.isfinite(v) and lo <= v <= hi


def validate(d, lab, q):
    valid = (q['quality'] == 'measured' and number(q['sentiment'], 0, 100)
             and type(q['eligible']) is int and q['eligible'] >= 5
             and q['coverage'] == 1 and type(q['coverage']) in (int, float)
             and number(q['volume'], 100, 10**12)
             and 2 <= q['hours'] <= 25 and len(q['quotes']) == 3
             and (q['lastTrade'] is None or number(q['lastTrade'], 0, 100))
             and all(pair is None or (len(pair) == 2 and all(number(v,0,100) for v in pair))
                     for pair in q['quotes']))
    if not valid:
        raise ValueError(f'Quality check failed for {lab} on {d}')


def collect(existing, through, fetch):
    overlap = existing[-7:]
    start = dt.date.fromisoformat(overlap[0]['date'])
    if through < dt.date.fromisoformat(overlap[-1]['date']) or through > FINAL:
        raise ValueError('Date outside the publication window')
    dates = [start + i*src.DAY for i in range((through-start).days+1)]
    rows = [{'date':str(d)} for d in dates]
    for lab in src.TICKERS:
        history, prices = fetch(lab, through, start)
        for row in history:
            timestamp = dt.datetime.fromisoformat(row['period_start'].replace('Z','+00:00'))
            if timestamp.tzinfo is None or timestamp != src.midnight(timestamp.astimezone(src.PT).date()):
                raise ValueError(f'Misaligned daily timestamp for {lab}')
            if row.get('queued_posts') or row.get('failed_posts'):
                raise ValueError(f'Unfinished classification for {lab}')
        for i, item in enumerate(src.compile_lab(lab, history, prices, dates)):
            day = item.pop('date')
            validate(day, lab, item)
            rows[i][lab] = item
    revisions = []
    for prev, cur in zip(overlap, rows):
        if prev['date'] != cur['date']:
            raise ValueError('Nonconsecutive stored dates')
        for lab in src.TICKERS:
            if prev[lab] == cur[lab]:
                continue
            fields = ('sentiment','eligible')
            changed = {k for k in cur[lab] if cur[lab][k] != prev[lab][k]}
            if changed.difference(fields) or abs(prev[lab]['sentiment']-cur[lab]['sentiment']) > 5:
                raise ValueError(f"Review revision for {lab} on {cur['date']}")
            revisions.append(dict(date=cur['date'],lab=lab,
                previous={k:prev[lab][k] for k in fields},
                revised={k:cur[lab][k] for k in fields}))
    return rows, revisions


def main():
    now = dt.datetime.now(src.PT)
    if now.date() > FINAL + src.DAY:
        raise SystemExit('Settlement boundary reached. Review a new contract.')
    dest = src.OUT/'daily.json'
    old = json.loads(dest.read_text())
    public_access()
    tail, revisions = collect(old, now.date() - src.DAY, src.raw)
    combined = old[:-7] + tail
    # Only the scoring module decides whether enough usable quotes survived.
    check = """import {build,labs} from './docs/index.mjs'
import {readFileSync} from 'node:fs'
for(const r of build(JSON.parse(readFileSync(0,'utf8')))){
  for(const k of labs) if(r[k].score===null)throw Error('Invalid close for '+k+' '+r.date)
}"""
    os.environ.pop('VIBES_PUBLIC_ANON_KEY', None)
    subprocess.run(['node','--input-type=module','-e',check], cwd=src.OUT.parents[1],
                   text=True, input=json.dumps(tail,allow_nan=False),check=True)
    if revisions:
        log = src.OUT/'revisions.json'
        entries = json.loads(log.read_text())
        entries.append(dict(observedPT=now.isoformat(timespec='seconds'), changes=revisions))
        log.write_text(json.dumps(entries, indent=2)+'\n')
    if combined != old:
        tmp = dest.with_suffix('.tmp')
        tmp.write_text('[\n'+',\n'.join(json.dumps(r,separators=(',',':'),allow_nan=False)
                                       for r in combined)+'\n]\n')
        tmp.replace(dest)
    print(f'Checked both feeds for all four labs through {now.date()-src.DAY}. Appended {len(combined)-len(old)} dates, logged {len(revisions)} revisions.')


if __name__=='__main__':
    main()
