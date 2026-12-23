"""Puts GAME_VERSION on every script and style link, so browsers fetch the new
files after an update instead of mixing old and new.  python3 tools/stamp.py"""
import re, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
version = re.search(r"GAME_VERSION = '([^']+)'", (root / 'js/ice.js').read_text()).group(1)
page = root / 'index.html'
html = re.sub(r'((?:src|href)="(?:js/[^"?]+\.js|style\.css))(?:\?v=[^"]*)?"', lambda m: f'{m.group(1)}?v={version}"', page.read_text())
page.write_text(html)
