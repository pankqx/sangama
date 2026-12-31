import json, secrets
from pathlib import Path
from urllib.request import Request,urlopen
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pair import pair
root=Path(__file__).resolve().parent
host='127.0.0.1:8765'
nonce=secrets.token_urlsafe()
def api(url,headers,body):
    with urlopen(Request(url,data=body,headers=headers),timeout=300) as r:return json.load(r)
class Handler(BaseHTTPRequestHandler):
    def respond(self,data,mime):
        self.send_response(200)
        self.send_header('Content-Type',mime+'; charset=utf-8')
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Frame-Options','DENY')
        self.end_headers()
        self.wfile.write(data.encode())
    def do_GET(self):
        if self.headers.get('Host')!=host or self.path not in ('/review','/guide.html'):return self.send_error(404)
        file='review.html' if self.path=='/review' else 'guide.html'
        self.respond((root/'docs'/file).read_text().replace('NONCE_HERE',nonce),'text/html')
    def do_POST(self):
        if self.path!='/' or self.headers.get('Host')!=host or self.headers.get('Origin')!='http://'+host or self.headers.get('X-Lab')!=nonce:return self.send_error(403)
        try:
            size=int(self.headers['Content-Length'])
            if not 0<size<=250000:raise ValueError()
            prompts=json.loads(self.rfile.read(size))['prompts']
            cfg=json.loads((root/'private.json').read_text())
            result=pair(prompts,cfg,api)
        except Exception:result={'error':'Check private.json and prompt length. Manual mode remains available.'}
        self.respond(json.dumps(result),'application/json')
if __name__=='__main__':
    print('http://'+host+'/review',flush=True)
    ThreadingHTTPServer(('127.0.0.1',8765),Handler).serve_forever()
