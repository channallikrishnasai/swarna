"""Render the SWARNA 3D scroll experience to MP4 by driving window.__setProgress frame by frame.

Frames are piped straight into ffmpeg (no PNG per frame). The output is renamed only if ffmpeg exits 0.
"""
import asyncio
import functools
import http.server
import os
import subprocess
import threading

from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, ".."))
RENDER = os.path.join(HERE, "..", "render")
os.makedirs(RENDER, exist_ok=True)
PORT = 8765
FPS = 30
SECONDS = 48
W, H = 1920, 1080
N = FPS * SECONDS
OUT = os.path.join(RENDER, "swarna_3d_scroll.mp4")
TMP = os.path.join(RENDER, "tmp_swarna_3d_scroll.mp4")


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def start_server():
    handler = functools.partial(Quiet, directory=ROOT)
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


async def main():
    httpd = start_server()
    ff = subprocess.Popen(
        ["ffmpeg", "-y", "-loglevel", "error",
         "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", str(FPS), "-i", "-",
         "-vf", "format=yuv420p", "-c:v", "libx264", "-crf", "18", "-preset", "veryfast",
         "-pix_fmt", "yuv420p", "-movflags", "+faststart", TMP],
        stdin=subprocess.PIPE,
    )
    try:
        async with async_playwright() as pw:
            browser = await pw.chromium.launch(
                executable_path="/usr/bin/google-chrome",
                args=["--no-sandbox", "--use-angle=swiftshader",
                      "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
            )
            page = await browser.new_page(viewport={"width": W, "height": H})
            page.on("pageerror", lambda e: print("page error:", e))
            await page.goto(f"http://127.0.0.1:{PORT}/index.html")
            await page.wait_for_function("window.__setProgress !== undefined", timeout=60000)
            for i in range(N):
                p = i / (N - 1)
                await page.evaluate(f"window.__setProgress({p:.6f}, {i / FPS:.4f})")
                ff.stdin.write(await page.screenshot(type="jpeg", quality=92))
            await browser.close()
    finally:
        ff.stdin.close()
        rc = ff.wait()
        httpd.shutdown()
    print("ffmpeg exit", rc, "frames", N)
    if rc == 0:
        os.replace(TMP, OUT)
        print("written", OUT)


if __name__ == "__main__":
    asyncio.run(main())
