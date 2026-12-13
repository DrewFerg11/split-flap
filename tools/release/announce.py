"""Post a published release to the project Discord (#announcements) through a channel webhook.

    python tools/release/announce.py <tag>              # post (needs DISCORD_RELEASES_WEBHOOK, gh)
    python tools/release/announce.py <tag> --dry-run    # print the message instead

Run by .github/workflows/release.yml after publish, and by release-announce.yml to (re)announce an
existing release by hand. The webhook URL is a secret: anyone holding it can post to the channel.
A missing webhook is a warning, never a failed release. Standard library only (Python 3.11+).
"""
import argparse, json, os, re, subprocess, sys, urllib.request


REPO_URL = "https://github.com/DrewFerg11/split-flap"
DOCS = "https://drewferg11.github.io/split-flap/"
FIRMWARE_GUIDE = DOCS + "guide/firmware/"
# Per release type: the author line (with an emoji) and the embed colour.
TYPES = {
    "pcb": ("🧩 PCB", 0x2E7D32),
    "hw": ("🛠️ Hardware", 0xF57C00),
    "fw": ("💾 Firmware", 0x1E88E5),
    "app": ("📺 Application", 0x8E24AA),
}
STATUS_MAX = 250      # the status line can be long (PCB bring-up details)
PARAGRAPH_MAX = 350
GALLERY_MAX = 3       # 3 = one large render with two smaller images beside it (4 = equal small tiles)
IMG_RE = re.compile(r'<img\s[^>]*src="(https://[^"]+)"')


def clip(text, limit):
    return text if len(text) <= limit else text[: limit - 1].rstrip() + "…"


def sections(body):
    """(status line, first prose paragraph) of the release notes. The templates put the status line
    first, then an optional > note, then the summary prose, then images, tables and ## sections."""
    blocks = [b.strip() for b in body.replace("\r\n", "\n").split("\n\n") if b.strip()]
    if not blocks:
        return "", ""
    prose = next((b for b in blocks[1:] if not b.startswith((">", "|", "#", "-", "*", "<", "```"))), "")
    return clip(blocks[0], STATUS_MAX), sentences(" ".join(prose.split()), PARAGRAPH_MAX)


def sentences(text, limit):
    """Whole sentences up to limit; clip mid-sentence only if the first sentence is already too long."""
    if len(text) <= limit:
        return text
    end = text.rfind(". ", 0, limit)
    return text[: end + 1] if end > 0 else clip(text, limit)


def images(body):
    """The release's images in page order (3D render, top, bottom, ..., then photos)."""
    seen = []
    for url in IMG_RE.findall(body):
        if url not in seen:
            seen.append(url)
    return seen[:GALLERY_MAX]


def payload(release):
    tag = release["tagName"]
    kind, version = tag.split("/", 1)[0], tag.rsplit("/", 1)[-1]
    author, color = TYPES.get(kind, ("Release", 0x95A5A6))
    status, prose = sections(release["body"] or "")
    links = [f"[Release notes]({release['url']})"]
    links.append(f"[Firmware guide]({FIRMWARE_GUIDE})" if kind in ("fw", "app") else f"[Docs]({DOCS})")
    fields = []
    if status:
        fields.append({"name": "Status", "value": status, "inline": False})
    fields += [
        {"name": "Version", "value": f"`{version}`" + (" · pre-release" if release["isPrerelease"] else ""), "inline": True},
        {"name": "Links", "value": " · ".join(links), "inline": True},
    ]
    main = {
        "author": {"name": author, "url": REPO_URL},
        "title": clip(release["name"] or tag, 256),
        "url": release["url"],
        "description": prose,
        "color": color,
        "fields": fields,
        "footer": {"text": tag},
    }
    if release.get("publishedAt"):
        main["timestamp"] = release["publishedAt"]
    pictures = images(release["body"] or "")
    if pictures:
        main["image"] = {"url": pictures[0]}
    # Embeds sharing the main embed's url are merged by Discord into one image gallery.
    gallery = [{"url": release["url"], "image": {"url": u}} for u in pictures[1:]]
    return {
        "username": "split-flap releases",
        "allowed_mentions": {"parse": []},   # release notes must never ping @everyone or a role
        "embeds": [main, *gallery],
    }


def fetch(tag):
    out = subprocess.run(
        ["gh", "release", "view", tag, "--json", "name,tagName,url,isPrerelease,isDraft,publishedAt,body"],
        check=True, capture_output=True, text=True, encoding="utf-8",
    ).stdout
    return json.loads(out)


def post(webhook, message):
    request = urllib.request.Request(
        webhook + "?wait=true",
        data=json.dumps(message).encode(),
        headers={"Content-Type": "application/json", "User-Agent": "split-flap-release-announce"},
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        return response.status


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("tag")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args(argv)

    release = fetch(args.tag)
    if release["isDraft"]:
        print(f"{args.tag} is a draft; not announcing")
        return 0
    message = payload(release)
    if args.dry_run:
        print(json.dumps(message, indent=2, ensure_ascii=False))
        return 0

    webhook = os.environ.get("DISCORD_RELEASES_WEBHOOK", "").strip()
    if not webhook:
        print("::warning::DISCORD_RELEASES_WEBHOOK is not set; release not announced on Discord")
        return 0
    status = post(webhook, message)
    print(f"Announced {args.tag} on Discord (HTTP {status})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
