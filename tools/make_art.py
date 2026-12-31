"""Draws the Sangama otter: hero.svg, icon.svg. Run: python3 tools/make_art.py

One otter in a coracle, the round basket boat of South Indian rivers, where two rivers meet. Its two
lenses are the two models. Everything is ink lines and hatching on flat shapes. Colours are CSS
variables with fallbacks, so the page can recolour it and move the parts that have a class.
"""
import math
import random
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "docs" / "art"
INK, PAPER, A, B, C = "var(--line,#10242e)", "var(--paper,#fbfdfd)", "var(--a,#0b7a75)", "var(--b,#d99a2b)", "var(--c,#a83a62)"
random.seed(7)
clips = []
prefix = "h"


def hatch(shape, x, y, w, h, angle=20, gap=9, width=3, colour=INK, taper=0.0):
    """Parallel ink strokes inside a path. `taper` shortens them unevenly, like a brush lifting."""
    clips.append(shape)
    name, out = f"{prefix}{len(clips)}", []
    r = math.hypot(w, h) / 2
    cx, cy, t = x + w / 2, y + h / 2, math.radians(angle)
    n = int(2 * r / gap)
    for i in range(n + 1):
        d = -r + i * gap + random.uniform(-.8, .8)
        cut = random.uniform(0, taper) * 2 * r
        p = [(cx + d * math.cos(t) - s * math.sin(t), cy + d * math.sin(t) + s * math.cos(t)) for s in (-r, r - cut)]
        out.append(f"M{p[0][0]:.0f} {p[0][1]:.0f}L{p[1][0]:.0f} {p[1][1]:.0f}")
    return (f'<clipPath id="{name}"><path d="{shape}"/></clipPath><path clip-path="url(#{name})" d="{"".join(out)}" '
            f'stroke="{colour}" stroke-width="{width}" stroke-linecap="round" fill="none"/>')


def shape(d, fill=PAPER, width=8, extra=""):
    return f'<path d="{d}" fill="{fill}" stroke="{INK}" stroke-width="{width}" stroke-linejoin="round" stroke-linecap="round" {extra}/>'


def line(d, width=5, colour=INK, extra=""):
    return f'<path d="{d}" fill="none" stroke="{colour}" stroke-width="{width}" stroke-linecap="round" stroke-linejoin="round" {extra}/>'


def head():
    """Drawn around x = 0, from about -190 to 190, y 0 to 300."""
    ears = shape("M-160 78C-204 66-206 18-168 14C-142 12-126 34-124 54Z") + shape("M160 78C204 66 206 18 168 14C142 12 126 34 124 54Z")
    ears += shape("M-158 60C-180 52-180 32-164 31C-152 31-144 42-142 52Z", INK, 3) + shape("M158 60C180 52 180 32 164 31C152 31 144 42 142 52Z", INK, 3)
    skull = "M-172 118C-172 28-104-12 0-12C104-12 172 28 172 118C196 146 196 214 150 250C110 284 58 296 0 296C-58 296-110 284-150 250C-196 214-196 146-172 118Z"
    out = ears + shape(skull)
    out += hatch("M172 118C196 146 196 214 150 250C110 284 58 296 0 296C70 276 128 240 140 186C146 150 140 60 96 8C142 24 172 60 172 118Z", 0, 0, 200, 300, 62, 10, 4)
    out += hatch("M-96 8C-60-8-30-12 0-12C50-12 90-2 112 14C70 34-60 34-96 8Z", -100, -14, 220, 50, 4, 9, 3.4, taper=.5)
    # muzzle
    out += shape("M-104 214C-112 166-58 150 0 166C58 150 112 166 104 214C98 256 48 268 0 258C-48 268-98 256-104 214Z", PAPER, 7)
    out += shape("M-38 156C-30 138 30 138 38 156C40 178 16 190 0 192C-16 190-40 178-38 156Z", INK, 4)
    out += line("M-18 154C-8 148 8 148 16 152", 5, PAPER)
    out += line("M0 192L0 214M0 214C-14 234-46 236-60 222M0 214C16 236 56 236 76 206C80 200 84 200 88 203", 7)
    out += "".join(f'<circle cx="{s * x}" cy="{y}" r="4" fill="{INK}"/>' for s in (-1, 1) for x, y in ((52, 196), (68, 208), (72, 190)))
    out += line("M-96 200C-140 190-190 192-226 204M-96 214C-142 214-188 226-216 246M96 200C140 190 190 192 226 204M96 214C142 214 188 226 216 246", 4)
    # tuft
    out += line("M-22-10C-26-34-14-44-6-50M-2-12C-2-36 8-48 20-52M16-10C22-26 32-32 42-34", 7)
    # glasses: two lenses, one for each river
    out += line("M-166 92L-190 78M166 92L190 78", 12)
    for side, colour, name in ((-1, A, "a"), (1, B, "b")):
        cx = side * 82
        ring = f"M{cx - 70} 104C{cx - 74} 56 {cx - 34} 44 {cx} 44C{cx + 34} 44 {cx + 74} 56 {cx + 70} 104C{cx + 66} 146 {cx + 34} 160 {cx} 160C{cx - 34} 160 {cx - 66} 146 {cx - 70} 104Z"
        glass = f"M{cx - 52} 104C{cx - 54} 72 {cx - 26} 62 {cx} 62C{cx + 26} 62 {cx + 54} 72 {cx + 52} 104C{cx + 50} 132 {cx + 26} 143 {cx} 143C{cx - 26} 143 {cx - 50} 132 {cx - 52} 104Z"
        out += shape(ring, INK, 6) + f'<g class="lens lens-{name}"><path d="{glass}" fill="{colour}"/>'
        out += hatch(glass, cx - 54, 60, 108, 84, 38, 13, 3.4, INK, .75)
        out += line(f"M{cx - 34} 98C{cx - 32} 84 {cx - 22} 77 {cx - 10} 75", 8, PAPER) + line(f"M{cx - 35} 112L{cx - 35} 113", 8, PAPER) + "</g>"
    out += line("M-16 92C-8 82 8 82 16 92", 14)
    return out


def hero():
    clips.clear()
    p = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 820" role="img">']
    # the two rivers come down from the sides and meet under the boat
    p.append('<g class="rivers">')
    for s, colour, name in ((-1, A, "a"), (1, B, "b")):
        for i in range(7):
            x0, y0 = 450 + s * (452 - i * 6), 300 + i * 52
            x1, y1 = 450 + s * (12 + i * 5), 716 + i * 14
            p.append(line(f"M{x0} {y0}C{450 + s * 330} {y0 + 40 + i * 10} {450 + s * 300} {y1 - 60 + i * 6} {x1} {y1}", 15 - i * 1.3, colour, f'class="run run-{name}"'))
    p.append("</g>")
    p.append('<g class="bob">')
    # tail, over the rim at the back
    tail = "M640 566C716 548 772 486 796 410C806 380 836 386 834 418C826 512 768 606 668 628Z"
    p.append(shape(tail) + hatch(tail, 640, 390, 200, 240, -52, 11, 4, taper=.35))
    # body
    body = "M304 640C286 520 322 410 372 372L530 372C584 410 616 520 598 640Z"
    p.append(shape(body))
    p.append(hatch("M530 372C584 410 616 520 598 640L520 640C552 540 548 440 500 372Z", 500, 370, 110, 270, 66, 10, 4))
    p.append(hatch("M372 372C322 410 286 520 304 640L336 640C326 540 340 440 392 372Z", 290, 370, 100, 270, 112, 13, 3.4, taper=.4))
    p.append(line("M420 520C440 532 462 532 482 520M412 556C438 572 466 572 492 556M424 592C442 602 462 602 478 592", 5))
    # paddle, held across
    p.append('<g class="paddle">')
    p.append(line("M214 742L642 316", 30) + line("M214 742L642 316", 15, PAPER))
    blade = "M262 662C222 660 150 716 116 772C104 796 124 812 148 800C206 772 268 710 284 682Z"
    p.append(shape(blade) + hatch(blade, 110, 650, 180, 160, 46, 12, 4, taper=.2))
    grip = "M622 306L668 262C680 252 700 272 690 284L648 330Z"
    p.append(shape(grip, INK, 6) + "</g>")
    # arms and paws
    arm_r = "M566 420C628 440 640 504 596 520C566 526 540 500 526 474"
    p.append(shape("M556 408C640 420 668 516 604 536C560 546 516 494 500 468L526 420C536 432 546 432 556 408Z"))
    p.append(hatch("M600 430C652 450 660 520 604 536C584 540 566 532 548 520C612 526 622 480 600 430Z", 540, 420, 120, 120, 60, 9, 4))
    p.append(shape("M344 408C262 424 232 528 284 566C318 588 356 588 378 570L372 522C352 534 326 526 328 500Z"))
    p.append(hatch("M344 408C262 424 232 528 284 566C296 574 308 578 320 581C268 534 280 450 344 408Z", 240, 400, 110, 190, 118, 10, 4))
    p.append(shape("M356 516C392 492 440 520 436 556C432 590 384 606 358 582C338 564 336 532 356 516Z") + line("M392 520C404 530 408 540 406 552M372 530C386 540 392 552 388 566M414 516C424 526 428 536 428 546", 5))
    p.append(shape("M486 420C516 390 566 410 566 448C566 482 524 504 496 484C472 468 468 438 486 420Z") + line("M500 428C516 432 526 442 528 456M488 444C504 448 512 458 512 472M516 418C532 420 542 430 546 442", 5))
    # scarf: a checked river-side towel
    scarf = "M322 366C360 338 540 338 584 366C596 392 588 416 570 428C500 398 410 398 336 428C318 414 312 390 322 366Z"
    end = "M352 414C334 450 330 496 340 540L404 530C394 490 396 446 410 408Z"
    for d, box in ((end, (326, 404, 90, 140)), (scarf, (310, 340, 290, 96))):
        p.append(shape(d, C) + hatch(d, *box, 0, 19, 4, PAPER) + hatch(d, *box, 90, 19, 4, PAPER) + line(d, 8))
    p.append(line("M344 544L340 566M362 542L360 566M382 538L382 562M400 534L402 556", 6))
    p.append(f'<g class="head" transform="translate(452 82) rotate(-5 0 200)">{head()}</g>')
    # coracle, a round basket boat
    hull = "M216 604C222 716 330 772 452 772C574 772 682 716 688 604Z"
    p.append(shape(hull))
    weave = []
    for r in range(7):
        y = 640 + r * 21
        half = 236 * math.sqrt(max(0, 1 - ((y - 600) / 176) ** 2))
        x = 452 - half + 12 + (r % 2) * 20
        while x < 452 + half - 26:
            weave.append(f"M{x:.0f} {y + (x - 452) ** 2 * -.00022 + 6:.0f}q12 {-7 if r % 2 else 7} 25 0")
            x += 40
    clips.append(hull)
    p.append(f'<clipPath id="hull"><path d="{hull}"/></clipPath><g clip-path="url(#hull)">{line("".join(weave), 7)}</g>')
    p.append(hatch("M688 604C682 716 574 772 452 772C560 740 620 690 628 604Z", 440, 600, 250, 180, 74, 9, 4))
    p.append(shape("M206 600C206 576 226 574 240 582C360 622 544 622 664 582C678 574 698 576 698 600C698 616 690 624 676 628C550 664 354 664 228 628C214 624 206 616 206 600Z"))
    p.append(line("".join(f"M{x} {612 + 26 * (1 - ((x - 452) / 236) ** 2):.0f}l14 {-16 if x < 452 else -14}" for x in range(236, 668, 22)), 5))
    p.append("</g>")
    # ripples in front, both colours together
    p.append('<g class="ripples">')
    for i, (x, y, w) in enumerate(((196, 756, 210), (330, 792, 250), (520, 758, 190), (120, 800, 130), (610, 796, 170))):
        p.append(line(f"M{x} {y}q{w / 8} -14 {w / 4} 0t{w / 4} 0t{w / 4} 0t{w / 4} 0", 8, (A, B)[i % 2]))
    p.append("</g></svg>")
    return "\n".join(p)


def icon():
    global prefix
    prefix = "i"
    clips.clear()
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img">'
            f'<clipPath id="badge"><rect width="512" height="512" rx="112"/></clipPath><g clip-path="url(#badge)"><rect width="512" height="512" fill="{A}"/>'
            f'<path d="M286-10C196 120 330 260 250 380C226 420 236 470 250 530L530 530L530-10Z" fill="{B}" stroke="{INK}" stroke-width="10"/>'
            f'<g transform="translate(256 104) scale(1.16)">{head()}</g></g></svg>')


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    (OUT / "hero.svg").write_text(hero())
    (OUT / "icon.svg").write_text(icon())
