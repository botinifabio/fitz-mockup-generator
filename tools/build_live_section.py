#!/usr/bin/env python3
"""Write dist-live/: the T-shirt section and template for the live theme.

The live theme only gets these two text files. Scripts, styles and images load
from Shopify Files (file_url) instead of theme assets. Upload a changed script
or style under a new name there first, then update the names below.
"""
import json, pathlib
root = pathlib.Path(__file__).parent.parent
JS, CSS = 'fitz-tee-designer-v10.js', 'fitz-tee-designer-live-6.css'  # CSS = fitz-kit-designer.css + fitz-tee-designer.css
t = (root / 'theme/sections/fitz-tee-designer.liquid').read_text()
for a, b in [
    ("{{ 'fitz-kit-designer.css' | asset_url | stylesheet_tag }}\n", ''),
    ("'fitz-tee-designer.css' | asset_url", f"'{CSS}' | file_url"),
    ("'fitz-tee-designer.js' | asset_url", f"'{JS}' | file_url"),
    ("'three.module.min.js' | asset_url", "'three.module.min.js' | file_url"),
    ("'fitz-tee-size-chart.jpg' | asset_url", "'fitz-tee-size-chart.jpg' | file_url"),
    ("'fitz-tee-size-chart-women.jpg' | asset_url", "'fitz-tee-size-chart-women.jpg' | file_url"),
]:
    assert t.count(a) == 1, a
    t = t.replace(a, b)
assert 'asset_url' not in t
head, rest = t.split('{% schema %}\n')
s = json.loads(rest.split('{% endschema %}')[0])
rows = ',\n'.join('    ' + json.dumps(x, ensure_ascii=False) for x in s.pop('settings'))
t = head + '{% schema %}\n{\n' + ''.join(f'  {json.dumps(k)}: {json.dumps(v, ensure_ascii=False)},\n' for k, v in s.items()) + '  "settings": [\n' + rows + '\n  ]\n}\n{% endschema %}\n'
out = root / 'dist-live'
(out / 'sections').mkdir(parents=True, exist_ok=True)
(out / 'templates').mkdir(exist_ok=True)
(out / 'sections/fitz-tee-designer.liquid').write_text(t)
(out / 'templates/product.tee-designer.json').write_text('{"sections":{"designer":{"type":"fitz-tee-designer","settings":{}}},"order":["designer"]}\n')
