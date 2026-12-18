"""Render the README's demo GIF and the social preview image.

Usage (from the repo root, after `npm run build`):

    python3 scripts/media/render.py

Needs Python 3 with Pillow, Node and npm. It runs the real CLI against a
temporary copy of fixtures/demo-app (the fixture itself is never changed),
so the GIF shows the scanner's actual output. Fonts (JetBrains Mono and
Source Serif 4, both under the SIL Open Font License) are fetched with
`npm pack` into a temporary folder; nothing is installed.
"""

from __future__ import annotations

import os
import random
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile
from dataclasses import dataclass
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
CLI = ROOT / "dist" / "cli.js"
FIXTURE = ROOT / "fixtures" / "demo-app"
OUT = ROOT / "assets"

# Palette: warm ink on a near-black page, one hot accent for "high".
BG = (18, 17, 15)
BAR = (27, 26, 23)
RULE = (43, 41, 37)
TEXT = (216, 211, 198)
BRIGHT = (243, 239, 228)
DIM = (140, 134, 121)
RED = (255, 106, 77)
YELLOW = (233, 185, 73)
GREEN = (147, 207, 125)

COLS = 114
ROWS = 24
FONT_SIZE = 16
LINE = 25
PAD_X = 28
PAD_Y = 22
BAR_H = 38


def fetch_fonts(dest: Path) -> dict[str, Path]:
    pkgs = {"mono": "@fontsource/jetbrains-mono@5.3.1", "serif": "@fontsource/source-serif-4@5.3.2"}
    out: dict[str, Path] = {}
    for key, spec in pkgs.items():
        tgz = subprocess.run(["npm", "pack", spec, "--silent"], cwd=dest, check=True, capture_output=True, text=True).stdout.strip().splitlines()[-1]
        target = dest / key
        with tarfile.open(dest / tgz) as tar:
            tar.extractall(target, filter="data")
        out[key] = target / "package" / "files"
    return {
        "mono": out["mono"] / "jetbrains-mono-latin-400-normal.woff",
        "mono_bold": out["mono"] / "jetbrains-mono-latin-700-normal.woff",
        "serif": out["serif"] / "source-serif-4-latin-600-normal.woff",
        "serif_regular": out["serif"] / "source-serif-4-latin-400-normal.woff",
    }


@dataclass
class Span:
    text: str
    color: tuple[int, int, int]
    bold: bool = False


ANSI = re.compile(r"\x1b\[([0-9;]*)m")


def parse_ansi(text: str) -> list[list[Span]]:
    """Split ANSI-coloured output into lines of styled spans. Style carries across newlines."""
    lines: list[list[Span]] = [[]]
    color, bold, dim = TEXT, False, False
    pos = 0
    for m in list(ANSI.finditer(text)) + [None]:
        chunk = text[pos : m.start()] if m else text[pos:]
        for i, part in enumerate(chunk.split("\n")):
            if i:
                lines.append([])
            if part:
                c = DIM if dim else (BRIGHT if bold and color == TEXT else color)
                lines[-1].append(Span(part, c, bold))
        if not m:
            break
        pos = m.end()
        for code in (m.group(1) or "0").split(";"):
            if code in ("0", ""):
                color, bold, dim = TEXT, False, False
            elif code == "1":
                bold = True
            elif code == "2":
                dim = True
            elif code == "31":
                color = RED
            elif code == "32":
                color = GREEN
            elif code == "33":
                color = YELLOW
    return lines


def run_cli(cwd: Path, args: list[str]) -> str:
    env = {**os.environ, "FORCE_COLOR": "1", "NO_COLOR": ""}
    env.pop("NO_COLOR")
    res = subprocess.run(["node", str(CLI), *args], cwd=cwd, env=env, capture_output=True, text=True)
    return res.stderr + res.stdout


class Terminal:
    def __init__(self, fonts: dict[str, Path]):
        self.font = ImageFont.truetype(str(fonts["mono"]), FONT_SIZE)
        self.bold = ImageFont.truetype(str(fonts["mono_bold"]), FONT_SIZE)
        self.cell = self.font.getlength("M")
        self.width = int(PAD_X * 2 + self.cell * COLS)
        self.height = BAR_H + PAD_Y * 2 + LINE * ROWS
        self.lines: list[list[Span]] = []
        self.frames: list[tuple[Image.Image, int]] = []

    def prompt(self) -> list[Span]:
        return [Span("demo-app", DIM), Span(" $ ", DIM)]

    def draw(self, cursor: bool) -> Image.Image:
        img = Image.new("RGB", (self.width, self.height), BG)
        d = ImageDraw.Draw(img)
        d.rectangle([0, 0, self.width, BAR_H], fill=BAR)
        d.line([0, BAR_H, self.width, BAR_H], fill=RULE)
        title = "demo-app"
        d.text(((self.width - self.font.getlength(title)) / 2, BAR_H / 2), title, font=self.font, fill=DIM, anchor="lm")
        visible = self.lines[-ROWS:]
        y = BAR_H + PAD_Y
        x = PAD_X
        for line in visible:
            x = PAD_X
            for span in line:
                f = self.bold if span.bold else self.font
                d.text((x, y + LINE / 2), span.text, font=f, fill=span.color, anchor="lm")
                x += self.cell * len(span.text)
            y += LINE
        if cursor:
            cy = BAR_H + PAD_Y + LINE * (len(visible) - 1)
            d.rectangle([x + 1, cy + 4, x + self.cell - 1, cy + LINE - 4], fill=TEXT)
        return img

    def snap(self, ms: int, cursor: bool = True) -> None:
        self.frames.append((self.draw(cursor), ms))

    def hold(self, ms: int) -> None:
        # A slow blink while waiting.
        while ms > 0:
            step = min(530, ms)
            self.snap(step, cursor=True)
            ms -= step
            if ms > 0:
                step = min(530, ms)
                self.snap(step, cursor=False)
                ms -= step

    def type(self, command: str, rng: random.Random) -> None:
        self.lines.append(self.prompt())
        self.hold(700)
        typed = Span("", BRIGHT)
        self.lines[-1].append(typed)
        for ch in command:
            typed.text += ch
            self.snap(rng.choice([45, 55, 65, 80]))
        self.snap(350)

    @staticmethod
    def hard_wrap(line: list[Span]) -> list[list[Span]]:
        """Break a line at COLS the way a terminal does."""
        rows: list[list[Span]] = [[]]
        used = 0
        for span in line:
            text = span.text
            while text:
                room = COLS - used
                if room == 0:
                    rows.append([])
                    used, room = 0, COLS
                piece, text = text[:room], text[room:]
                rows[-1].append(Span(piece, span.color, span.bold))
                used += len(piece)
        return rows

    def output(self, text: str) -> None:
        lines = [row for line in parse_ansi(text.rstrip("\n")) for row in self.hard_wrap(line)]
        for line in lines:
            self.lines.append(line)
            self.snap(28, cursor=False)


def render_gif(fonts: dict[str, Path]) -> Path:
    rng = random.Random(12)
    term = Terminal(fonts)
    with tempfile.TemporaryDirectory() as tmp:
        app = Path(tmp) / "demo-app"
        shutil.copytree(FIXTURE, app)
        scan = ["scan", "--only", "supabase-open-table"]
        first = run_cli(app, scan)
        migration = app / "supabase" / "migrations" / "20261218_rls.sql"
        fix_sql = "alter table public.customers enable row level security;"

        term.type("npx breach-book scan --only supabase-open-table", rng)
        term.output(first)
        term.lines.append(term.prompt())
        term.hold(9000)
        term.lines.pop()

        term.type(f"echo '{fix_sql}' > supabase/migrations/20261218_rls.sql", rng)
        migration.write_text(fix_sql + "\n")
        term.type("npx breach-book scan --only supabase-open-table", rng)
        second = run_cli(app, scan)
        term.output(second)
        term.lines.append(term.prompt())
        term.hold(5000)

    frames = [f for f, _ in term.frames]
    durations = [ms for _, ms in term.frames]
    # One shared palette keeps the file small and the colours steady between frames.
    picks = [frames[len(frames) // 3], frames[-1]]
    sheet = Image.new("RGB", (term.width, term.height * len(picks)))
    for i, f in enumerate(picks):
        sheet.paste(f, (0, term.height * i))
    palette_src = sheet.quantize(colors=96, method=Image.Quantize.MEDIANCUT)
    quantized = [f.quantize(palette=palette_src, dither=Image.Dither.NONE) for f in frames]
    path = OUT / "demo.gif"
    quantized[0].save(path, save_all=True, append_images=quantized[1:], duration=durations, loop=0, optimize=True, disposal=1)
    total = sum(durations) / 1000
    print(f"Wrote {path.relative_to(ROOT)}: {len(frames)} frames, {total:.1f} s, {path.stat().st_size // 1024} KB")
    return path


def render_social(fonts: dict[str, Path], count: int) -> Path:
    W, H = 1280, 640
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    serif = ImageFont.truetype(str(fonts["serif"]), 108)
    lede = ImageFont.truetype(str(fonts["serif_regular"]), 38)
    mono = ImageFont.truetype(str(fonts["mono"]), 26)
    mono_b = ImageFont.truetype(str(fonts["mono_bold"]), 26)
    small = ImageFont.truetype(str(fonts["mono"]), 22)

    x = 88
    d.text((x, 96), "Breach Book", font=serif, fill=BRIGHT)
    lines = [f"{count} real data leaks from AI-built apps,", "each with a scanner check for the same mistake."]
    y = 250
    for line in lines:
        d.text((x, y), line, font=lede, fill=TEXT)
        y += 54

    # A slice of the real output, set like a line in a terminal.
    y = 432
    d.line([x, y - 26, W - x, y - 26], fill=RULE, width=2)
    cell = mono.getlength("M")
    cx = x
    for text, f, color in [("HIGH  ", mono, RED), (" ", mono, TEXT), ("supabase-open-table", mono_b, BRIGHT), ("  init.sql:21", mono, DIM)]:
        d.text((cx, y), text, font=f, fill=color)
        cx += cell * len(text)
    d.text((x + cell * 7, y + 42), 'Fix: Add "alter table public.customers enable row level security;"', font=mono, fill=TEXT)
    d.text((x, H - 70), "npx breach-book scan", font=small, fill=DIM)
    gh = "github.com/ADHILSHA/breach-book"
    d.text((W - x - small.getlength(gh), H - 70), gh, font=small, fill=DIM)

    path = OUT / "social-preview.png"
    img.save(path, optimize=True)
    print(f"Wrote {path.relative_to(ROOT)}: {W}x{H}, {path.stat().st_size // 1024} KB")
    return path


def main() -> int:
    if not CLI.exists():
        print("Run `npm run build` first.", file=sys.stderr)
        return 1
    OUT.mkdir(exist_ok=True)
    count = len([p for p in (ROOT / "entries").glob("BB-*.md")])
    with tempfile.TemporaryDirectory() as tmp:
        fonts = fetch_fonts(Path(tmp))
        render_gif(fonts)
        render_social(fonts, count)
    return 0


if __name__ == "__main__":
    sys.exit(main())
