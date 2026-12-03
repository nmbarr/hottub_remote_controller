#!/usr/bin/env python3
"""Build the JLCPCB fab package for this board from the KiCad project.

Writes, under fab/ (gitignored):
  gerbers/                     Gerbers, Excellon drill files, drill maps, job file
  <name>-gerbers.zip           Gerbers + drill + job file, for the PCB order
  <name>-BOM-JLCPCB.csv        BOM for JLC assembly, from the symbols' LCSC/MPN fields
  <name>-CPL-JLCPCB.csv        Placement file for JLC assembly

<name> comes from the board's title block, e.g. "Spa Bridge" rev "A" -> spa-bridge-revA.

Part numbers live in the schematic: give every part an LCSC field (and MPN if
useful). Parts marked DNP, excluded from the BOM or excluded from the board are
left out of the BOM; parts excluded from position files are left out of the CPL.

kicad-cli is taken from $KICAD_CLI, then PATH, then the default Windows install
(for running from WSL). Paths passed to it are relative to this directory, which
the Windows build needs.
"""
import csv
import glob
import io
import os
import re
import shutil
import subprocess
import sys
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
PROJECT = "esp32-spa"
WSL_KICAD = "/mnt/c/Program Files/KiCad/10.0/bin/kicad-cli.exe"
CRLF = "\r\n"


def kicad_cli():
    for exe in (os.environ.get("KICAD_CLI"), shutil.which("kicad-cli"), WSL_KICAD):
        if exe and (os.path.exists(exe) or shutil.which(exe)):
            return exe
    sys.exit("kicad-cli not found: set KICAD_CLI")


def run(*args):
    r = subprocess.run([kicad_cli(), *args], cwd=HERE, capture_output=True, text=True)
    if r.returncode:
        sys.exit(f"kicad-cli {' '.join(args[:3])} failed:\n{r.stdout}{r.stderr}")


def board_name(pcb):
    text = open(os.path.join(HERE, pcb), encoding="utf-8").read()
    block = re.search(r'\(title_block(.*?)\n\t\)', text, re.S).group(1)
    title = re.search(r'\(title "([^"]+)"\)', block).group(1)
    rev = re.search(r'\(rev "([^"]+)"\)', block).group(1)
    return f"{re.sub(r'[^a-z0-9]+', '-', title.lower()).strip('-')}-rev{rev}"


def write_csv(path, header, rows):
    out = io.StringIO()
    w = csv.writer(out, lineterminator=CRLF)
    w.writerow(header)
    w.writerows(rows)
    with open(path, "w", newline="", encoding="utf-8") as f:
        f.write(out.getvalue())


def natural(ref):
    return [int(t) if t.isdigit() else t for t in re.split(r"(\d+)", ref)]


def gerbers(pcb, name):
    out = "fab/gerbers"
    shutil.rmtree(os.path.join(HERE, out), ignore_errors=True)
    os.makedirs(os.path.join(HERE, out))
    run("pcb", "export", "gerbers", "--subtract-soldermask",
        "--layers", "F.Cu,B.Cu,F.Paste,B.Paste,F.Silkscreen,B.Silkscreen,F.Mask,B.Mask,Edge.Cuts",
        "-o", out + "/", pcb)
    run("pcb", "export", "drill", "--format", "excellon", "--excellon-separate-th",
        "--excellon-units", "mm", "--excellon-zeros-format", "decimal",
        "--generate-map", "--map-format", "gerberx2", "-o", out + "/", pcb)
    files = sorted(f for f in glob.glob(os.path.join(HERE, out, "*")) if "drl_map" not in f)
    zpath = os.path.join(HERE, "fab", f"{name}-gerbers.zip")
    with zipfile.ZipFile(zpath, "w", zipfile.ZIP_DEFLATED) as z:
        for f in files:
            z.write(f, os.path.basename(f))
    return len(files)


def bom(sch, name):
    tmp = "fab/.bom-kicad.csv"
    run("sch", "export", "bom", "--exclude-dnp", "--ref-range-delimiter", "",
        "--fields", "Value,Reference,Footprint,LCSC,MPN,${QUANTITY},${EXCLUDE_FROM_BOARD}",
        "--labels", "Value,Reference,Footprint,LCSC,MPN,Qty,NotOnBoard",
        "--group-by", "Value,Footprint,LCSC", "-o", tmp, sch)
    with open(os.path.join(HERE, tmp), newline="", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    os.remove(os.path.join(HERE, tmp))
    out, missing = [], []
    for r in rows:
        if r["NotOnBoard"].strip():
            continue
        refs = sorted(r["Reference"].split(","), key=natural)
        out.append([r["Value"], ",".join(refs), r["Footprint"].split(":")[-1], r["LCSC"], r["MPN"], r["Qty"]])
        if not r["LCSC"]:
            missing.append(",".join(refs))
    out.sort(key=lambda row: natural(row[1]))
    write_csv(os.path.join(HERE, "fab", f"{name}-BOM-JLCPCB.csv"),
              ["Comment", "Designator", "Footprint", "LCSC Part #", "Manufacturer Part", "Qty"], out)
    return len(out), missing


def cpl(pcb, name):
    tmp = "fab/.pos-kicad.csv"
    run("pcb", "export", "pos", "--format", "csv", "--units", "mm", "--side", "both",
        "--exclude-dnp", "-o", tmp, pcb)
    with open(os.path.join(HERE, tmp), newline="", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    os.remove(os.path.join(HERE, tmp))
    out = [[r["Ref"], f"{float(r['PosX']):.4f}mm", f"{float(r['PosY']):.4f}mm",
            r["Side"].capitalize(), f"{float(r['Rot']) % 360:g}"]
           for r in sorted(rows, key=lambda r: natural(r["Ref"]))]
    write_csv(os.path.join(HERE, "fab", f"{name}-CPL-JLCPCB.csv"),
              ["Designator", "Mid X", "Mid Y", "Layer", "Rotation"], out)
    return len(out)


def main():
    sch, pcb = f"{PROJECT}.kicad_sch", f"{PROJECT}.kicad_pcb"
    name = board_name(pcb)
    os.makedirs(os.path.join(HERE, "fab"), exist_ok=True)
    n_zip = gerbers(pcb, name)
    n_bom, missing = bom(sch, name)
    n_cpl = cpl(pcb, name)
    print(f"fab/{name}-gerbers.zip: {n_zip} files")
    print(f"fab/{name}-BOM-JLCPCB.csv: {n_bom} lines")
    print(f"fab/{name}-CPL-JLCPCB.csv: {n_cpl} parts")
    if missing:
        print("no LCSC part number (JLC will skip these): " + "; ".join(missing))


if __name__ == "__main__":
    main()
