"""Bundle Linux CPython, locked production wheels and the API for Netlify."""

import subprocess
from pathlib import Path
from shutil import copy2

root = Path(__file__).resolve().parents[2]
local = root / ".local"
local.mkdir(exist_ok=True)
runtime = local / "netlify-runtime"
deps = local / "netlify-deps"
output = local / "offbeat-runtime"


def run(*args):
    subprocess.run(args, check=True, cwd=root)


run("npm", "--prefix", "frontend", "run", "build")
run(
    "uv",
    "python",
    "install",
    "cpython-3.13.11-linux-x86_64-gnu",
    "--install-dir",
    runtime,
    "--no-bin",
)
requirements = local / "production-requirements.txt"
run(
    "uv",
    "export",
    "--directory",
    "backend",
    "--frozen",
    "--no-dev",
    "--no-emit-project",
    "--no-emit-workspace",
    "--output-file",
    requirements,
    "--quiet",
)
run(
    "uv",
    "pip",
    "sync",
    "--target",
    deps,
    "--python-version",
    "3.13",
    "--python-platform",
    "x86_64-manylinux_2_34",
    "--only-binary",
    ":all:",
    "--require-hashes",
    requirements,
)

python = runtime / "cpython-3.13.11-linux-x86_64-gnu"
stdlib = Path("lib/python3.13")


def include(file, name):
    destination = output / name
    destination.parent.mkdir(exist_ok=True, parents=True)
    copy2(file, destination)


include(root / "scripts/netlify/entrypoint.py", "backend/entrypoint.py")
include(python / "bin/python3.13", "bin/python3.13")
include("/usr/share/zoneinfo/Asia/Kolkata", "zoneinfo/Asia/Kolkata")
for source, target in [(python / stdlib, stdlib), (deps, stdlib / "site-packages")]:
    for file in sorted(source.rglob("*")):
        rel = file.relative_to(source)
        if (
            not file.is_file()
            or "__pycache__" in rel.parts
            or rel.parts[0]
            in {
                "site-packages",
                "bin",
                "ensurepip",
                "idlelib",
                "tkinter",
                "turtledemo",
            }
            or file.name.startswith(".")
        ):
            continue
        include(file, target / rel)
for pattern in [
    "app.py",
    "seed.py",
    "database.py",
    "dependencies.py",
    "models.py",
    "schemas.py",
    "routes/*.py",
    "services/*.py",
]:
    for file in (root / "backend").glob(pattern):
        include(file, file.relative_to(root))
