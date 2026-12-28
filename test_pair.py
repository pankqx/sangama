import unittest,json
from pair import pair
class PairTests(unittest.TestCase):
    def test_missing(self):
        with self.assertRaises(ValueError):pair(['a','b'],{},None)
    def test_pair(self):
        def mock(url,h,b):
            d=json.loads(b)
            if 'openai' in url:
                return {'status':'completed','output':[{'type':'message','content':[{'type':'output_text','text':d['input']}]}]}
            if d['messages'][0]['content']=='fail':raise RuntimeError()
            return {'content':[{'type':'text','text':d['messages'][0]['content']}]}
        cfg=dict(openai_key='x',openai_model='mock',anthropic_key='y')
        self.assertEqual(pair(['one','two'],cfg,mock)['answers'],['one','two'])
        self.assertEqual(pair(['one','fail'],cfg,mock)['answers'],['one',''])
