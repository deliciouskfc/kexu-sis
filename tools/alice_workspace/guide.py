"""Build the offline illustrated guide from the public documentation only."""
import base64
from html import escape
from pathlib import Path
import re

from bs4 import BeautifulSoup
from markdown_it import MarkdownIt

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
DOCS = ROOT / 'docs'
DEST = ROOT / 'outputs' / 'alice-page'
DEST.mkdir(exist_ok=True, parents=True)
md = MarkdownIt('commonmark', {'html': False})
parts = re.split(r'^## ', (DOCS / 'alice-workspace.md').read_text('utf-8'), flags=re.M)
intro = BeautifulSoup(md.render(parts[0]), 'html.parser')
links = ''.join(str(a) for a in intro.select('a'))
headings = ['找到入口', '首次安装', '窗口切换', '快速排课', '导入与加车', '加退课周补选', '常见问题']
assert len(parts) == len(headings)+1 and len(intro.select('a')) == 4
navigation, content = [], []


def illustration(m):
    src, alt = m.groups()
    path = (DOCS / src).resolve()
    if path.parent != (DOCS / 'alice-page').resolve() or path.suffix != '.png':
        raise ValueError(src)
    image = base64.b64encode(path.read_bytes()).decode('ascii')
    return (f'<button class="shot" type="button" aria-label="放大查看{alt}">'
            f'<img alt="{alt}" src="data:image/png;base64,{image}"></button>')


for i, (menu, section) in enumerate(zip(headings, parts[1:]), 1):
    title, text = section.split('\n', 1)
    no = f'{i:02d}'
    title = escape(title.removeprefix(no+'　'))
    navigation.append(f'<a href="#s{i}"><span>{no}</span>{menu}</a>')
    article = re.sub(r'<p><img src="([^"]+)" alt="([^"]+)" /></p>', illustration, md.render(text))
    if menu == '常见问题':
        items = BeautifulSoup(article, 'html.parser').select('li')
        answers = []
        for li in items:
            heading = escape(li.strong.get_text())
            li.strong.decompose()
            answers.append(f'<details><summary>{heading}</summary><p>{li.decode_contents().strip()}</p></details>')
        article = ''.join(answers)
    content.append(f'<section id="s{i}"><h2><span>{no}</span>{title}</h2>{article}</section>')

icon = (ROOT / 'work/alice-market/plugins/kexu-sis/icon.svg').read_text('utf-8')
html = f"""<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>在 Alice 里打开课序 · 独立页版使用指南</title>
<style>{(HERE / 'guide.css').read_text('utf-8')}</style></head>
<body><header><div class="top"><div class="brand">{icon}课序</div>
<div class="version">独立页版 · 1.4.0</div><a href="https://github.com/deliciouskfc/kexu-sis">GitHub ↗</a></div></header>
<div class="layout"><nav aria-label="教程章节"><strong>操作步骤</strong>{''.join(navigation)}</nav>
<main><div class="intro"><div class="kicker">THZH Alice 24.1　/　Windows 工作台 1.7.0</div>
<h1>在 Alice 里打开课序</h1>
<p>在「课序」里打开工作台，导入预选课表、按专业排课、挑老师或补选。已装好独立页版的同学，可以直接开始。</p>
<div class="downloads">{links}</div></div>{''.join(content)}
<footer>截图来自隔离测试。课程清单依据公开修读计划生成，不代表个人选课结果。点图可放大查看。</footer>
</main></div><dialog aria-label="放大截图"><div class="head"><span></span><button type="button">关闭</button></div><img alt=""></dialog>
<script>{(HERE / 'guide.js').read_text('utf-8')}</script></body></html>"""
assert html.count('src="data:image/png;') == 9
out = DEST / 'KeXu-Alice-Guide.html'
out.write_text(html, encoding='utf-8', newline='\n')
print(out, out.stat().st_size)
