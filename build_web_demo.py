#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
构建免安装网页版的素材包：
1. 从 Assets/Resources/Art 读取图集；
2. 按网格裁切、抠掉白底、裁掉透明边、统一单元格、缩放；
3. 背景图缩放成 1280x720 JPEG；
4. 全部转 base64 写入 web/assets.js。

运行： python3 build_web_demo.py
"""
import base64
import io
import json
import os

import numpy as np
from PIL import Image

ART = "Assets/Resources/Art"
OUT = "web"
os.makedirs(OUT, exist_ok=True)


def open_rgba(name):
    return Image.open(os.path.join(ART, name)).convert("RGBA")


def strip_white(img, thresh=236):
    """把接近纯白的像素设成透明（背景是 248~254 的近似白）。"""
    arr = np.array(img)
    if arr.shape[2] < 4:
        return img
    rgb = arr[:, :, :3].astype(np.int16)
    minc = rgb.min(axis=2)
    mask = minc >= thresh
    arr[:, :, 3] = np.where(mask, 0, arr[:, :, 3])
    return Image.fromarray(arr, "RGBA")


def alpha_bbox(img):
    a = img.split()[3]
    return a.getbbox()


def build_sheet(img, rows, cols, r0, r1, c0, c1, target_h):
    """裁切子网格，逐格抠白+裁透明边，统一单元格尺寸(底部居中)，缩放。"""
    W, H = img.size
    cw, ch = W // cols, H // rows

    trimmed = []  # row-major within crop
    for r in range(r0, r1 + 1):
        for c in range(c0, c1 + 1):
            cell = img.crop((c * cw, r * ch, (c + 1) * cw, (r + 1) * ch))
            cell = strip_white(cell)
            bb = alpha_bbox(cell)
            if bb:
                cell = cell.crop(bb)
            trimmed.append(cell)

    maxw = max((i.width for i in trimmed), default=1)
    maxh = max((i.height for i in trimmed), default=1)
    scale = target_h / maxh
    cellw = max(1, round(maxw * scale))
    cellh = target_h

    out_cols = c1 - c0 + 1
    out_rows = r1 - r0 + 1
    sheet = Image.new("RGBA", (cellw * out_cols, cellh * out_rows), (0, 0, 0, 0))

    for idx, sp in enumerate(trimmed):
        rr = idx // out_cols
        cc = idx % out_cols
        sw = max(1, round(sp.width * scale))
        sh = max(1, round(sp.height * scale))
        sp2 = sp.resize((sw, sh), Image.LANCZOS)
        px = cc * cellw + (cellw - sw) // 2
        py = rr * cellh + (cellh - sh)
        sheet.paste(sp2, (px, py), sp2)

    return sheet


def b64_png(img):
    buf = io.BytesIO()
    img.save(buf, format="PNG", optimize=True)
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()


def b64_jpeg(img, quality=82):
    buf = io.BytesIO()
    img.convert("RGB").save(buf, format="JPEG", quality=quality, optimize=True)
    return "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode()


def main():
    assets = {}

    # 图集（行列与 game.js 中的 cols/rows 一致）
    # 塔：10_T1 8行x3列，裁 rows0..5(6种塔) x cols0..2(3级)
    assets["towers"] = b64_png(build_sheet(open_rgba("10_T1_攻击炮台.png"), 8, 3, 0, 5, 0, 2, 110))
    # 小怪：05_B1 8行x4列，裁 rows0..3(4种) x cols0..3(4帧)
    assets["enemies"] = b64_png(build_sheet(open_rgba("05_B1_普通小怪.png"), 8, 4, 0, 3, 0, 3, 96))
    # Boss：07_C1 8行x4列，裁 row0 x 4帧
    assets["boss"] = b64_png(build_sheet(open_rgba("07_C1_Boss甲乙.png"), 8, 4, 0, 0, 0, 3, 160))
    # 增益图标：59_R1 8行x4列，裁 rows0..1 x cols0..3 (8个)
    assets["buffs"] = b64_png(build_sheet(open_rgba("59_R1_Roguelike_Buff_Cards.png"), 8, 4, 0, 1, 0, 3, 110))

    # 背景 / 菜单（16:9）
    def bg(name):
        return b64_jpeg(Image.open(os.path.join(ART, name)).convert("RGB").resize((1280, 720), Image.LANCZOS))

    assets["bg1"] = bg("45_M01_战役地图_草原.png")
    assets["bg2"] = bg("46_M02_战役地图_峡谷.png")
    assets["bg3"] = bg("47_M03_战役地图_火山.png")
    assets["menu"] = bg("62_UI1_Main_Menu.png")

    with open(os.path.join(OUT, "assets.js"), "w", encoding="utf-8") as f:
        f.write("window.ASSETS = ")
        f.write(json.dumps(assets, ensure_ascii=False))
        f.write(";\n")

    total = sum(len(v) for v in assets.values())
    print("assets.js 已生成，总 base64 字符数：", total, "≈", round(total / 1024 / 1024, 2), "MB")
    for k, v in assets.items():
        print("  ", k, round(len(v) / 1024, 1), "KB")


if __name__ == "__main__":
    main()
