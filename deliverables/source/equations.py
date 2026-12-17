"""MathML -> Office equations (OMML), with the stylesheet that comes with Microsoft Office."""
import json
from pathlib import Path

from lxml import etree

HERE = Path(__file__).resolve().parent / "figures"
XSL = r"C:\Program Files\Microsoft Office\root\Office16\MML2OMML.XSL"
transform = etree.XSLT(etree.parse(XSL))
data = json.loads((HERE / "mathml.json").read_text(encoding="utf8"))
out = {}
for key, mathml in data["mathml"].items():
    tree = etree.fromstring(mathml.encode())
    for node in tree.xpath("//*[local-name()='semantics']"):  # keep only the formula itself
        node.getparent().replace(node, node[0])
    for row in tree.xpath("//*[local-name()='mrow']"):  # |x| and (x) as real brackets, so Office sizes and spaces them well
        first, last = (row[0], row[-1]) if len(row) > 2 else (None, None)
        if first is not None and all(m.tag.endswith("}mo") and m.get("fence") == "true" for m in (first, last)) and last.text:
            row.tag = row.tag.replace("mrow", "mfenced")
            row.attrib.update({"open": first.text.replace("\u2223", "|"), "close": last.text.replace("\u2223", "|"), "separators": ""})
            row.remove(first), row.remove(last)
            inner = etree.Element(row.tag.replace("mfenced", "mrow"))
            inner.extend(list(row))
            row.append(inner)
    out[key] = etree.tostring(transform(tree).getroot(), encoding="unicode")
(HERE / "omml.json").write_text(json.dumps(out), encoding="utf8")
print(len(out), "equations")
