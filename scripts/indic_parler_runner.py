"""Indic Parler-TTS runner (D-066): natural Hindi / Telugu narration on the CPU.

Usage: python indic_parler_runner.py <request.json> <out-dir>
request.json = {"description": "...", "items": [{"id": "...", "text": "..."}]}
Writes <out-dir>/<id>.wav for every item. Loads the model from tools/indic-tts/model (downloaded once by
scripts/setup-indic-tts.ps1), so no network or token is needed here. Licence: model Apache-2.0 (AI4Bharat).
"""
import json
import os
import sys
import time

import soundfile as sf
import torch
from parler_tts import ParlerTTSForConditionalGeneration
from transformers import AutoTokenizer

HERE = os.path.dirname(os.path.abspath(__file__))
BASE = os.path.join(HERE, "..", "tools", "indic-tts")
MODEL = os.path.join(BASE, "model")
DESC_TOKENIZER = os.path.join(BASE, "desc-tokenizer")


def quantize_linears(module: torch.nn.Module) -> None:
    """Replace each nn.Linear by a dynamic int8 Linear, one at a time (keeps peak memory low)."""
    from torch.ao.nn.quantized.dynamic import Linear as QLinear
    from torch.ao.quantization import default_dynamic_qconfig

    for name, child in list(module.named_children()):
        if type(child) is torch.nn.Linear:
            child = child.float()
            child.qconfig = default_dynamic_qconfig
            setattr(module, name, QLinear.from_float(child))
        else:
            quantize_linears(child)


def main() -> None:
    request_file, out_dir = sys.argv[1], sys.argv[2]
    with open(request_file, encoding="utf-8") as f:
        req = json.load(f)
    os.environ["HF_HUB_OFFLINE"] = "1"
    torch.set_num_threads(max(1, os.cpu_count() or 4))
    t0 = time.time()
    # Load in bfloat16 (about 1.8 GB instead of 3.6 GB), then turn every Linear layer into int8 one at a time
    # (dynamic quantisation): fits an 8 GB laptop and runs much faster than bfloat16 on CPUs without bf16 units.
    model = ParlerTTSForConditionalGeneration.from_pretrained(MODEL, torch_dtype=torch.bfloat16, low_cpu_mem_usage=True).eval()
    quantize_linears(model)
    model.float()  # the remaining small layers (embeddings, codec convolutions) back to float32
    tok = AutoTokenizer.from_pretrained(MODEL)
    desc_tok = AutoTokenizer.from_pretrained(DESC_TOKENIZER)
    print(f"model loaded in {time.time() - t0:.0f}s", file=sys.stderr, flush=True)
    desc = desc_tok(req["description"], return_tensors="pt")
    for item in req["items"]:
        t1 = time.time()
        prompt = tok(item["text"], return_tensors="pt")
        torch.manual_seed(int(req.get("seed", 7)))  # same text -> same voice take
        with torch.inference_mode():
            audio = model.generate(
                input_ids=desc.input_ids,
                attention_mask=desc.attention_mask,
                prompt_input_ids=prompt.input_ids,
                prompt_attention_mask=prompt.attention_mask,
            )
        wav = audio.float().cpu().numpy().squeeze()
        sf.write(os.path.join(out_dir, f"{item['id']}.wav"), wav, model.config.sampling_rate)
        print(f"{item['id']}: {len(wav) / model.config.sampling_rate:.1f}s audio in {time.time() - t1:.0f}s", file=sys.stderr, flush=True)


if __name__ == "__main__":
    main()
