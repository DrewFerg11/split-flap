"""The controller release a build's controller code comes from.

The newest `fw/controller/v*` tag in the history, with "+" appended when the controller code (lib, src, web
assets, shared protocol) differs from that tag, committed or not. An app build shows it as "controller
0.1.0-rc.5", and the catalog records it so the Update page can list it before installing. "unknown" when
there is no tag (a shallow clone, or a checkout without tags).
"""

import subprocess

CODE = ["firmware/controller", "firmware/shared", ":(exclude)*.md", ":(exclude)firmware/controller/test"]


def controller_base(cwd="."):
    def git(*args):
        return subprocess.run(["git", "-C", str(cwd), *args], capture_output=True, text=True, check=False)

    root = git("rev-parse", "--show-toplevel").stdout.strip()
    tag = git("describe", "--tags", "--abbrev=0", "--match", "fw/controller/v*", "HEAD").stdout.strip()
    if not root or not tag:
        return "unknown"
    changed = subprocess.run(["git", "-C", root, "diff", "--quiet", tag, "--", *CODE],
                             capture_output=True, check=False).returncode == 1
    return tag.rsplit("/v", 1)[1] + ("+" if changed else "")


if __name__ == "__main__":
    print(controller_base())
