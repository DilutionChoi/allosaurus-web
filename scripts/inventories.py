"""Build the static Allosaurus inventories and reference clip with Python 3."""

import argparse
import hashlib
import io
import json
import tarfile
import unicodedata
from collections import Counter
from pathlib import Path
from urllib.request import urlopen


PUBLIC = Path(__file__).resolve().parents[1] / "public"
ARCHIVE = "https://github.com/xinjli/allosaurus/releases/download/v1.0/uni2005.tar.gz"
ARCHIVE_SHA256 = "7dc4f20802012f64ac07deb04ade263f199c839521e58eae83c99d79028fc4de"
SAMPLE = (
    "https://raw.githubusercontent.com/xinjli/allosaurus/"
    "d9f1adaf47d3b3765b41f4177da62a051516d636/sample.wav"
)
SAMPLE_SHA256 = "110f0f46975909b83025112ee1864fdfba85be90efffd848f8e264c138093bec"


def read_source(path, url, expected):
    if path:
        data = path.read_bytes()
    else:
        with urlopen(url, timeout=90) as response:
            data = response.read()
    if hashlib.sha256(data).hexdigest() != expected:
        raise ValueError(f"Unexpected SHA-256 for {path or url}")
    return data


def sort_key(row):
    name = unicodedata.normalize("NFD", row["name"].casefold())
    return "".join(c for c in name if not unicodedata.combining(c)), row["code"]


def inventories(archive):
    # Read only the model's text tables. No extraction or model execution is needed.
    with tarfile.open(fileobj=io.BytesIO(archive), mode="r:gz") as tar:
        tables = {
            item.name: tar.extractfile(item).read().decode("utf-8")
            for item in tar
            if item.isfile() and (
                item.name in ("uni2005/phone.txt", "uni2005/inventory/index.json")
                or (item.name.startswith("uni2005/inventory/") and item.name.endswith(".txt"))
            )
        }
    index = json.loads(tables["uni2005/inventory/index.json"])
    counts = Counter(row["ISO6393"].lower() for row in index)
    domain = [line.split()[0] for line in tables["uni2005/phone.txt"].splitlines()]
    result = []
    for row in index:
        iso = row["ISO6393"].lower()
        glotto = row["GlottoCode"].lower()
        # Modern Aramaic has neither ID in the original index. Keep its NA marker.
        if iso == "na":
            code = glotto
        elif counts[iso] > 1:
            code = f"{iso}-{glotto}"
        else:
            code = iso
        table = tables["uni2005/inventory/" + row["phonelists"]]
        attested = {line.split()[0] for line in table.splitlines()}
        # Allosaurus UnitMask.create_mask with approximation disabled. CTC blank
        # is always available and handled separately by the decoder.
        phones = [phone for phone in domain if phone in attested]
        entry = {"code": code, "name": row["LanguageName"], "phones": phones}
        if iso != "na":
            entry["iso"] = iso
        if glotto != "na":
            entry["glottocode"] = glotto
        result.append(entry)
    if len(set(row["code"] for row in result)) != len(index):
        raise ValueError("Inventory identifiers are not unique")
    return sorted(result, key=sort_key)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path, help="Local uni2005.tar.gz instead of GitHub")
    parser.add_argument("--sample", type=Path, help="Local sample.wav instead of GitHub")
    args = parser.parse_args()
    rows = inventories(read_source(args.archive, ARCHIVE, ARCHIVE_SHA256))
    clip = read_source(args.sample, SAMPLE, SAMPLE_SHA256)
    PUBLIC.mkdir(exist_ok=True)
    (PUBLIC / "inventories.json").write_bytes(
        (json.dumps(rows, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8")
    )
    (PUBLIC / "sample.wav").write_bytes(clip)
    print(f"Wrote {len(rows)} inventories and sample.wav to {PUBLIC}")


if __name__ == "__main__":
    main()
