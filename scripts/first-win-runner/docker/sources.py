"""Turns the files a prospect sent into plain text the independent tester can read.

Uses Python's standard library, plus pdftotext for PDFs and xlrd for old Excel files. Never runs anything from a file.
"""
import re
import subprocess
import sys
import zipfile
from pathlib import Path
from xml.etree import ElementTree

MAX_XML = 40_000_000
MAX_TEXT = 2_000_000
S = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
R = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"
W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"


def xml(book, name):
    if book.getinfo(name).file_size > MAX_XML:
        raise ValueError("too large")
    data = book.read(name)
    if b"<!DOCTYPE" in data or b"<!ENTITY" in data:
        raise ValueError("unexpected document type")
    return ElementTree.fromstring(data)


def words(node, tag):
    return "".join(part.text or "" for part in node.iter(tag))


def column(ref):
    n = 0
    for letter in re.match(r"[A-Z]*", ref).group():
        n = n * 26 + ord(letter) - 64
    return n


def xlsx(path):
    out = []
    with zipfile.ZipFile(path) as book:
        names = set(book.namelist())
        shared = []
        if "xl/sharedStrings.xml" in names:
            shared = [words(item, S + "t") for item in xml(book, "xl/sharedStrings.xml").iter(S + "si")]
        links = {link.get("Id"): link.get("Target") for link in xml(book, "xl/_rels/workbook.xml.rels")}
        for sheet in xml(book, "xl/workbook.xml").iter(S + "sheet"):
            target = links[sheet.get(R + "id")].lstrip("/")
            target = target if target.startswith("xl/") else "xl/" + target
            if target not in names:
                continue
            out.append(f"## Sheet: {sheet.get('name')}")
            for row in xml(book, target).iter(S + "row"):
                cells = {}
                for cell in row.iter(S + "c"):
                    value = cell.find(S + "v")
                    text = words(cell, S + "t") if value is None else value.text or ""
                    if cell.get("t") == "s" and value is not None:
                        text = shared[int(text)]
                    cells[column(cell.get("r", "")) or len(cells) + 1] = text
                last = min(max(cells, default=0), 500)
                out.append(f"row {row.get('r')}: " + " | ".join(cells.get(i, "") for i in range(1, last + 1)))
    out.append("(Excel stores dates as day numbers: day 1 is January 1, 1900. 46023 is January 1, 2026.)")
    return "\n".join(out)


def docx(path):
    with zipfile.ZipFile(path) as book:
        return "\n".join(words(p, W + "t") for p in xml(book, "word/document.xml").iter(W + "p"))


def pdf(path):
    run = subprocess.run(["pdftotext", "-layout", str(path), "-"], capture_output=True, timeout=60, check=True)
    return run.stdout.decode("utf-8", "replace")


def xls(path):
    # Often a web page or a plain table saved with an old Excel name.
    if path.read_bytes()[:4] != b"\xd0\xcf\x11\xe0":
        return path.read_bytes().decode("utf-8-sig", "replace")
    import xlrd

    out = []
    for sheet in xlrd.open_workbook(str(path)).sheets():
        out.append(f"## Sheet: {sheet.name}")
        for i in range(sheet.nrows):
            out.append(f"row {i + 1}: " + " | ".join(str(value) for value in sheet.row_values(i)[:500]))
    out.append("(Excel stores dates as day numbers: day 1 is January 1, 1900. 46023 is January 1, 2026.)")
    return "\n".join(out)


PICTURES = {".png", ".jpg", ".jpeg"}
READERS = {".xlsx": xlsx, ".xls": xls, ".docx": docx, ".pdf": pdf}

if __name__ == "__main__":
    source, target = Path(sys.argv[1]), Path(sys.argv[2])
    target.mkdir(parents=True, exist_ok=True)
    for path in sorted(source.iterdir()) if source.is_dir() else []:
        if path.suffix.lower() in PICTURES:
            (target / path.name).write_bytes(path.read_bytes())
            continue
        try:
            read = READERS.get(path.suffix.lower())
            text = read(path) if read else path.read_bytes().decode("utf-8-sig", "replace")
        except Exception:
            text = "This file could not be turned into text."
        (target / f"{path.name}.txt").write_text(text[:MAX_TEXT], encoding="utf-8")
