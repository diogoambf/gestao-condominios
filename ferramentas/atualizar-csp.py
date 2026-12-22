"""Atualiza a política de segurança (CSP) do index.html.

A política só deixa correr o script principal se ele for exatamente o que foi publicado.
Corre isto depois de qualquer alteração ao script:  python3 ferramentas/atualizar-csp.py
Com --verificar, só confirma (devolve erro se estiver desatualizada).
"""
import base64, hashlib, pathlib, re, sys

f = pathlib.Path(__file__).parent.parent / "index.html"
s = f.read_text(encoding="utf-8")
scripts = re.findall(r"<script>(.*?)</script>", s, re.S)
assert len(scripts) == 2, "esperava 2 scripts: o do cabeçalho e o principal"
h = "sha256-" + base64.b64encode(hashlib.sha256(scripts[1].encode()).digest()).decode()
novo = re.sub(r"'sha256-[^']*'", f"'{h}'", s, count=1)
if "--verificar" in sys.argv:
    sys.exit(0 if novo == s else "CSP desatualizada: corre ferramentas/atualizar-csp.py")
f.write_text(novo, encoding="utf-8")
print(h)
