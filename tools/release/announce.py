"""Post a published release to the project Discord (#announcements) through a channel webhook.

    python tools/release/announce.py <tag>              # post (needs DISCORD_RELEASES_WEBHOOK, gh)
    python tools/release/announce.py <tag> --dry-run    # print the message instead

Run by .github/workflows/release.yml after publish, and by release-announce.yml to (re)announce an
existing release by hand. The webhook URL is a secret: anyone holding it can post to the channel.
A missing webhook is a warning, never a failed release. Standard library only (Python 3.11+).
"""
import argparse, json, os, subprocess, sys, urllib.request

PRERELEASE_COLOR = 0xE67E22
RELEASE_COLOR = 0x2ECC71
STATUS_MAX = 300      # the status line can be long (PCB bring-up details)
PARAGRAPH_MAX = 600


def clip(text, limit):
    return text if len(text) <= limit else text[: limit - 1].rstrip() + "…"


def summary(body):
    """The status line and the first prose paragraph of the release notes (the templates put the
    status line first, then an optional > note, then the summary prose, then tables and ## sections)."""
    blocks = [b.strip() for b in body.replace("\r\n", "\n").split("\n\n") if b.strip()]
    if not blocks:
        return ""
    status, rest = blocks[0], blocks[1:]
    prose = next((b for b in rest if not b.startswith((">", "|", "#", "-", "*", "```"))), "")
    parts = [clip(status, STATUS_MAX)]
    if prose:
        parts.append(clip(" ".join(prose.split()), PARAGRAPH_MAX))
    return "\n\n".join(parts)


def payload(release):
    prerelease = release["isPrerelease"]
    return {
        "username": "split-flap releases",
        "content": "New pre-release" if prerelease else "New release",
        "allowed_mentions": {"parse": []},   # release notes must never ping @everyone or a role
        "embeds": [{
            "title": clip(release["name"] or release["tagName"], 256),
            "url": release["url"],
            "description": summary(release["body"] or ""),
            "color": PRERELEASE_COLOR if prerelease else RELEASE_COLOR,
            "footer": {"text": release["tagName"]},
        }],
    }


def fetch(tag):
    out = subprocess.run(
        ["gh", "release", "view", tag, "--json", "name,tagName,url,isPrerelease,isDraft,body"],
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
