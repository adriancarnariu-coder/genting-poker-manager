"""Local TEST server for Genting Poker Manager V55 (this computer only).

Serves the app folder at http://127.0.0.1:3005 . Files you upload stay in your browser;
nothing is sent to the internet. Close this window to stop the app.
"""
import functools, http.server, os, sys, webbrowser

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.join(HERE, 'app')
PORT = 3005


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      '.js': 'text/javascript', '.cjs': 'text/javascript', '.css': 'text/css',
                      '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.webp': 'image/webp'}

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Security-Policy', "default-src 'self'; img-src 'self' blob: data:; worker-src 'self'; object-src 'none'")
        super().end_headers()

    def log_message(self, *args):
        pass  # keep the window quiet


try:
    server = http.server.ThreadingHTTPServer(('127.0.0.1', PORT), functools.partial(Handler, directory=APP))
except OSError:
    print(f'Port {PORT} is already in use: the app is probably already running. Opening it in the browser.')
    webbrowser.open(f'http://127.0.0.1:{PORT}/')
    sys.exit(0)

url = f'http://127.0.0.1:{PORT}/'
print('Genting Poker Manager is running at', url)
print('Only this computer can open it. Close this window to stop the app.')
webbrowser.open(url)
server.serve_forever()
