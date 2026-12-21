"""Collect daily aggregates only. Python >= 3.9, standard library and system tzdata."""
import argparse, datetime as dt, json, os, time, urllib.request
from decimal import Decimal as D
from zoneinfo import ZoneInfo
from pathlib import Path

PT = ZoneInfo("America/Los_Angeles")
OUT = Path(__file__).resolve().parents[1]/'docs'/'data'
TICKERS = dict(chatgpt='OAI', claude='A', gemini='GOOG', grok='XAI')
SERIES = "KXLLM1-26DEC31-"
HISTORY = "https://trhmcunttvpmylcxjkbd.supabase.co/rest/v1/rpc/"
MARKET = "https://external-api.kalshi.com/trade-api/v2/series/KXLLM1/markets/"
START = dt.date(2026,6,24)
DAY = dt.timedelta(days=1)

def request(url,payload=None):
    headers={'Accept':'application/json','User-Agent':'AuraIndex/0.1'}
    body=None
    if payload:
        token=os.environ['VIBES_PUBLIC_ANON_KEY']
        headers.update({'Content-Type':'application/json','apikey':token,'Authorization':'Bearer '+token})
        body=json.dumps(payload).encode()
    for i in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url,body,headers),timeout=50) as f:
                return json.load(f)
        except OSError:
            if i==2: raise
            time.sleep(2**i)

def midnight(date):
    return dt.datetime.combine(date,dt.time(),PT)

def raw(slug,last,first=START):
    model=request(HISTORY+'get_public_model_by_slug',{'p_slug':slug})[0]
    end=midnight(last+DAY)
    start=midnight(first)
    history=request(HISTORY+'get_public_vibes_history',dict(p_model_id=model['id'],p_period='daily',
        p_since=start.isoformat(),p_until=(end-dt.timedelta(seconds=1)).isoformat(),p_limit=240))
    ticker=SERIES+TICKERS[slug]
    candles=request(MARKET+ticker+'/candlesticks?start_ts='+str(int(start.timestamp()))+
                    '&end_ts='+str(int(end.timestamp()))+'&period_interval=60')
    return history,candles

def compile_lab(slug,history,candles,dates):
    if candles['ticker']!=SERIES+TICKERS[slug]: raise ValueError('Unexpected contract')
    def key(r):
        return dt.datetime.fromisoformat(r['period_start'].replace('Z','+00:00')).astimezone(PT).date()
    sentiment={key(r):r for r in history}
    if len(history)!=len(sentiment) or not set(dates).issubset(sentiment): raise ValueError('Incomplete or duplicate sentiment dates')
    hours={c['end_period_ts']:c for c in candles['candlesticks']}
    if len(hours)!=len(candles['candlesticks']): raise ValueError('Duplicate quote')
    rows=[]
    for date in dates:
        src=sentiment[date]
        start=int(midnight(date).timestamp())
        end=int(midnight(date+DAY).timestamp())
        today=[hours[t] for t in range(start+3600,end+1,3600) if t in hours]
        # Sum only reported hourly volume. No imputing a missing quote.
        volume=sum((D(x['volume_fp']) for x in today),D(0))
        closes=[]
        for t in [end-7200,end-3600,end]:
            c=hours.get(t)
            if not c:
                closes.append(None)
                continue
            vals=[c[k].get('close_dollars') for k in ['yes_bid','yes_ask']]
            closes.append([float(D(v)*100) for v in vals] if all(v is not None for v in vals) else None)
        trades=[float(D(c['price']['close_dollars'])*100) for c in today if c['price'].get('close_dollars') and D(c['volume_fp'])>0]
        rows.append(dict(date=str(date),sentiment=src['score'],eligible=src['eligible_posts'],
            coverage=src['classification_coverage'],quality=src['score_basis_status'],
            hours=len(today),volume=float(volume),quotes=closes,lastTrade=trades[-1] if trades else None))
    return rows

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--through',type=dt.date.fromisoformat,default=dt.date(2026,12,20))
    ap.add_argument('--cache',type=Path,help='Optional collection cache with public RPC and candlesticks')
    args=ap.parse_args()
    if not START<=args.through<min(dt.datetime.now(PT).date(),dt.date(2026,12,31)):
        raise ValueError('Use completed Pacific dates before the contract settles')
    dates=[START+i*DAY for i in range((args.through-START).days+1)]
    cols={}
    for slug,symbol in TICKERS.items():
        if args.cache:
            h=json.loads((args.cache/'vibes.json').read_text())['models'][slug]
            m=json.loads((args.cache/(symbol+'.json')).read_text())
        else: h,m=raw(slug,args.through)
        cols[slug]=compile_lab(slug,h,m,dates)
    rows=[{'date':str(d),**{s:{k:v for k,v in a[i].items() if k!='date'} for s,a in cols.items()}} for i,d in enumerate(dates)]
    dest=OUT/'daily.json'
    tmp=dest.with_suffix('.tmp')
    tmp.write_text('[\n'+',\n'.join(json.dumps(r,separators=(',',':'),allow_nan=False) for r in rows)+'\n]\n')
    tmp.replace(dest)
    print(len(rows),'days',dates[0],dates[-1])
if __name__=='__main__': main()
