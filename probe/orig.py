import http.server,sys,time,hashlib,socketserver
P=int(sys.argv[1]); SEC=float(sys.argv[2]) # seconds for the download
SIZE=118054912
head=b'''#!/bin/sh
case "$*" in
"service install") sleep 2; echo "Agent Hub is running at http://127.0.0.1:7460"; echo "Agent Hub now starts by itself when you sign in.";;
*) sleep 0.2;;
esac
exit 0
'''
BODY=head+b"\0"*(SIZE-len(head)); H=hashlib.sha256(BODY).hexdigest()
class R(http.server.BaseHTTPRequestHandler):
  def log_message(s,*a):pass
  def do_GET(s):
    mode,name=s.path.strip('/').split('/')
    if name=='SHA256SUMS':
      h=H if mode!='bad' else '0'*64
      b=''.join(f'{h}  {n}\n' for n in('agenthub-windows-x64.exe','agenthub-linux-x64')).encode()
      s.send_response(200);s.send_header('Content-Length',str(len(b)));s.end_headers();s.wfile.write(b);return
    if mode=='gone': s.send_error(404);return
    s.send_response(200);s.send_header('Content-Length',str(SIZE));s.end_headers()
    t=time.time();n=0;C=256*1024
    try:
      while n<SIZE:
        if mode=='cut' and n>SIZE*.43: s.connection.close();return
        s.wfile.write(BODY[n:n+C]);n+=C
        d=t+SEC*n/SIZE-time.time()
        if d>0: time.sleep(d)
    except Exception: pass
class T(socketserver.ThreadingMixIn,http.server.HTTPServer): daemon_threads=True;allow_reuse_address=True
T(('127.0.0.1',P),R).serve_forever()
