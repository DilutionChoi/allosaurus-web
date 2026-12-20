<div align="center">

# Allosaurus Web

**Listen to speech, inspect individual sounds, and export a timed IPA transcription.**

[**Open the app ↗**](https://dilutionchoi.github.io/allosaurus-web/) · [Quick start](#quick-start) · [Run locally](#run-locally) · [Research & credits](#research--credits)

**2,184** language inventories  ·  **229** phones  ·  **0** audio uploads

</div>

---

Allosaurus Web brings the [Allosaurus universal phone recognizer](https://github.com/xinjli/allosaurus) to your browser. Give it a recording and it estimates the sounds you hear using the International Phonetic Alphabet (IPA). Click any symbol to listen to that part of the recording.

### A second of speech

Here is one run of the bundled [reference clip](public/sample.wav) with the Universal inventory. Each column pairs a phone with its estimated start time.

| Phone | **æ** | **l** | **u** | **f** | **ɔ** | **ɹ** | **s** |
|:---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| Start (s) | 0.21 | 0.40 | 0.46 | 0.58 | 0.64 | 0.73 | 0.88 |

The fourth sound is a close call. In this run, the model gave **f** 15.4%, **sː** 13.4%, and **s** 12.7%. Try listening to that segment and comparing the candidates. Browser resampling can change the result.

## Quick start

1. [Open Allosaurus Web](https://dilutionchoi.github.io/allosaurus-web/) and choose **Try the project's reference clip**. The first run downloads the model (about 45 MB) and WebAssembly runtime.
2. Choose **Top-K → 3** and click **Run recognition**. Compare the alternatives under the timeline.
3. Click **Play** to follow the highlighted symbols, or click a single phone to hear its segment. **Pause** keeps your place. **Stop** returns to the beginning.
4. Drop in your own audio, choose **Record** for a full take, or use **Live → Start listening** for updates every 1.5 seconds.
5. **Copy** the IPA sequence or choose **Export** for plain text or a CSV with `start`, `duration`, `phone`, and `probability`. Times are in seconds.

## Reading the results

| Control | What changes |
| --- | --- |
| **Phone inventory** | Universal allows all 229 phones. Search by name, ISO 639-3 code, or Glottocode to restrict the transcription. Try `Korean`, `kor`, or `kore1280`. |
| **Emit factor** | Start at 1.00. Lower values tend to produce fewer phones. Higher values can recover missed sounds and introduce extra ones. |
| **Top-K** | Show 1, 3, 5, or 10 candidates per emitted frame. The table uses the original model probabilities, so it can include sounds outside your chosen inventory. |
| **Timestamps** | Toggle the time beside each symbol without rerunning recognition. |

Use **Run recognition** after changing the inventory, emit factor, or Top-K. The model does not detect the language or transcribe words. Treat the timing as an estimate and check important boundaries by ear.

## Privacy and storage

GitHub Pages serves the app, fonts, model, and runtime. Your browser processes the audio on your device. The app never sends recordings or transcriptions to a remote service.

**History** stores recordings and results in this browser using IndexedDB, with a localStorage fallback. You can reopen or delete a run there. Clearing site data erases history. Export any results you want to keep. The hosted site and a local copy have separate histories.

## Run locally

Using the [hosted app](https://dilutionchoi.github.io/allosaurus-web/) requires only a modern browser. To work on the code, install Node.js 22.12 or later and npm.

```sh
git clone https://github.com/DilutionChoi/allosaurus-web.git
cd allosaurus-web
npm ci
npm run dev
```

### Offline use

Run `npm run build` once, then launch with `python3 run.py` on Linux or macOS, or `py run.py` on Windows. The launcher requires Python 3.7+ and uses only the standard library. It serves the built files on your computer at `http://127.0.0.1:4173/`. Keep the terminal open and press Ctrl+C to stop.

To move the app to another computer, run `python3 scripts/package.py` after building. Extract the entire generated ZIP and run the included launcher. The package includes the model and runtime, so recognition works without internet access.

<details>
<summary><strong>How recognition works</strong></summary>

The browser converts audio to 16 kHz mono. A Web Worker runs the uni2005 ONNX graph, which handles 8 kHz resampling, MFCC extraction, normalization, and frame stacking. A greedy CTC decoder applies the inventory mask and subtracts the logarithm of the emit factor from the blank score.

At emit factors of 1.00 or higher, the decoder favors a phone when the blank leads by less than 0.15 log units. The timeline estimates each duration from the next onset, limited to 30–600 ms. Long recordings use 30-second blocks with 600 ms of context on either side. Live mode uses shorter windows, so its output can differ from a full recording.

[Decoder](src/recognition/decode.ts) · [Inference worker](src/recognition/worker.ts) · [Model provenance](public/model/README.md) · [Inventory generation](scripts/inventories.md)

</details>

## Research & credits

This independent browser interface builds on [Allosaurus](https://github.com/xinjli/allosaurus) by Xinjian Li and colleagues. If you use the recognizer in research, please cite [*Universal Phone Recognition with a Multilingual Allophone System*](https://arxiv.org/abs/2002.11800), ICASSP 2020.

The app uses [Allan Valin’s ONNX export](https://huggingface.co/allan-valin/allosaurus-onnx) and [ONNX Runtime Web](https://onnxruntime.ai/). The inventories come from the Allosaurus uni2005 release.

[GPL-3.0](LICENSE) · [Model license](public/model/LICENSE.txt) · [Third-party notices](public/licenses/)
