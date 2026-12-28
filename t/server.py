# finto sito + finto Firestore per l'emulatore Android
import http.server,json,time,sys
log=open('../schermate/server.txt','a',buffering=1)
class H(http.server.BaseHTTPRequestHandler):
    def log_message(s,*a): pass
    def risp(s,c,t,tipo='application/json'):
        b=t.encode(); s.send_response(c); s.send_header('Content-Type',tipo); s.send_header('Content-Length',str(len(b))); s.end_headers(); s.wfile.write(b)
    def do_GET(s):
        if s.path.startswith('/notifiche.js'): return s.risp(200,"export const NOTIFICHE = {\n invio: '', // x\n appAndroid: '1:374247393092:android:0123456789abcdef012345', // es\n};",'text/javascript')
        if 'richieste/ultima' in s.path:
            try: ms=int(open('quando').read())
            except Exception: return s.risp(404,'{}')
            return s.risp(200,json.dumps({'fields':{'quando':{'timestampValue':time.strftime('%Y-%m-%dT%H:%M:%S',time.gmtime(ms/1000))+'.%03dZ'%(ms%1000)}}}))
        s.risp(404,'')
    def do_POST(s):
        b=json.loads(s.rfile.read(int(s.headers['Content-Length']))); log.write('INVIO '+b['writes'][0]['update']['fields']['stato']['stringValue']+'\n'); s.risp(200,'{}')
http.server.ThreadingHTTPServer(('0.0.0.0',8200),H).serve_forever()
