#!/usr/bin/env python3
"""Parser and evidence of scripts/update-cielo-icva-channel.py, on synthetic report text (two layouts seen in 2025 and
2026), plus the consistency of the committed series with pulse-channel-series.js."""
import importlib.util
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("icva", ROOT / "scripts/update-cielo-icva-channel.py")
icva = importlib.util.module_from_spec(spec)
spec.loader.exec_module(icva)

LAYOUT_2026 = """Índice Cielo de Varejo Ampliado
                          Período analisado: 01/10/26 – 31/10/26
                                                           Nominal
      Deflacionado
                                                       O varejo
                                                       cresceu        1,3%
               O varejo caiu
               -4,0%                         E-commerce                                Comércio físico
    Variação ano contra ano,
                                                   -0,5%                              1,9%
                                          em comparação com o                     em comparação com o
"""
LAYOUT_2025 = """   Índice Cielo de Varejo Ampliado
   Período analisado: 01/01/25 – 31/01/25
   Deflacionado                                                       Nominal
                                                                                 5,5%
               O varejo cai                                       O varejo
               -0,3%                                              cresce
                                                         E-commerce                              Comércio físico
                                                             5,6%                                5,5%
"""

r = icva.parse_first_page(LAYOUT_2026, "2026-10")
assert (r["ecommerce_nominal"], r["fisico_nominal"]) == (-0.5, 1.9), r
r = icva.parse_first_page(LAYOUT_2025, "2025-01")
assert (r["ecommerce_nominal"], r["fisico_nominal"]) == (5.6, 5.5), r
for bad, month in [(LAYOUT_2026, "2026-09"), (LAYOUT_2026.replace("Comércio físico", "Loja"), "2026-10")]:
    try:
        icva.parse_first_page(bad, month)
    except ValueError:
        pass
    else:
        raise AssertionError("a report of another month or without the channel block must be rejected")

item = icva.evidence_item({"month": "2026-10", "ecommerce_nominal": -0.5, "fisico_nominal": 1.9}, "13/11/2026")
assert item["id"] == "cielo-icva-canal-2026-10"
assert item["tipo"] == "ICVA: e-commerce e comércio físico"
assert item["fato_verificado_na_fonte"].startswith("SIM")
assert "-0,5%" in item["fato"] and "1,9%" in item["fato"]
assert "outubro de 2025" in item["periodo"]
assert not re.search("[–—]", json.dumps(item, ensure_ascii=False)), "no en or em dash in user-facing text"

data = json.loads((ROOT / "docs/data/cielo-icva-canal.json").read_text(encoding="utf-8"))
months = [m["month"] for m in data["months"]]
assert months == sorted(months) and months[0] == "2025-01", months
for i in range(1, len(months)):
    assert icva.shift(months[i - 1], 1) == months[i], f"gap after {months[i - 1]}"
for m in data["months"]:
    assert re.fullmatch(r"[0-9a-f]{64}", m["pdf_sha256"]) and m["pdf_url"].startswith("https://www.cielo.com.br/docs/inteligencia-de-dados/")
js = (ROOT / "pulse-channel-series.js").read_text(encoding="utf-8")
embedded = json.loads(js[js.index("= ") + 2: js.rindex(";")])
assert embedded == data, "pulse-channel-series.js must be generated from docs/data/cielo-icva-canal.json"
latest = data["months"][-1]["month"]
evidence = (ROOT / "pulse-public-evidence.js").read_text(encoding="utf-8")
assert f'cielo-icva-canal-{latest}' in evidence, "the latest month is in the public base"
print(f"ICVA channel series: PASS ({len(months)} months, latest {latest})")
