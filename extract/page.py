"""Make a standalone page: an HTML page of web/ or maquettes/ with its styles,
its scripts and a model inlined, so that it opens from a file, with no server."""

import json
import os
import re


def standalone_page(model, page):
    """The page at path `page`, its local stylesheets and scripts inlined, and the
    model put in place of the marker /*__ARIANE_MODEL__*/null, or in the block of data
    #embedded. The modules of the application, which open other projects, are left out,
    with the content policy that is made for them."""
    base = os.path.dirname(os.path.abspath(page))
    with open(page, encoding="utf-8") as fh:
        html = fh.read()

    def read(name):
        with open(os.path.join(base, name), encoding="utf-8") as fh:
            return fh.read()

    html = re.sub(r'<link rel="stylesheet" href="([^":]+)">',
                  lambda m: "<style>\n" + read(m.group(1)) + "</style>", html)
    html = re.sub(r'<script src="([^":]+)"></script>',
                  lambda m: "<script>\n" + read(m.group(1)).replace("</script", "<\\/script") + "</script>", html)
    html = re.sub(r'<script type="module" src="[^":]+"></script>\n?|<meta http-equiv="Content-Security-Policy"[^>]*>\n?', "", html)
    data = json.dumps(model, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    marks = ("/*__ARIANE_MODEL__*/null", '<script type="application/json" id="embedded">null')
    return html.replace(marks[0], data).replace(marks[1], marks[1][:-4] + data.replace("<", "\\u003c"))
