import argparse
import pathlib
from playwright.sync_api import sync_playwright

OUT = pathlib.Path(__file__).resolve().parent
HTML = OUT / 'prototype.html'
PANELS = {str(i): ('ph%d' % i, 'proto-%02d.png' % i) for i in range(1, 13)}
PANELS['rest'] = ('ph-rest', 'proto-rest.png')
parser = argparse.ArgumentParser(description='从 prototype.html 导出原型画板')
parser.add_argument('panels', nargs='*', help='画板编号 1–12 或 rest。省略时导出全部。')
args = parser.parse_args()
selected = args.panels or list(PANELS)
if any(panel not in PANELS for panel in selected):
    parser.error('画板编号须为 1–12 或 rest')

with sync_playwright() as p:
    browser = p.chromium.launch(
        channel='msedge',
        headless=True,
        args=['--force-color-profile=srgb', '--hide-scrollbars', '--disable-lcd-text'],
    )
    page = browser.new_page(viewport={'width': 460, 'height': 900}, device_scale_factor=2)
    page.goto(HTML.as_uri())
    page.evaluate('document.fonts.ready')
    for panel in selected:
        panel_id, filename = PANELS[panel]
        board = page.locator('#' + panel_id)
        count = board.count()
        if count != 1:
            raise RuntimeError('Expected one panel %s, found %d' % (panel_id, count))
        board.screenshot(path=str(OUT / filename))
        print('shot %s ok' % filename)
    browser.close()
print('DONE')
