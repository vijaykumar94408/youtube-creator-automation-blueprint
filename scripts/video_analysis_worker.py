"""Local video-analysis worker (D-069). Called by src/analysis/worker.ts; CPU only.

Subcommands (all write UTF-8 JSON to the given output path):
  selftest
  transcribe <wav> <out.json> --model small --models-dir DIR [--language xx] [--threads n]
  hash <request.json> <out.json>     request: {"frames": ["path.jpg", ...]}
  ocr  <request.json> <out.json>     request: {"frames": ["path.jpg", ...], "minScore": 0.5}
                                     result:  {"ocr": {"path.jpg": {"hash": "16 hex", "lines": [...]}}}
  pdf  <file.pdf> <out.json> --pages-dir DIR [--max-ocr-pages 60]   (text layer; OCR for scanned pages)

Progress lines go to stderr as "PROGRESS <done>/<total>" so the caller can show them.
"""
import argparse
import json
import os
import sys
import time


def write_json(path, data):
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)


def progress(done, total):
    print(f"PROGRESS {done}/{total}", file=sys.stderr, flush=True)


def cmd_transcribe(a):
    from faster_whisper import WhisperModel

    threads = a.threads or max(1, (os.cpu_count() or 2) - 1)
    model = WhisperModel(a.model, device="cpu", compute_type="int8", cpu_threads=threads, download_root=a.models_dir)
    started = time.time()
    segments, info = model.transcribe(
        a.wav,
        language=a.language or None,
        beam_size=5,
        vad_filter=True,
        vad_parameters={"min_silence_duration_ms": 500},
        condition_on_previous_text=False,  # fewer repeated-line hallucinations on long videos
    )
    out = []
    total = max(1.0, float(info.duration or 1.0))
    for s in segments:
        text = s.text.strip()
        if text:
            out.append({"start": round(s.start, 2), "end": round(s.end, 2), "text": text, "noSpeechProb": round(s.no_speech_prob, 3)})
        progress(int(s.end), int(total))
    write_json(a.out, {
        "language": info.language,
        "languageProbability": round(info.language_probability, 3),
        "durationSec": round(info.duration, 2),
        "model": a.model,
        "seconds": round(time.time() - started, 1),
        "segments": out,
    })


def dhash(path):
    """64-bit difference hash as a 16-char hex string (robust to small compression changes)."""
    import cv2

    img = cv2.imread(path, cv2.IMREAD_GRAYSCALE)
    if img is None:
        return None
    small = cv2.resize(img, (9, 8), interpolation=cv2.INTER_AREA)
    bits = 0
    for y in range(8):
        for x in range(8):
            bits = (bits << 1) | (1 if small[y, x + 1] > small[y, x] else 0)
    return f"{bits:016x}"


def cmd_hash(a):
    with open(a.request, encoding="utf-8") as f:
        frames = json.load(f)["frames"]
    out = {}
    for i, p in enumerate(frames):
        out[p] = dhash(p)
        if i % 20 == 0:
            progress(i, len(frames))
    write_json(a.out, {"hashes": out})


def cmd_ocr(a):
    from rapidocr_onnxruntime import RapidOCR

    with open(a.request, encoding="utf-8") as f:
        req = json.load(f)
    min_score = float(req.get("minScore", 0.5))
    engine = RapidOCR()
    out = {}
    frames = req["frames"]
    for i, p in enumerate(frames):
        result, _ = engine(p)
        lines = []
        for box, text, score in result or []:
            if float(score) < min_score or not str(text).strip():
                continue
            xs = [pt[0] for pt in box]
            ys = [pt[1] for pt in box]
            lines.append({
                "text": str(text).strip(),
                "score": round(float(score), 3),
                "box": [round(min(xs)), round(min(ys)), round(max(xs)), round(max(ys))],
            })
        out[p] = {"hash": dhash(p), "lines": lines}
        progress(i + 1, len(frames))
    write_json(a.out, {"ocr": out})


def cmd_pdf(a):
    """Text of every page. Pages with almost no text layer (scans) are rendered and read with OCR."""
    import pypdf
    import pypdfium2 as pdfium

    reader = pypdf.PdfReader(a.pdf)
    meta = reader.metadata or {}
    pages = []
    scanned = []
    for i, page in enumerate(reader.pages):
        try:
            text = page.extract_text() or ""
        except Exception as e:  # damaged page: try OCR instead
            text = ""
            print(f"page {i + 1}: text layer unreadable ({e})", file=sys.stderr)
        pages.append({"page": i + 1, "text": text.strip(), "method": "text"})
        if len(text.strip()) < 30:
            scanned.append(i)
        progress(i + 1, len(reader.pages))
    if scanned:
        from rapidocr_onnxruntime import RapidOCR

        engine = RapidOCR()
        doc = pdfium.PdfDocument(a.pdf)
        os.makedirs(a.pages_dir, exist_ok=True)
        for i in scanned[: a.max_ocr_pages]:
            img_path = os.path.join(a.pages_dir, f"page-{i + 1:04d}.png")
            doc[i].render(scale=2).to_pil().save(img_path)
            result, _ = engine(img_path)
            text = "\n".join(str(r[1]) for r in (result or []) if float(r[2]) >= 0.5)
            pages[i] = {"page": i + 1, "text": text.strip(), "method": "ocr", "image": img_path}
    write_json(a.out, {
        "pages": pages,
        "pageCount": len(pages),
        "ocrPages": [p["page"] for p in pages if p["method"] == "ocr"],
        "title": str(meta.get("/Title") or ""),
        "author": str(meta.get("/Author") or ""),
    })


def cmd_selftest(_a):
    import cv2
    import numpy as np
    import tempfile
    from faster_whisper import WhisperModel  # noqa: F401  (import check only)
    from rapidocr_onnxruntime import RapidOCR

    img = np.full((120, 640, 3), 255, np.uint8)
    cv2.putText(img, "npm run build", (20, 75), cv2.FONT_HERSHEY_SIMPLEX, 1.6, (0, 0, 0), 3)
    path = os.path.join(tempfile.gettempdir(), "video-analysis-selftest.png")
    cv2.imwrite(path, img)
    result, _ = RapidOCR()(path)
    text = " ".join(r[1] for r in (result or []))
    print(json.dumps({"ocr": text, "hash": dhash(path)}))
    if "npm" not in text.lower():
        print("OCR self-test did not read the test text", file=sys.stderr)
        sys.exit(1)


def main():
    p = argparse.ArgumentParser()
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("selftest")
    t = sub.add_parser("transcribe")
    t.add_argument("wav")
    t.add_argument("out")
    t.add_argument("--model", default="small")
    t.add_argument("--models-dir", required=True)
    t.add_argument("--language", default="")
    t.add_argument("--threads", type=int, default=0)
    for name in ("hash", "ocr"):
        s = sub.add_parser(name)
        s.add_argument("request")
        s.add_argument("out")
    d = sub.add_parser("pdf")
    d.add_argument("pdf")
    d.add_argument("out")
    d.add_argument("--pages-dir", required=True)
    d.add_argument("--max-ocr-pages", type=int, default=60)
    a = p.parse_args()
    {"selftest": cmd_selftest, "transcribe": cmd_transcribe, "hash": cmd_hash, "ocr": cmd_ocr, "pdf": cmd_pdf}[a.cmd](a)


if __name__ == "__main__":
    main()
