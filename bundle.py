"""Build the single-file Orbstat frontend (requires the live API) using only the Python standard library."""
from base64 import b64encode
from pathlib import Path

root = Path(__file__).resolve().parent


def data_url(path, mime):
    return f"data:{mime};base64," + b64encode((root / path).read_bytes()).decode()


html = (root / "index.html").read_text()
css = (root / "style.css").read_text()
for font in (root / "fonts").glob("*.woff2"):
    path = font.relative_to(root).as_posix()
    css = css.replace(path, data_url(path, "font/woff2"))
html = html.replace("orb.svg", data_url("orb.svg", "image/svg+xml"))
license_text = "\n".join(f.read_text() for f in sorted((root / "fonts").glob("LICENSE*")))
html = html.replace('<link rel="stylesheet" href="style.css" />',
                    f"<style>/*{license_text}*/\n{css}</style>")
for source in ("orbs.js", "app.js"):
    tag = f'<script defer src="{source}"></script>'
    assert tag in html
    html = html.replace("    " + tag + "\n", "").replace(
        "</body>", f"<script>\n{(root / source).read_text()}\n</script>\n</body>"
    )
(root / "dist").mkdir(exist_ok=True)
(root / "dist/Orbstat.html").write_text(html)
