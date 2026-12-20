"""Open a local Allosaurus Web build with Python 3.7 or later."""

import errno
import os
import webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread


DIST = Path(__file__).resolve().parent / "dist"
HOST = "127.0.0.1"
PORT = 4173


class StaticFiles(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript",
        ".mjs": "text/javascript",
        ".wasm": "application/wasm",
        ".onnx": "application/octet-stream",
    }


class LocalServer(ThreadingHTTPServer):
    # Windows SO_REUSEADDR can allow two active servers to bind the same port.
    allow_reuse_address = os.name != "nt"


def bind_server():
    handler = partial(StaticFiles, directory=str(DIST))
    try:
        return LocalServer((HOST, PORT), handler)
    except OSError as error:
        if error.errno != errno.EADDRINUSE and getattr(error, "winerror", None) != 10048:
            raise
    server = LocalServer((HOST, PORT + 1), handler)
    print(
        f"Port {PORT} is busy. Port {PORT + 1} has separate browser history. "
        f"To access your original runs, free port {PORT} and restart this launcher."
    )
    return server


def main():
    if not (DIST / "index.html").is_file():
        raise SystemExit(
            "Missing dist/index.html. Extract the entire app archive, or run "
            "'npm ci' and 'npm run build' in the source directory first."
        )
    try:
        server = bind_server()
    except OSError as error:
        raise SystemExit(f"Could not start Allosaurus Web on {HOST}: {error}") from error

    with server:
        url = f"http://{HOST}:{server.server_port}/"
        print(f"Allosaurus Web is available at {url}", flush=True)
        print("Keep this window open. Press Ctrl+C to stop.", flush=True)
        Thread(target=webbrowser.open, args=(url,), daemon=True).start()
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            print("\nAllosaurus Web stopped.")


if __name__ == "__main__":
    main()
