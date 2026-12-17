"""อัปเดตตัวล็อก (CSP) ใน index.html ให้ตรงกับสคริปต์ปัจจุบัน — รันทุกครั้งที่แก้ index.html"""
import re, hashlib, base64
s = open('index.html', encoding='utf-8').read()
js = re.search(r'<script type="module">(.*?)</script>', s, re.S).group(1)
h = base64.b64encode(hashlib.sha256(js.encode()).digest()).decode()
csp = (f"default-src 'none'; script-src 'self' 'sha256-{h}' 'wasm-unsafe-eval'; worker-src blob:; connect-src 'self'; "
       "img-src 'self' blob: data:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; font-src 'self'; base-uri 'none'; form-action 'none'")
tag = f'<meta http-equiv="Content-Security-Policy" content="{csp}">'
s = re.sub(r'<meta http-equiv="Content-Security-Policy"[^>]*>', lambda m: tag, s) if 'Content-Security-Policy' in s else s.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n' + tag, 1)
open('index.html', 'w', encoding='utf-8').write(s)
