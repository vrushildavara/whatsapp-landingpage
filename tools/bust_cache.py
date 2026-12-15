"""Stamp every local stylesheet and script link with a content hash
(styles.css -> styles.css?v=1a2b3c4d), so a browser that cached an older
copy fetches the new one as soon as the file changes.

Run it last, after tools/build_pages.py and tools/build_i18n.py:

    python tools/bust_cache.py

It rewrites every .html file in the site (generated and hand-written) and
is safe to run again: an existing ?v= is replaced, line endings are kept.
"""
import hashlib
import io
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SKIP_DIRS = {".git", ".gstack", ".vercel", "node_modules", "assets", "api", "tools", "i18n"}
# href="...x.css", src="...x.js", and the "script.js" entry in the home
# page's loader array. Vendor scripts are already versioned by file name.
REF = re.compile(r'''(?P<pre>(?:href|src)=")(?P<url>[^"?#:]+\.(?:css|js))(?:\?v=\w+)?(?P<post>")'''
                 r'''|(?P<pre2>\[")(?P<url2>/?script\.js)(?:\?v=\w+)?(?P<post2>")''')

_hashes = {}


def digest(path):
    if path not in _hashes:
        with open(path, "rb") as f:
            _hashes[path] = hashlib.md5(f.read()).hexdigest()[:8]
    return _hashes[path]


def resolve(page_dir, url):
    if url.startswith("/"):
        return os.path.join(ROOT, url.lstrip("/"))
    return os.path.normpath(os.path.join(page_dir, url))


def stamp(html, page_dir):
    def sub(m):
        pre, url, post = (m.group("pre"), m.group("url"), m.group("post")) if m.group("url") else \
                         (m.group("pre2"), m.group("url2"), m.group("post2"))
        target = resolve(page_dir, url)
        if not os.path.isfile(target):
            return m.group(0)  # not a local file (or missing): leave it alone
        return "%s%s?v=%s%s" % (pre, url, digest(target), post)
    return REF.sub(sub, html)


def main():
    changed = 0
    for dirpath, dirnames, filenames in os.walk(ROOT):
        dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS and not d.startswith(".")]
        for name in filenames:
            if not name.endswith(".html"):
                continue
            path = os.path.join(dirpath, name)
            src = io.open(path, encoding="utf-8", newline="").read()
            out = stamp(src, dirpath)
            if out != src:
                io.open(path, "w", encoding="utf-8", newline="").write(out)
                changed += 1
    print("bust_cache: stamped %d pages" % changed)


if __name__ == "__main__":
    # Self-check: relative and absolute links get the same file's hash, and a
    # second pass changes nothing.
    demo = '<link href="styles.css"><script src="/site.js"></script>["script.js", ""]'
    once = stamp(demo, ROOT)
    assert once.count("?v=") == 3 and stamp(once, ROOT) == once, once
    main()
