import http.server,sys,time,socketserver,os
D=sys.argv[1]
class R(http.server.BaseHTTPRequestHandler):
  def log_message(s,*a):pass
  def do_GET(s):
    mode,name=s.path.strip('/').split('/')
    b=open(os.path.join(D,name),'rb').read()
    if mode=='bad' and name=='SHA256SUMS': b=b.replace(b'a',b'b')
    s.send_response(200);s.send_header('Content-Length',str(len(b)));s.end_headers()
    sec={'fast':0,'slow':8,'cut':8,'bad':1}[mode] if len(b)>1e6 else 0
    t=time.time();n=0;C=256*1024
    try:
      while n<len(b):
        if mode=='cut' and n>len(b)*.43: s.connection.shutdown(2);s.connection.close();return
        s.wfile.write(b[n:n+C]);n+=C
        d=t+sec*n/len(b)-time.time()
        if d>0:time.sleep(d)
    except Exception: pass
class T(socketserver.ThreadingMixIn,http.server.HTTPServer): daemon_threads=True
T(('127.0.0.1',8123),R).serve_forever()
