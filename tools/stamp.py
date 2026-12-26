#!/usr/bin/env python3
"""Stamp public/index.html with a content hash for every script and stylesheet.

Run after changing anything in public/css, public/js or public/vendor:   python3 tools/stamp.py
Browsers then fetch exactly the files this page was built with, never an older cached copy.
Use --check to only report whether the stamps are current.
"""
import hashlib, json, re, sys
from pathlib import Path

root = Path(__file__).resolve().parent.parent / 'public'
page = root / 'index.html'
v = lambda p: f"{p}?v={hashlib.sha256((root / p).read_bytes()).hexdigest()[:10]}"
modules = sorted(str(p.relative_to(root)) for p in (root / 'js').glob('*.js')) + ['vendor/three.min.js']

old = page.read_text()
imports = json.dumps({'imports': {f'./{m}': f'./{v(m)}' for m in modules}}, separators=(',', ':'))
new = re.sub(r'(<script type="importmap">).*?(</script>)', lambda m: m[1] + imports + m[2], old, flags=re.S)
new = re.sub(r'(?<=["\'])((?:css|js|vendor)/[\w./-]+\.(?:css|js))(?:\?v=\w+)?(?=["\'])', lambda m: v(m[1]), new)

if '--check' in sys.argv:
    sys.exit(0 if new == old else 'public/index.html is out of date: run python3 tools/stamp.py')
page.write_text(new)
print('stamped' if new != old else 'already current')
