import concurrent.futures,json,threading,unittest
from http.server import BaseHTTPRequestHandler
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


class Echo(BaseHTTPRequestHandler):
    """Stands in for a model service: answers in two pieces, or redirects."""
    def log_message(self,*args):pass
    def do_GET(self):self.do_POST()
    def do_POST(self):
        Echo.seen=dict(self.headers)
        if self.path.startswith('/away'):
            self.send_response(302);self.send_header('Location','http://127.0.0.1:1/steal');self.end_headers();return
        if self.path.startswith('/full'):
            self.send_response(429);self.send_header('Retry-After','7');self.end_headers();self.wfile.write(b'{"error":"limit"}');return
        self.send_response(200);self.send_header('Content-Type','text/event-stream');self.end_headers()
        self.wfile.write(b'data: one\n\n');self.wfile.flush();self.wfile.write(b'data: two\n\n')

class PassOnTests(unittest.TestCase):
    def setUp(self):
        self.servers=[chat.ThreadingHTTPServer(('127.0.0.1',0),h) for h in (chat.Chat,Echo)]
        for s in self.servers:
            threading.Thread(target=s.serve_forever,daemon=True).start()
            self.addCleanup(s.server_close);self.addCleanup(s.shutdown)
        self.url,self.far=('http://127.0.0.1:%d'%s.server_port for s in self.servers)
    def go(self,path,body=b'{}',token=chat.TOKEN,origin=chat.ORIGIN,base=''):
        with patch.dict(chat.PROVIDERS['groq'],base=self.far+base):
            head={'Host':chat.HOST,'Origin':origin,'X-Sangama':token,'X-Key':'secret'}
            return urlopen(Request(self.url+path,body,head),timeout=5)
    def fails(self,code,*args,**kw):
        with self.assertRaises(HTTPError) as err:self.go(*args,**kw)
        self.assertEqual(err.exception.code,code)
        return err.exception
    def test_streams_with_key(self):
        self.assertEqual(self.go('/proxy/groq/chat/completions').read(),b'data: one\n\ndata: two\n\n')
        self.assertEqual(Echo.seen['Authorization'],'Bearer secret')
        self.assertNotIn('X-Sangama',Echo.seen)
    def test_models_list(self):self.assertEqual(self.go('/proxy/groq/models',None).status,200)
    def test_only_listed_places(self):
        for path in ('/proxy/evil/models','/proxy/groq/files','/proxy/groq/../models','/proxy/ollama/api/delete'):
            self.fails(400,path)
    def test_needs_token_and_origin(self):
        self.fails(403,'/proxy/groq/chat/completions',token='x')
        self.fails(403,'/proxy/groq/models',None,token='x')
        self.fails(403,'/proxy/groq/chat/completions',origin='https://evil.example')
    def test_limit_is_passed_on(self):
        self.assertEqual(self.fails(429,'/proxy/groq/chat/completions',base='/full').headers['Retry-After'],'7')
    def test_redirect_never_carries_the_key(self):
        with patch.dict(chat.PROVIDERS['groq'],base=self.far+'/away'):
            import http.client
            c=http.client.HTTPConnection('127.0.0.1',self.servers[0].server_port,timeout=5)
            c.request('POST','/proxy/groq/chat/completions','{}',{'Host':chat.HOST,'Origin':chat.ORIGIN,'X-Sangama':chat.TOKEN,'X-Key':'secret'})
            r=c.getresponse()
            self.assertEqual(r.status,302);self.assertIsNone(r.getheader('Location'))
    def test_files(self):
        def get(path):return urlopen(Request(self.url+path,headers={'Host':chat.HOST}),timeout=5)
        self.assertEqual(get('/app/main.js').headers['Content-Type'],'text/javascript')
        self.assertEqual(get('/?code=1').status,200)
        for path in ('/../chat.py','/%2e%2e/chat.py','/app','//etc/passwd'):
            with self.assertRaises(HTTPError):get(path)
