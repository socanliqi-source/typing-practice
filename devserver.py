"""開発用のローカルサーバー（serve.sh から起動する）。

python3 -m http.server と同じだが、iPadのブラウザが古いファイルを
使い回さないよう「保存しないで」という指示（Cache-Control: no-store）を付けて返す。
"""
import http.server
import sys

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8000


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


http.server.ThreadingHTTPServer(("0.0.0.0", PORT), NoCacheHandler).serve_forever()
