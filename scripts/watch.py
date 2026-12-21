"""Collect public intraday observations. This path never writes an Aura score."""
import argparse
import datetime as dt
import json
import re
import os
import daily
import subprocess
import xml.etree.ElementTree as ET
from decimal import Decimal as D
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit

import snapshot as s

SITE='https://every.to'
SERIES=SITE+'/vibe-check'
RSS=SITE+'/feeds/global.xml'
SETTLE=dt.datetime(2026,12,31,15,tzinfo=dt.timezone.utc)
safe_path=re.compile(r'/(?:vibe-check|context-window)/[a-z0-9-]{1,190}')
patterns={'chatgpt':r'\b(?:chatgpt|openai|gpt|codex|astra)\b',
          'claude':r'\b(?:claude|anthropic|opus|sonnet|haiku|fable)\b',
          'gemini':r'\b(?:google|gemini|deepmind)\b','grok':r'\b(?:grok|xai)\b'}


def request(url):
    # curl handles the site's redirects. Limit protocols, body size, retries and total time.
    return subprocess.run(['curl','--proto','=https','--proto-redir','=https',
        '--max-redirs','2','--max-filesize','6000000','--max-time','20','--retry','1',
        '-fsSL',url],check=True,stdout=subprocess.PIPE,timeout=50).stdout


class Page(HTMLParser):
    def __init__(self,body):
        super().__init__()
        self.links=[]
        self.meta={}
        self.feed(body.decode('utf-8'))
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        href=a.get('href') or ''
        if tag=='a' and href.startswith('/vibe-check/') and safe_path.fullmatch(href):
            if href not in self.links:
                self.links.append(href)
        if tag=='meta' and a.get('property') in ('og:title','article:published_time'):
            self.meta[a['property']]=a.get('content','')


def review(path,title,day,today):
    if not safe_path.fullmatch(path) or not title or not dt.date(2026,12,20)<=day<=today:
        return None
    title=' '.join(title.split())[:180]
    if '<' in title or '>' in title:
        return None
    labs=[k for k,p in patterns.items() if re.search(p,title+' '+path,re.I)]
    if not labs:
        return None
    return {'date':str(day),'title':title,'url':SITE+path,'labs':labs}


def from_rss(body,today,issues=None):
    if b'<!DOCTYPE' in body.upper() or b'<!ENTITY' in body.upper():
        raise ValueError('Unexpected feed format')
    items=ET.fromstring(body).findall('.//item')
    if not items:
        raise ValueError('Empty feed')
    for item in items:
        link=urlsplit(item.findtext('link',''))
        title=item.findtext('title','')
        if link.scheme!='https' or link.netloc!='every.to' or not re.search(r'vibe[ -]?check',title,re.I):
            continue
        try:
            date=dt.datetime.strptime(item.findtext('pubDate','').strip(),'%Y-%m-%d %H:%M:%S %z').date()
            entry=review(link.path,title,date,today)
        except (ValueError, AttributeError):
            if issues is not None and 'Every RSS entry' not in issues:
                issues.append('Every RSS entry')
            continue
        if entry:
            yield entry


def market(candles,ticker,stamp):
    if candles['ticker']!=ticker:
        raise ValueError('Mismatch')
    close=[x for x in candles['candlesticks'] if x['end_period_ts']==stamp]
    if len(close)!=1:
        raise ValueError('Missing or duplicated hour')
    c=close[0]
    bid,ask=[D(c[k]['close_dollars'])*100 for k in ['yes_bid','yes_ask']]
    volume=D(c['volume_fp'])
    if not (0<=bid<=ask<=100 and ask-bid<=8 and 0<volume<10**12):
        raise ValueError('Stale, thin or crossed quote')
    return {'mid':float((bid+ask)/2),'bid':float(bid),'ask':float(ask),'volume':float(volume)}


def monitor(now,prev,fetch=request,quotes=s.request):
    hour=now.replace(minute=0,second=0,microsecond=0)
    stamp=int(hour.timestamp())
    today=now.astimezone(s.PT).date()
    issues=[]
    records={e['url']:e for e in prev.get('reviews',[])}
    seen=set(prev.get('seriesRead',[]))
    try:
        links=Page(fetch(SERIES)).links[:5]
        if not links:
            raise ValueError('No reviews returned')
        for path in links:
            if path in seen:continue
            try:
                page=Page(fetch(SITE+path))
                day=dt.date.fromisoformat(page.meta['article:published_time'][:10])
                if day>today: continue
                entry=review(path,page.meta['og:title'],day,today)
                if entry:records[entry['url']]=entry
                seen.add(path)
            except Exception:
                if 'Every article' not in issues:issues.append('Every article')
    except Exception:
        issues.append('Every series')
    try:
        for entry in from_rss(fetch(RSS),today,issues):
            records.setdefault(entry['url'],entry)
    except Exception:
        issues.append('Every RSS')
    latest={}
    if now<SETTLE:
        for lab,suffix in s.TICKERS.items():
            ticker=s.SERIES+suffix
            endpoint=s.MARKET+ticker+f'/candlesticks?start_ts={stamp-7200}&end_ts={stamp}&period_interval=60'
            try:
                latest[lab]=market(quotes(endpoint),ticker,stamp)
            except Exception:
                issues.append('Kalshi '+lab)
    return dict(checkedAt=now.isoformat(timespec='seconds'),hour=hour.isoformat(timespec='seconds'),
                contract=s.SERIES.rstrip('-'),marketClosed=now>=SETTLE,markets=latest,
                issues=issues,seriesRead=sorted(seen),reviews=sorted(records.values(),key=lambda e:e['date'],reverse=True))


def sentiment_for(day,fetch=s.request):
    start=s.midnight(day)
    end=s.midnight(day+s.DAY)-dt.timedelta(seconds=1)
    result={}
    for lab in s.TICKERS:
        model,=fetch(s.HISTORY+'get_public_model_by_slug',{'p_slug':lab})
        row,=fetch(s.HISTORY+'get_public_vibes_history',dict(p_model_id=model['id'],
            p_period='daily',p_since=start.isoformat(),p_until=end.isoformat(),p_limit=2))
        if (dt.datetime.fromisoformat(row['period_start'].replace('Z','+00:00'))!=start
            or row['score_basis_status']!='measured' or not daily.number(row['score'],0,100)
            or not daily.number(row['classification_coverage'],1,1)
            or type(row['eligible_posts']) is not int or row['eligible_posts']<5
            or row.get('queued_posts') or row.get('failed_posts')):
            raise ValueError('Incomplete daily sentiment')
        result[lab]={'score':row['score'],'eligible':row['eligible_posts']}
    return {'date':str(day),'labs':result}


def check_daily(now,report,old,published,collect=sentiment_for,access=daily.public_access):
    local=now.astimezone(s.PT)
    # Allow the morning job time to finish before flagging a late close.
    due=local.date()-s.DAY*(1 if local.hour>=10 else 2)
    if published<min(due,daily.FINAL):
        report['issues'].append('Daily close overdue')
    # Independent updates after the market ends. Never extend the composite.
    if 'sentiment' in old:
        report['sentiment']=old['sentiment']
    day=local.date()-s.DAY*(1 if local.hour>=8 else 2)
    if day<=daily.FINAL or old.get('sentiment',{}).get('date')==str(day):
        return
    prior=os.environ.get('VIBES_PUBLIC_ANON_KEY')
    try:
        access()
        report['sentiment']=collect(day)
    except Exception:
        report['issues'].append('Daily sentiment')
    finally:
        if prior is None:os.environ.pop('VIBES_PUBLIC_ANON_KEY',None)


if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('--previous',type=Path)
    ap.add_argument('--out',type=Path,required=True)
    args=ap.parse_args()
    old=json.loads(args.previous.read_text()) if args.previous else {}
    now=dt.datetime.now(dt.timezone.utc)
    current=monitor(now,old)
    status=json.loads((s.OUT/'status.json').read_text())
    check_daily(now,current,old,dt.date.fromisoformat(status['through']))
    if old and current['hour']<old['hour']:
        raise ValueError('Refusing to backdate watch')
    args.out.write_text(json.dumps(current,indent=2,ensure_ascii=False,allow_nan=False)+'\n')
    print('Public checks',current['hour'],len(current['markets']),'markets',len(current['reviews']),'reviews')
    for issue in current['issues']:
        print('::warning::Missing observation for '+issue)
