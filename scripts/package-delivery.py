"""Build a portable source + static-upload + video delivery under 30 MB."""
from pathlib import Path
import json, zipfile, shutil, hashlib
root=Path(__file__).resolve().parent.parent
out=root.parent/'事证-第二题交付'
out.mkdir(exist_ok=True)
source=out/'源码'
if source.exists(): shutil.rmtree(source)
source.mkdir()
root_files=['index.html','styles.css','app.js','data.js','engine.js','server.mjs','package.json','.gitignore','.env.example','README.md']
for name in root_files: shutil.copy2(root/name,source/name)
for name in ['docs','tests','scripts']:
    shutil.copytree(root/name,source/name,ignore=shutil.ignore_patterns('__pycache__','*.pyc'))
# Preserve only the four case PDFs and provenance metadata actually used.
(source/'sources').mkdir()
cat=json.loads((root/'sources/catalogue.json').read_text())
for x in cat: shutil.copy2(root/x['file'],source/x['file'])
for name in ['catalogue.json','hkex-metadata.json','issuer-links.json']:
    shutil.copy2(root/'sources'/name,source/'sources'/name)
(source/'qa').mkdir()
for name in ['unit-results.txt','browser-results.json','static-browser-results.json','evidence-results.json','recording-check.json','product-desktop.png','product-claims.png','product-mobile.png','recording-contact.png','video-results.json','delivery-results.json']:
    if (root/'qa'/name).exists(): shutil.copy2(root/'qa'/name,source/'qa'/name)
(source/'demo').mkdir()
for name in ['storyboard.json','示例证据摘要.md','完整讲解.vtt']:
    if (root/'demo'/name).exists(): shutil.copy2(root/'demo'/name,source/'demo'/name)
shutil.copy2(root/'demo/事证-产品演示.mp4',out/'事证-产品演示.mp4')
shutil.copy2(root/'demo/完整讲解.vtt',out/'完整讲解.vtt')

with zipfile.ZipFile(out/'事证-网站上传包.zip','w',zipfile.ZIP_DEFLATED) as z:
    for name in ['index.html','styles.css','app.js','data.js','engine.js','README.md']:
        z.write(source/name,name)
    for directory in ['sources','docs']:
        for p in (source/directory).rglob('*'):
            if p.is_file(): z.write(p,p.relative_to(source))

(out/'提交检查表.md').write_text('''# 事证｜第二题提交检查表

已完成：可操作Web页面、完整源码与README、约109秒中文演示视频、AI使用记录、测试说明、4份原始PDF与证据目录。

## 提交前补充

- 候选人姓名：由本人填写
- Web产品URL：上传“事证-网站上传包.zip”解压后的内容，填发布平台生成的真实网址
- 源码仓库URL：上传“源码”目录内容后，填实际仓库网址
- 视频：事证-产品演示.mp4
- AI使用记录：源码/docs/AI使用记录.md
- 测试说明：源码/docs/验收说明.md

本包没有代为发布公网或创建远程仓库。Web URL与仓库URL是题目要求，请在提交时填写；本地路径不能替代。

## 最快使用

1. 先打开“使用指南.html”，检查产品和视频。
2. 按“源码/docs/部署说明.md”直接上传静态网站，运行不依赖密钥。
3. 上传源码、填写真实网址，再提交视频与说明。
4. 提交前在网页点击顶部恢复按钮，回到真实历史资料初始集。

## 口头说明可参考

我用一个经过原始文件核验的历史事件，把同事件识别、材料合并、说法类型、四类时间和版本通知跑成完整链路。亮点是每个关键数字与判断均能回到证据，并把“财务预期”和“后续财务影响”的口径差异保留下来。没有模型和授权数据接入时，产品明确使用本地规则；在线模型适配器已实现，但没有虚报模型效果。
''')
(out/'使用指南.html').write_text('''<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>事证 · 完整交付</title><style>*{box-sizing:border-box}body{margin:0;background:#f5f6fb;color:#243149;font:16px/1.8 -apple-system,BlinkMacSystemFont,sans-serif}main{max-width:900px;margin:70px auto;padding:0 28px}small{color:#716bd4;letter-spacing:.15em}h1{font-size:42px;line-height:1.3;margin:18px 0}p{color:#788295}section{background:white;border:1px solid #e6e8f2;border-radius:18px;padding:28px;margin-top:26px}.links{display:flex;flex-wrap:wrap;gap:12px}a{display:inline-block;text-decoration:none;border:1px solid #e0def3;padding:11px 20px;border-radius:9px;color:#625dd7}.primary{background:#625dd7;color:#fff;border-color:#625dd7}h2{font-size:19px;margin:0 0 12px}li{margin:7px 0}.note{font-size:14px;color:#929aa8}code{background:#f1f1f8;padding:3px 6px}</style><main><small>SHIZHENG · EVENT EVIDENCE DESK</small><h1>从一条材料，<br>看清一个事件。</h1><p>投资事件情报与证据时间线 · 第二题完整交付</p><div class="links"><a class="primary" href="源码/index.html">打开可操作产品 →</a><a href="事证-产品演示.mp4">观看109秒演示</a></div><section><h2>先体验，再上传</h2><ol><li>打开产品：看四份真实材料、说法差异和版本；再试录入、关注和虚构沙盒。</li><li>上传网站：解压“事证-网站上传包.zip”，把全部内容放到静态托管平台。无需构建或模型密钥。</li><li>上传源码：将“源码”目录上传到仓库，并把两个真实网址填写到提交检查表。</li></ol><div class="links"><a href="源码/docs/部署说明.md">详细发布步骤</a><a href="提交检查表.md">提交检查表</a><a href="源码/README.md">README</a></div></section><section><h2>已核验的交付</h2><p>29项规则/接口测试与20项浏览器检查通过；4份原始PDF随包保存。主案例为历史资料，截至2025年8月22日。</p><p class="note">当前没有实时抓取或在线模型调用，使用本地规则演示。公网网址和远程仓库需上传后生成。本机网页若受浏览器限制，可在源码目录运行 <code>node server.mjs</code>，再访问说明中的本地网址。</p></section></main></html>''')
manifest=[]
for p in out.rglob('*'):
    if p.is_file() and p.name!='文件校验.json': manifest.append({'file':str(p.relative_to(out)),'bytes':p.stat().st_size,'sha256':hashlib.sha256(p.read_bytes()).hexdigest()})
(out/'文件校验.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2))
zip_path=root.parent/'事证-第二题完整交付.zip'
with zipfile.ZipFile(zip_path,'w',zipfile.ZIP_DEFLATED) as z:
    for p in out.rglob('*'):
        if p.is_file(): z.write(p,Path(out.name)/p.relative_to(out))
assert zip_path.stat().st_size<30_000_000, 'Delivery exceeds 30MB'
print(zip_path,round(zip_path.stat().st_size/1024/1024,2),'MiB')
