#!/usr/bin/env python3
"""Read-only HLS SEO audit: every source sitemap route, metadata, schema, and robots."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import sys
from urllib.error import HTTPError
from urllib.parse import urlparse
from urllib.request import Request, urlopen
import urllib.robotparser
import xml.etree.ElementTree as ET

BASE = "https://www.hlssecurity.pk"
ROOT = Path(__file__).resolve().parents[1]
NS = "{http://www.sitemaps.org/schemas/sitemap/0.9}"
RETIRED = re.compile(r"https?://(?:www\.)?hlssecurity\.[c]o(?:[/:\"\s]|$)", re.I)


class Head(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links, self.meta, self.schemas = [], [], []
        self.schema_text = None

    def handle_starttag(self, tag, attrs):
        data = dict(attrs)
        if tag == "link":
            self.links.append(data)
        elif tag == "meta":
            self.meta.append(data)
        elif tag == "script" and data.get("type") == "application/ld+json":
            self.schema_text = ""

    def handle_data(self, data):
        if self.schema_text is not None:
            self.schema_text += data

    def handle_endtag(self, tag):
        if tag == "script" and self.schema_text is not None:
            self.schemas.append(json.loads(self.schema_text))
            self.schema_text = None

    def values(self, attr, name):
        return [m.get("content") for m in self.meta if m.get(attr) == name]


def fetch(url):
    request = Request(url, headers={"User-Agent": "HLS-SEO-Validation/1.0"})
    try:
        with urlopen(request, timeout=30) as response:
            return response.status, response.url, response.read().decode("utf-8", "replace")
    except HTTPError as error:
        return error.code, error.url, error.read().decode("utf-8", "replace")


def schema_urls(value):
    if isinstance(value, dict):
        for child in value.values():
            yield from schema_urls(child)
    elif isinstance(value, list):
        for child in value:
            yield from schema_urls(child)
    elif isinstance(value, str) and value.startswith(("http://", "https://")):
        yield value


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default=BASE, help="HTTP endpoint to check; canonical origin remains the production .pk www host")
    parser.add_argument("--report", type=Path)
    args = parser.parse_args()
    endpoint = args.base.rstrip("/")
    source_xml = ET.parse(ROOT / "client/public/sitemap.xml")
    expected_urls = [node.text for node in source_xml.iter(f"{NS}loc")]
    paths = [urlparse(url).path for url in expected_urls]
    assert expected_urls and len(set(expected_urls)) == len(paths)
    assert expected_urls == [BASE + path for path in paths]

    def check(path):
        result = {"path": path, "expected_canonical": BASE + path, "issues": []}
        try:
            status, final, html = fetch(endpoint + path)
            head = Head()
            head.feed(html)
            canonical = [link.get("href") for link in head.links if "canonical" in link.get("rel", "").split()]
            result.update(status=status, final_url=final, canonicals=canonical, og_urls=head.values("property", "og:url"), old_domain_references=len(RETIRED.findall(html)))
            if status != 200:
                result["issues"].append(f"HTTP {status}")
            if endpoint == BASE and final != BASE + path:
                result["issues"].append("Requested www canonical host/path redirects elsewhere")
            if canonical != [BASE + path]:
                result["issues"].append("Expected exactly one self-referencing .pk canonical")
            if head.values("property", "og:url") != [BASE + path]:
                result["issues"].append("Open Graph URL mismatch")
            if any(value != BASE + path for value in head.values("name", "twitter:url")):
                result["issues"].append("Twitter URL mismatch")
            if result["old_domain_references"]:
                result["issues"].append("Retired domain remains in HTML")
            if any("noindex" in value.lower() for value in head.values("name", "robots")):
                result["issues"].append("Indexable public route is marked noindex")
            graphs = [node for schema in head.schemas for node in schema.get("@graph", [])]
            pages = [node for node in graphs if node.get("@type") in ("WebPage", "ContactPage")]
            if len(pages) != 1 or pages[0].get("url") != BASE + path:
                result["issues"].append("Self-referencing structured-data page URL mismatch")
            urls = list(schema_urls(head.schemas))
            if any(urlparse(url).hostname in ("hlssecurity.pk", "www.hlssecurity.pk") and not url.startswith(BASE) for url in urls) or any(RETIRED.search(url) for url in urls):
                result["issues"].append("Structured-data origin mismatch")
            for image in head.values("property", "og:image") + head.values("name", "twitter:image"):
                if not image.startswith(BASE + "/"):
                    result["issues"].append("Social image origin mismatch")
            if any(RETIRED.search(link.get("href", "")) for link in head.links if link.get("hreflang")):
                result["issues"].append("Retired hreflang URL")
        except Exception as error:
            result["issues"].append(str(error))
        print(("PASS" if not result["issues"] else "FAIL") + " " + path + (": " + "; ".join(result["issues"]) if result["issues"] else ""), flush=True)
        return result

    with ThreadPoolExecutor(max_workers=3) as pool:
        pages = list(pool.map(check, paths))
    extras = []
    for resource in ("sitemap.xml", "robots.txt"):
        item = {"resource": resource, "issues": []}
        try:
            status, final, body = fetch(endpoint + "/" + resource)
            item.update(status=status, final_url=final)
            if status != 200:
                item["issues"].append(f"HTTP {status}")
            if RETIRED.search(body):
                item["issues"].append("Retired domain remains")
            if resource == "sitemap.xml":
                urls = [node.text for node in ET.fromstring(body).iter(f"{NS}loc")]
                item["url_count"] = len(urls)
                if urls != expected_urls:
                    item["issues"].append("Sitemap URLs differ from source canonical routes")
            else:
                if "Sitemap: " + BASE + "/sitemap.xml" not in body:
                    item["issues"].append("Wrong sitemap declaration")
                robots = urllib.robotparser.RobotFileParser()
                robots.parse(body.splitlines())
                if not all(robots.can_fetch("*", BASE + path) for path in paths):
                    item["issues"].append("Important route blocked by robots.txt")
        except Exception as error:
            item["issues"].append(str(error))
        extras.append(item)
    report = {"checked_at_utc": datetime.now(timezone.utc).isoformat(), "endpoint": endpoint, "canonical_origin": BASE, "pages_checked": len(pages), "pages": pages, "resources": extras, "passed": not any(item["issues"] for item in pages + extras)}
    if args.report:
        args.report.parent.mkdir(parents=True, exist_ok=True)
        args.report.write_text(json.dumps(report, indent=2) + "\n")
    print(f"Checked {len(pages)} pages, sitemap, and robots.txt; " + ("all checks passed" if report["passed"] else "issues recorded"))
    return 0 if report["passed"] else 1


if __name__ == "__main__":
    sys.exit(main())
