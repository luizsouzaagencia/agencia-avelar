"""Versão Windows do símbolo vetorial de work/orbita-desktop/Icon.swift."""
from pathlib import Path
from PIL import Image, ImageDraw

image = Image.new("RGBA", (1024,1024))
ink = (178,186,255)
draw = ImageDraw.Draw(image)
draw.rounded_rectangle((75,75,949,949),196,fill=(17,20,32))
draw.ellipse((272,272,752,752),outline=ink,width=31)
ring = Image.new("RGBA", image.size)
ImageDraw.Draw(ring).ellipse((144,414,880,610),outline=ink,width=31)
image.alpha_composite(ring.rotate(40, resample=Image.Resampling.BICUBIC))
image.save(Path(__file__).resolve().parent / ".local" / "avelar.ico", sizes=[(s,s) for s in (16,24,32,48,64,128,256)])
