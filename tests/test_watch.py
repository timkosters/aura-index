import datetime as dt
from pathlib import Path
import sys, unittest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
import watch as w


class WatchTests(unittest.TestCase):
    def test_html_and_links(self):
        page=w.Page(b'<a href="/vibe-check/claude-review">link</a><a href="https://other.example/vibe-check/x">bad</a>')
        self.assertEqual(page.links,['/vibe-check/claude-review'])
        t=dt.date(2026,12,22)
        self.assertIsNone(w.review('/vibe-check/../../x','Claude',t,t))
        self.assertIsNone(w.review('/vibe-check/title','<script>Gemini',t,t))
        self.assertIsNone(w.review('/vibe-check/title','Gemini',t+dt.timedelta(days=1),t))
        self.assertEqual(w.review('/vibe-check/title','OpenAI and Gemini',t,t)['labs'],['chatgpt','gemini'])

    def test_mini_feed(self):
        rss=b'<rss><channel><item><title>Mini-Vibe Check: Gemini Helium</title><link>https://every.to/context-window/gemini</link><pubDate>2026-12-20 07:55:43 -0500</pubDate></item></channel></rss>'
        self.assertEqual(list(w.from_rss(rss,dt.date(2026,12,21)))[0]['date'],'2026-12-20')
        self.assertEqual(list(w.from_rss(rss.replace(b'every.to',b'other.example'),dt.date(2026,12,21))),[])
        with self.assertRaises(ValueError):list(w.from_rss(b'<!DOCTYPE xml>',dt.date.today()))

    def test_quotes(self):
        c={'end_period_ts':9,'yes_bid':{'close_dollars':'.198'},'yes_ask':{'close_dollars':'.202'},'volume_fp':'120'}
        v={'ticker':'test','candlesticks':[c]}
        self.assertEqual(w.market(v,'test',9)['mid'],20)
        with self.assertRaises(ValueError):w.market(v,'test',10)
        with self.assertRaises(ValueError):w.market(v,'wrong',9)
        for ask in ['.18','.4','1.1']:
            c['yes_ask']['close_dollars']=ask
            with self.assertRaises(ValueError):w.market(v,'test',9)

    def test_no_stale_fallback_or_post_settlement_quote(self):
        def fail(*args): raise OSError
        old={'markets':{'claude':{'mid':50}}}
        v=w.monitor(w.SETTLE-dt.timedelta(hours=1),old,fail,fail)
        self.assertEqual(v['markets'],{})
        self.assertEqual(len(v['issues']),6)
        v=w.monitor(w.SETTLE,old,fail,fail)
        self.assertTrue(v['marketClosed'])
        self.assertEqual(v['issues'],['Every series','Every RSS'])

    def test_isolated_article_error(self):
        def fetch(url):
            if url==w.SERIES:return b'<a href="/vibe-check/bad"></a><a href="/vibe-check/opus"></a>'
            if url.endswith('/opus'):return b'<meta property="og:title" content="Claude"><meta property="article:published_time" content="2026-12-21">'
            if url==w.RSS:return b'<rss><item><title>Mini Vibe Check</title><link>https://every.to/context-window/x</link></item></rss>'
            raise ValueError('Malformed article')
        v=w.monitor(w.SETTLE,{},fetch)
        self.assertEqual(v['reviews'][0]['labs'],['claude'])
        self.assertEqual(v['issues'],['Every article','Every RSS entry'])

    def test_post_settlement_updates(self):
        day=dt.date(2026,12,31)
        row=dict(period_start=w.s.midnight(day).isoformat(),score_basis_status='measured',
                 score=65,classification_coverage=1,eligible_posts=10)
        def fetch(url,payload):
            return [{'id':payload['p_slug']}] if 'p_slug' in payload else [row]
        def collect(d):return w.sentiment_for(d,fetch)
        now=w.SETTLE+dt.timedelta(days=1,hours=4)
        v={'issues':[]}
        w.check_daily(now,v,{},day-w.s.DAY,collect,lambda:None)
        self.assertEqual(len(v['sentiment']['labs']),4)
        self.assertEqual(v['sentiment']['date'],str(day))
        self.assertEqual(v['issues'],[])
        row['classification_coverage']=.5
        retry={'issues':[]}
        w.check_daily(now,retry,{},day-2*w.s.DAY,collect,lambda:None)
        self.assertNotIn('sentiment',retry)
        self.assertEqual(retry['issues'],['Daily close overdue','Daily sentiment'])
        again={'issues':[]}
        w.check_daily(now,again,v,day-w.s.DAY,collect,lambda:None)
        self.assertEqual(again,v)
