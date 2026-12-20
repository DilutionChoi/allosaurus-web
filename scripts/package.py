"""Package the built offline app and its source without local configuration."""

from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
FILES = (
    ".gitignore", "LICENSE", "README.md", "run.py", "index.html",
    "package.json", "package-lock.json", "tsconfig.json", "vite.config.ts",
)
DIRECTORIES = ("src", "scripts", "public", "dist")


def main():
    if not (ROOT / "dist/model/model.onnx").is_file() or not (ROOT / "dist/index.html").is_file():
        raise SystemExit("Run npm run build before packaging.")
    output = ROOT / "Allosaurus-Web.zip"
    paths = [ROOT / filename for filename in FILES]
    for directory in DIRECTORIES:
        paths.extend(
            path for path in sorted((ROOT / directory).rglob("*"))
            if path.is_file() and not path.is_symlink()
            and not any(part.startswith(".") or part == "__pycache__" for part in path.relative_to(ROOT).parts)
        )
    with ZipFile(output, "w", ZIP_DEFLATED) as archive:
        for path in paths:
            archive.write(path, Path("Allosaurus-Web") / path.relative_to(ROOT))
    print(f"{output.name} ({output.stat().st_size / 1_000_000:.1f} MB)")


if __name__ == "__main__":
    main()
