"""Extract review candidates from a legitimately obtained public HTML snapshot.

This tool never fetches pages. It records headings and links for human review.
"""
import argparse
import hashlib
import json
import re
from html.parser import HTMLParser
from pathlib import Path

class Snapshot(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.active = None
        self.parts = []
        self.headings = []
        self.links = []
        self.title = ""
        self.description = ""
        self.canonical = ""

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag in ("title", "h1", "h2", "h3"):
            self.active, self.parts = tag, []
        if tag == "meta" and a.get("name") == "description":
            self.description = a.get("content", "")
        if tag == "link" and a.get("rel") == "canonical":
            self.canonical = a.get("href", "")
        if tag == "a" and a.get("href"):
            self.links.append(a["href"])

    def handle_data(self, data):
        if self.active:
            self.parts.append(data)

    def handle_endtag(self, tag):
        if tag == self.active:
            text = " ".join("".join(self.parts).split())
            if tag == "title":
                self.title = text
            elif text:
                self.headings.append({"level": tag, "text": text})
            self.active, self.parts = None, []

def main():
    p = argparse.ArgumentParser()
    p.add_argument("snapshot", type=Path)
    p.add_argument("--url", required=True)
    p.add_argument("--source-id", required=True)
    p.add_argument("--technique-headings", choices=["h1","h2","h3"], required=True)
    p.add_argument("--output", type=Path, default=Path("data/staging/extracted"))
    a = p.parse_args()
    raw = a.snapshot.read_bytes()
    doc = Snapshot()
    doc.feed(raw.decode("utf-8", errors="replace"))
    a.output.mkdir(parents=True, exist_ok=True)
    (a.output / "snapshot.html").write_bytes(raw)
    meta = {"source_id": a.source_id, "url": a.url, "title": doc.title,
            "description": doc.description, "canonical": doc.canonical,
            "links": sorted(set(doc.links)), "headings": doc.headings,
            "snapshot_sha256": hashlib.sha256(raw).hexdigest()}
    (a.output / "discovery.json").write_text(json.dumps(meta, indent=2) + "\n")
    nodes, seen = [], set()
    for h in doc.headings:
        if h["level"] != a.technique_headings:
            continue
        name = h["text"]
        key = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
        if not key or key in seen:
            continue
        seen.add(key)
        nodes.append({"id": "CANDIDATE-" + key.upper(), "label": "Technique",
                      "name": name, "canonical_name": name, "category": "",
                      "applicability": "unknown", "source_id": a.source_id,
                      "source_url": a.url, "source_title": doc.title,
                      "source_locator": h["level"] + ": " + name,
                      "extraction_method": "html_heading", "verification_status": "Unverified"})
    (a.output / "candidates.json").write_text(json.dumps({"nodes": nodes, "relationships": []}, indent=2) + "\n")
    print(f"Extracted {len(nodes)} heading candidates. Review names, categories and links before staging.")

if __name__ == "__main__":
    main()
