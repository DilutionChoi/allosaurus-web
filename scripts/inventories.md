# Language inventories and reference audio

The browser reads the two files in `public/` directly. Regeneration is optional
and uses only the Python 3 standard library.

```sh
python3 scripts/inventories.py
```

To use existing copies of the two upstream files offline, pass
`--archive /path/to/uni2005.tar.gz --sample /path/to/sample.wav`.
The script checks both source files against pinned SHA-256 digests.

## Sources and changes

- [Allosaurus uni2005 release](https://github.com/xinjli/allosaurus/releases/download/v1.0/uni2005.tar.gz).
  The script reads the 2,184 entries in `inventory/index.json` and their
  individual phone lists. It keeps each list's exact intersection with the
  229 labels in `phone.txt`, as in the default
  [Allosaurus mask](https://github.com/xinjli/allosaurus/blob/d9f1adaf47d3b3765b41f4177da62a051516d636/allosaurus/lm/mask.py).
  It preserves the original names and IPA strings, and sorts the entries
  by name. Universal is a separate choice in the app.
- The `code` field identifies a specific inventory. It uses ISO 639-3 for
  unique codes, adds the Glottocode after a hyphen for shared codes, and
  uses the Glottocode alone where ISO 639-3 is absent. The source gives
  Modern Aramaic neither code, so that entry retains the marker `na`.
  The optional `iso` and `glottocode` fields preserve each available
  original identifier for search.
- [Allosaurus sample.wav](https://github.com/xinjli/allosaurus/blob/d9f1adaf47d3b3765b41f4177da62a051516d636/sample.wav)
  is unchanged. It contains 8,526 mono 16-bit PCM samples at 8 kHz.

The [Allosaurus repository](https://github.com/xinjli/allosaurus) includes
the [GNU GPL v3](https://github.com/xinjli/allosaurus/blob/d9f1adaf47d3b3765b41f4177da62a051516d636/LICENSE).
Its authors credit [PHOIBLE](https://github.com/phoible/dev) for the language
inventories and [AlloVera](https://github.com/dmort27/allovera) for allophone
mappings. See Li et al., [Universal Phone Recognition with a Multilingual
Allophone System](https://arxiv.org/abs/2002.11800), ICASSP 2020.
