"""Open a loopback-only game in the default browser."""
from contextlib import closing
import threading
import webbrowser

from server import GameServer


def main():
    with closing(GameServer(0)) as service:
        url = f"http://127.0.0.1:{service.server_port}/"
        print(f"Fenghuo Jiangxing | {url}", flush=True)
        print("Keep this window open while playing. Press Ctrl+C to quit.", flush=True)
        threading.Timer(0.35, webbrowser.open, args=(url,)).start()
        try:
            service.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
