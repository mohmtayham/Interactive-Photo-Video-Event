
import os
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUTPUT = ROOT.parent / f"{ROOT.name}.zip"

# Runtime data and generated files should not be included in the project archive.
EXCLUDED_DIRS = {
    ".git",
    "node_modules",
    ".next",
    "dist",
    "coverage",
    ".cache",
    "__pycache__",
    "data",
    "uploads",
}

EXCLUDED_FILES = {
    ".DS_Store",
    "Thumbs.db",
}


def should_exclude(path):
    parts = path.parts
    name = path.name
    if any(part in EXCLUDED_DIRS for part in parts):
        return True

    if name in EXCLUDED_FILES:
        return True

    # Keep the safe template, but never package local environment settings.
    if name == ".env" or name.startswith(".env."):
        if name != ".env.example":
            return True

    if name.endswith((".log", ".pyc")):
        return True

    return False


def main():
    with zipfile.ZipFile(
        OUTPUT, "w", compression=zipfile.ZIP_DEFLATED
    ) as archive:
        count = 0
        for current_dir, directories, filenames in os.walk(ROOT):
            current_path = Path(current_dir)
            directories[:] = sorted(
                directory
                for directory in directories
                if directory not in EXCLUDED_DIRS
            )

            for filename in sorted(filenames):
                source = current_path / filename
                relative = source.relative_to(ROOT)
                if should_exclude(relative) or source.is_symlink():
                    continue

                archive.write(source, relative.as_posix())
                count += 1

    print(f"ZIP created: {OUTPUT}")
    print(f"Files included: {count}")
    print("Secrets, dependencies, and runtime data were not included.")


if __name__ == "__main__":
    main()
