#!/usr/bin/env python3
"""Monthly growth of e-commerce and physical retail from the public ICVA report of Cielo.

Every month Cielo publishes a PDF at https://www.cielo.com.br/docs/inteligencia-de-dados/<AAAA>/<AAAAMM>_ICVA.pdf.
Its summary page has, for the month against the same month of the year before, the nominal growth of e-commerce and
of physical retail
("ICVA E-commerce: indicador do crescimento da receita nominal no canal de vendas online"). The script reads that page
with pdftotext, keeps the numbers with the PDF URL, its SHA-256 and the capture time in docs/data/cielo-icva-canal.json,
and writes pulse-channel-series.js (window.PULSE_CHANNEL_SERIES) for the Hoje page. The PDF itself is not stored.

The latest month also becomes a public evidence item, cielo-icva-canal-<AAAA-MM>, through scripts/sync-public-evidence.js;
earlier items are never rewritten.

Usage:
  python3 scripts/update-cielo-icva-channel.py                 # fetch every month from 2025-01 to the latest published
  python3 scripts/update-cielo-icva-channel.py --pdf-dir DIR   # read <AAAAMM>.pdf files already downloaded (tests)
  python3 scripts/update-cielo-icva-channel.py --dry-run       # print, write nothing
Exit codes: 0 written; 3 nothing new; 2 fetch or validation failure.
"""
import argparse
import datetime as dt
import hashlib
import json
import re
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "docs/data/cielo-icva-canal.json"
SERIES_JS = ROOT / "pulse-channel-series.js"
SYNC = ROOT / "scripts/sync-public-evidence.js"
URL = "https://www.cielo.com.br/docs/inteligencia-de-dados/{y}/{y}{m}_ICVA.pdf"
# Every monthly item points to the landing page of the reports, registered once in PULSE_SOURCES (src-491); the PDF of
# the month is named in fonte_primaria and kept with its SHA-256 in docs/data/cielo-icva-canal.json.
SOURCE_URL = "https://www.cielo.com.br/inteligencia-de-dados/"
FIRST = "2025-01"
MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"]
PCT = r"(-?\d+,\d)%"


def shift(period, months):
    y, m = (int(x) for x in period.split("-"))
    i = y * 12 + (m - 1) + months
    return f"{i // 12}-{i % 12 + 1:02d}"


def num(s):
    return float(s.replace(",", "."))


def pt(v):
    return f"{v:.1f}".replace(".", ",")


def parse_first_page(text, month):
    """Numbers of the summary page. Raises ValueError when the layout is not the expected one."""
    y, m = month.split("-")
    period = re.search(r"Período analisado:\s*(\d\d)/(\d\d)/(\d\d)", text)
    if not period or period.group(2) != m or period.group(3) != y[2:]:
        raise ValueError(f"{month}: analysed period not found or different")
    i = text.find("Comércio físico")
    if i < 0 or "E-commerce" not in text[max(0, i - 400):i]:
        raise ValueError(f"{month}: channel block not found")
    # The two first percentages after the channel header are e-commerce and physical, in this order (the layout of
    # every report from 2025-01 to 2026-10 was checked). Total retail figures change place between reports and are
    # not read.
    channel = re.findall(PCT, text[i:i + 600])
    if len(channel) < 2:
        raise ValueError(f"{month}: channel growth not found")
    return {"month": month, "ecommerce_nominal": num(channel[0]), "fisico_nominal": num(channel[1])}


def pdf_text(pdf_bytes):
    with tempfile.TemporaryDirectory() as d:
        p = Path(d) / "icva.pdf"
        p.write_bytes(pdf_bytes)
        return subprocess.check_output(["pdftotext", "-layout", "-l", "3", str(p), "-"]).decode("utf-8", "replace")


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "shopplosion-pulse/1.0 (+https://paulorafaeldemourapaes.github.io/shopplosion-pulse/)"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.read()
    except urllib.error.HTTPError as e:
        if e.code in (403, 404):
            return None
        raise


def mes(month):
    y, m = month.split("-")
    return f"{MONTHS[int(m) - 1]} de {y}"


def evidence_item(row, published):
    month = row["month"]
    e, f = row["ecommerce_nominal"], row["fisico_nominal"]
    lead = "acima" if e > f else "abaixo" if e < f else "no mesmo ritmo"
    fato = (f"Em {mes(month)}, a receita nominal do e-commerce variou {pt(e)}% e a do comércio físico {pt(f)}% sobre o mesmo mês de "
            f"{int(month[:4]) - 1}, no varejo ampliado medido pela Cielo.")
    return {
        "id": f"cielo-icva-canal-{month}",
        "categoria": "e-commerce",
        "tipo": "ICVA: e-commerce e comércio físico",
        "fato": fato,
        "contexto": "Índice Cielo do Varejo Ampliado (ICVA), relatório mensal público: 18 setores, de pequenos lojistas a grandes varejistas, com modelo que isola efeitos do mercado de credenciamento.",
        "interpretacao": f"No mês, o online cresceu {lead} do físico em receita nominal." if lead != "no mesmo ritmo" else "No mês, online e físico cresceram no mesmo ritmo em receita nominal.",
        "hipotese": "A diferença de ritmo entre os canais pode vir de preço, de mix de setores ou de migração de compras, e o índice sozinho não separa esses efeitos.",
        "acao": "Comparar com o peso do online na categoria e com a série dos meses anteriores antes de atribuir a diferença ao shopper.",
        "fonte": "Cielo: Índice Cielo do Varejo Ampliado (ICVA)",
        "url": SOURCE_URL,
        "periodo": f"{mes(month)} contra {mes(shift(month, -12))}; publicado em {published}",
        "natureza": "Indicador de mercado: crescimento da receita nominal de vendas no e-commerce e no comércio físico do varejo ampliado",
        "universo_observado": "Vendas de 18 setores do varejo ampliado capturadas pela Cielo, ajustadas por modelo estatístico para refletir o consumo no ponto de venda",
        "representa": f"Receita nominal: e-commerce {pt(e)}% e comércio físico {pt(f)}% sobre o mesmo mês do ano anterior",
        "nao_representa": "Não representa bens de consumo massivo em particular, uma categoria ou marca, volume, nem quem compra; é receita nominal, sem desconto da inflação por canal",
        "fonte_primaria": f"Cielo: ICVA, relatório de {mes(month)} (PDF público em {URL.format(y=month[:4], m=month[5:])})",
        "fato_verificado_na_fonte": f"SIM: e-commerce {pt(e)}% e comércio físico {pt(f)}% constam na página de resumo do relatório de {mes(month)}",
        "alcance_para_pergunta": "CONTEXTUAL para o ritmo do canal online contra o físico no varejo como um todo; não mede uma categoria",
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--pdf-dir")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--until", help="last month to try, AAAA-MM (default: last month)")
    a = ap.parse_args()
    today = dt.date.today()
    last = a.until or shift(f"{today.year}-{today.month:02d}", -1)
    old = json.loads(DATA.read_text(encoding="utf-8")) if DATA.exists() else {"months": []}
    known = {r["month"]: r for r in old.get("months", [])}
    rows, month = [], FIRST
    while month <= last:
        if month in known:
            rows.append(known[month])
        else:
            url = URL.format(y=month[:4], m=month[5:])
            if a.pdf_dir:
                p = Path(a.pdf_dir) / f"{month.replace('-', '')}.pdf"
                pdf = p.read_bytes() if p.exists() else None
            else:
                pdf = fetch(url)
            if pdf is None:
                break  # not published yet
            try:
                row = parse_first_page(pdf_text(pdf), month)
            except ValueError as e:
                print(f"ICVA: {e}", file=sys.stderr)
                return 2
            row.update({"pdf_url": url, "pdf_sha256": hashlib.sha256(pdf).hexdigest(),
                        "captured_at": dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat()})
            rows.append(row)
        month = shift(month, 1)
    if not rows:
        print("ICVA: no month available", file=sys.stderr)
        return 2
    new = [r for r in rows if r["month"] not in known]
    payload = {
        "source": "Cielo: Índice Cielo do Varejo Ampliado (ICVA), relatórios mensais públicos",
        "metric": "Crescimento da receita nominal de vendas sobre o mesmo mês do ano anterior, por canal (e-commerce e comércio físico)",
        "scope": "Varejo ampliado, 18 setores; não é bens de consumo massivo nem uma categoria",
        "months": rows,
    }
    if a.dry_run:
        print(json.dumps(payload, ensure_ascii=False, indent=2))
        return 0
    if not new:
        return 3
    DATA.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    SERIES_JS.write_text("/* Generated by scripts/update-cielo-icva-channel.py from docs/data/cielo-icva-canal.json. Do not edit. */\n"
                         "window.PULSE_CHANNEL_SERIES = " + json.dumps(payload, ensure_ascii=False) + ";\n", encoding="utf-8")
    latest = rows[-1]
    if latest in new:
        published = dt.date.today().strftime("%d/%m/%Y")
        item = evidence_item(latest, published)
        with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as t:
            json.dump([item], t, ensure_ascii=False)
        subprocess.check_call(["node", str(SYNC), "--add", t.name])
        print(f"ICVA: evidence {item['id']} added")
    print(f"ICVA: {len(new)} new month(s), latest {latest['month']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
