#!/usr/bin/env python3
"""Inline the stylesheet into every page so a page never renders unstyled,
even if the external CSS request fails or is blocked on the visitor's network.
css/style.css stays the single source of truth; run this after editing it."""
import glob, io, os, re

CSS = io.open("css/style.css", encoding="utf-8").read()
BLOCK = '<style id="critical">' + CSS.replace("url(../", "url(") + '</style>'
LINK = '<link rel="stylesheet" href="css/style.css">'

for path in sorted(glob.glob("*.html")):
    s = io.open(path, encoding="utf-8").read()
    # drop the external stylesheet link, keep the inlined copy
    s = s.replace(LINK, "")
    s = re.sub(r'<style id="critical">.*?</style>', "", s, flags=re.S)
    s = s.replace("</head>", BLOCK + "</head>", 1)
    # the logo must stay small even with no stylesheet at all
    s = re.sub(r'<svg viewBox="0 0 32 32"', '<svg width="32" height="32" viewBox="0 0 32 32"', s)
    io.open(path, "w", encoding="utf-8").write(s)
    print("inlined", path, len(s))
