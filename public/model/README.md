# Allosaurus uni2005

The model and vocabulary are unmodified files from
[allan-valin/allosaurus-onnx, revision 26a42cd](https://huggingface.co/allan-valin/allosaurus-onnx/tree/26a42cd0668c85e04a9e4061f3e52ed239e86d8f),
licensed under [GNU GPL v3](LICENSE.txt). The pretrained weights come from
[xinjli/allosaurus](https://github.com/xinjli/allosaurus/releases/download/v1.0/latest.tar.gz).
The [conversion script](https://github.com/allan-valin/speech-to-ipa/blob/main/eval/export_allosaurus_onnx.py)
adds the 16 to 8 kHz resampler, MFCC extraction, normalization and frame stacking
to the acoustic model. The app supplies 16 kHz mono samples and decodes the
resulting scores locally. Run `node scripts/model.mjs` from the project root
only if you need to restore these files.

Xinjian Li, Siddharth Dalmia, Juncheng Li, Matthew Lee, Patrick Littell,
Jiali Yao, Antonios Anastasopoulos, David R. Mortensen, Graham Neubig,
Alan W Black and Florian Metze,
[Universal Phone Recognition with a Multilingual Allophone System](https://arxiv.org/abs/2002.11800),
ICASSP 2020.
