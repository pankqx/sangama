import concurrent.futures,json,threading,unittest
from unittest.mock import patch
from urllib.request import urlopen,Request
from urllib.error import HTTPError
import chat

class ChatTests(unittest.TestCase):
    def setUp(self):
        self.s=chat.ThreadingHTTPServer(('127.0.0.1',0),chat.Chat)
        threading.Thread(target=self.s.serve_forever,daemon=True).start()
        self.addCleanup(self.s.server_close)
        self.addCleanup(self.s.shutdown)
        self.url='http://127.0.0.1:'+str(self.s.server_port)
    def post(self,m,token=chat.TOKEN):
        req=Request(self.url+'/ask',json.dumps(dict(question='Hello',member=m)).encode(),{'Host':chat.HOST,'Origin':chat.ORIGIN,'X-Sangama':token})
        return json.load(urlopen(req,timeout=5))
    def test_page_and_access(self):
        page=urlopen(Request(self.url+'/',headers={'Host':chat.HOST})).read().decode()
        self.assertIn(chat.TOKEN,page)
        with self.assertRaises(HTTPError) as err:self.post('claude','wrong')
        self.assertEqual(err.exception.code,403)
    def test_parallel(self):
        bar=threading.Barrier(2)
        def answer(m,msg):
            bar.wait(3)
            return m+' ok'
        with patch.object(chat,'answer',side_effect=answer),concurrent.futures.ThreadPoolExecutor(2) as pool:
            replies=list(pool.map(self.post,['claude','gpt']))
        self.assertEqual([r['text'] for r in replies],['claude ok','gpt ok'])
    def test_failure(self):
        with patch.object(chat,'answer',side_effect=[RuntimeError('private'),'valid']):
            with self.assertRaises(HTTPError) as err:self.post('claude')
            self.assertNotIn(b'private',err.exception.read())
            self.assertEqual(self.post('gpt')['text'],'valid')
