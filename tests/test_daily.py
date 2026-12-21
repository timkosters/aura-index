import copy, datetime as dt, json, sys, unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
import daily, snapshot as src

class CloseTest(unittest.TestCase):
    def setUp(self):
        self.end=dt.date(2026,12,20)
        self.old=json.loads((src.OUT/'daily.json').read_text())[:180]
        self.last=self.old[-1]
        self.rows=[]
        for item in self.old[-7:]+[{**self.last,'date':'2026-12-21'}]:
            r=copy.deepcopy(item)
            for k in src.TICKERS:
                r[k].update(hours=3,volume=120,quotes=[[40,41]]*3,lastTrade=40)
            self.rows.append(r)

    def fake(self, lab, last, first):
        posts, ticks = [], []
        for r in self.rows:
            day=dt.date.fromisoformat(r['date'])
            if not first<=day<=last:continue
            x=r[lab]
            posts.append(dict(period_start=src.midnight(day).isoformat(),
                score=x['sentiment'],eligible_posts=x['eligible'],
                score_basis_status=x['quality'],classification_coverage=x['coverage']))
            for n in (2,1,0):
                ticks.append(dict(end_period_ts=int(src.midnight(day+src.DAY).timestamp())-3600*n,
                    volume_fp='40',price={'close_dollars':'.40'},
                    yes_bid={'close_dollars':'.40'},yes_ask={'close_dollars':'.41'}))
        return posts,dict(ticker=src.SERIES+src.TICKERS[lab],candlesticks=ticks)

    def test_append_and_replay(self):
        tail,log=daily.collect(self.rows[:-1],self.end+src.DAY,self.fake)
        self.assertEqual(tail,self.rows)
        self.assertEqual(log,[])
        self.assertEqual(daily.collect(self.rows[:-1],self.end,self.fake),(self.rows[:-1],[]))

    def test_revisions(self):
        old=copy.deepcopy(self.rows[:-1])
        self.rows[-2]['claude']['sentiment']+=2
        _,log=daily.collect(old,self.end,self.fake)
        self.assertEqual(log[0]['lab'],'claude')
        self.assertEqual(log[0]['previous']['sentiment']+2,log[0]['revised']['sentiment'])
        self.rows[-2]['claude']['sentiment']+=6
        with self.assertRaises(ValueError):daily.collect(old,self.end,self.fake)

    def test_missing_and_unmeasured(self):
        with self.assertRaises(ValueError):daily.collect(self.rows[:-1],self.end+2*src.DAY,self.fake)
        self.rows[-1]['grok']['quality']='partial_coverage'
        with self.assertRaises(ValueError):daily.collect(self.rows[:-1],self.end+src.DAY,self.fake)
        for key,bad in [('eligible',4),('sentiment',101),('coverage',0.97),('volume',99)]:
            with self.assertRaises(ValueError):
                daily.validate(self.end,'claude',{**self.last['claude'],key:bad})

    def test_settlement(self):
        with self.assertRaises(ValueError):daily.collect(self.rows[:-1],dt.date(2026,12,31),self.fake)
        with self.assertRaises(ValueError):daily.collect(self.rows[:-1],self.end-src.DAY,self.fake)
