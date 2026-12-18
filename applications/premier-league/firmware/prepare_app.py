"""Check drum data and stage the controller web assets with the application layout."""
from pathlib import Path
import shutil
import subprocess
import sys

Import("env")

project = Path(env.subst("$PROJECT_DIR"))
controller = project.parents[2] / "firmware" / "controller"
subprocess.run([sys.executable, str(project / "generate_drums.py"), "--check"], check=True)
data = Path(env.subst("$PROJECT_DATA_DIR"))
data.mkdir(parents=True, exist_ok=True)
shutil.copyfile(project / "board.json", data / "board.json")
for filename in ("index.html.gz", "style.css.gz", "app.js.gz"):
    shutil.copyfile(controller / "data" / filename, data / filename)
