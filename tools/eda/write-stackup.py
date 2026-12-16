"""Add the JLC04161H-7628 physical stackup to a saved PCB copy."""

import argparse
import json
from pathlib import Path


def decode(line):
    head, separator, payload = line.partition("||")
    if not separator or payload == "|":
        return None, None
    return json.loads(head), json.loads(payload.removesuffix("|"))


def encode(kind, layer, ticket, value):
    compact = {"ensure_ascii": False, "separators": (",", ":")}
    key = json.dumps([kind, layer], **compact)
    header = json.dumps({"type": kind, "ticket": ticket, "id": key}, **compact)
    return f"{header}||{json.dumps(value, **compact)}|"


def write_stackup(source, output):
    lines = source.read_text(encoding="utf-8-sig").rstrip("\n").split("\n")
    start = end = None
    for index, line in enumerate(lines):
        if not line.startswith('{"type":"DOCHEAD"'):
            continue
        _, payload = decode(line)
        if start is not None:
            end = index
            break
        if payload.get("docType") == "PCB":
            start = index
    if start is None:
        raise ValueError("PCB document header missing")
    end = end if end is not None else len(lines)

    records = {}
    last_ticket = 0
    for index in range(start, end):
        header, payload = decode(lines[index])
        if header is None:
            continue
        last_ticket = max(last_ticket, header.get("ticket", 0))
        kind = header.get("type")
        if kind in {"LAYER", "LAYER_PHYS"}:
            _, layer = json.loads(header["id"])
            records[(kind, layer)] = index, payload

    if not all(records[("LAYER", layer)][1]["use"] for layer in [1, 15, 16, 2]):
        raise ValueError("Enable all four copper layers in the editor first")
    outer = records[("LAYER_PHYS", 2)][1]["thickness"]
    if abs(outer - 0.035 / 0.0254) < 0.003:
        disk_units_per_mm = 1 / 0.0254
    elif abs(outer - 0.35) < 0.003:
        disk_units_per_mm = 10
    else:
        raise ValueError(f"Unrecognized native thickness scale from outer copper {outer}")

    additions = []

    def store(kind, layer, value):
        nonlocal last_ticket
        last_ticket += 1
        line = encode(kind, layer, last_ticket, value)
        previous = records.get((kind, layer))
        if previous:
            lines[previous[0]] = line
        else:
            additions.append(line)

    template = records[("LAYER", 361)][1]
    for layer, name in [(361, "JLC7628 top prepreg"), (362, "JLC FR4 core"), (363, "JLC7628 bottom prepreg")]:
        existing = records.get(("LAYER", layer))
        if existing and existing[1]["layerType"] != "SUBSTRATE":
            raise ValueError(f"Layer number {layer} already belongs to a different layer type")
        store("LAYER", layer, {**template, "layerId": layer, "layerName": name})

    def physical(layer, z_index, thickness_mm, material, dk, loss, keep_islands=False):
        store("LAYER_PHYS", layer, {
            "material": material,
            "thickness": round(thickness_mm * disk_units_per_mm, 3),
            "permittivity": dk,
            "lossTangent": loss,
            "isKeepIsland": keep_islands,
            "zIndex": z_index,
        })

    physical(1, 1000, 0.035, "Copper", 1, 0)
    physical(361, 1001, 0.2104, "7628 prepreg", 4.4, 0.015)
    physical(15, 2000, 0.0152, "Copper", 1, 0)
    physical(362, 2001, 1.065, "FR4 core", 4.6, 0.02)
    physical(16, 3000, 0.0152, "Copper", 1, 0)
    physical(363, 3001, 0.2104, "7628 prepreg", 4.4, 0.015)
    physical(2, 9000, 0.035, "Copper", 1, 0)
    if additions and not lines[end - 1].endswith("|"):
        lines[end - 1] += "|"
    stream = "\n".join(lines[:end] + additions + lines[end:]).removesuffix("|")
    output.write_text(stream, encoding="utf-8", newline="\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    options = parser.parse_args()
    if options.source.resolve() == options.output.resolve():
        parser.error("Write to a separate PCB file for validation before opening it")
    write_stackup(options.source, options.output)
