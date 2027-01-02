"""Is the pause sheet up? Reads a raw `screencap` from stdin and prints paused or running.

The board keeps glowing behind the sheet (src/view/scene.js), so a still picture is no sign of a paused game.
The Resume button is: a red bar most of the screen wide, which nothing in play draws.
"""
import struct
import sys

raw = sys.stdin.buffer.read()
w, h = struct.unpack("<II", raw[:8])
px = raw[len(raw) - w * h * 4 :]  # the header is 12 or 16 bytes, by Android version


def red(i):
    r, g, b = px[i], px[i + 1], px[i + 2]
    return r > 200 and g < 120 and 60 < b < 170


rows = sum(sum(red((y * w + x) * 4) for x in range(0, w, 4)) * 4 > w * 0.5 for y in range(0, h, 2)) * 2
print("paused" if rows > h * 0.02 else "running")
