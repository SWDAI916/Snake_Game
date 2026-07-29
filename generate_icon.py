"""生成卡通贪吃蛇应用图标"""
from PIL import Image, ImageDraw, ImageFilter
import math

def create_icon(size=256):
    img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # 圆角背景 - 草地绿渐变
    margin = size // 16
    # 先画一个圆角矩形背景
    bg = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    bg_draw = ImageDraw.Draw(bg)
    r = size // 6
    bg_draw.rounded_rectangle(
        [margin, margin, size - margin, size - margin],
        radius=r,
        fill=(108, 184, 80, 255)
    )
    # 渐变叠加 - 上亮下暗
    gradient = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    g_draw = ImageDraw.Draw(gradient)
    for y in range(size):
        ratio = y / size
        alpha = int(80 * ratio)
        g_draw.line([(0, y), (size, y)], fill=(0, 0, 0, alpha))
    bg = Image.alpha_composite(bg, gradient)

    # 合并到主图
    img = bg
    draw = ImageDraw.Draw(img)

    s = size  # 简写
    cx, cy = s // 2, s // 2

    # === 画蛇身 (S形) ===
    # 蛇身由多个圆组成，形成S形曲线
    body_color = (78, 158, 58, 255)
    body_color_light = (126, 217, 87, 255)
    body_color_dark = (60, 120, 42, 255)

    # S形路径点
    points = []
    num_segments = 18
    for i in range(num_segments):
        t = i / (num_segments - 1)
        # S形曲线
        x = s * 0.2 + t * s * 0.6
        y = cy + math.sin(t * math.pi * 1.8) * s * 0.18
        points.append((x, y))

    # 蛇身宽度 (从尾到头逐渐变粗)
    base_width = s * 0.06
    head_width = s * 0.10

    # 先画阴影
    for i in range(len(points) - 1, -1, -1):
        x, y = points[i]
        t = i / (len(points) - 1)
        w = base_width + (head_width - base_width) * t
        # 阴影偏移
        draw.ellipse([x - w + 3, y - w + 3, x + w + 3, y + w + 3],
                     fill=(0, 0, 0, 50))

    # 画蛇身 (从尾到头)
    for i in range(len(points) - 1, -1, -1):
        x, y = points[i]
        t = i / (len(points) - 1)
        w = base_width + (head_width - base_width) * t
        # 深色边框
        draw.ellipse([x - w - 1, y - w - 1, x + w + 1, y + w + 1],
                     fill=body_color_dark)
        # 主体
        draw.ellipse([x - w, y - w, x + w, y + w], fill=body_color)
        # 高光
        draw.ellipse([x - w * 0.5, y - w * 0.7, x + w * 0.3, y - w * 0.1],
                     fill=body_color_light)

    # === 蛇头 (第一个点) ===
    head_x, head_y = points[-1]
    hw = head_width * 1.3

    # 头部阴影
    draw.ellipse([head_x - hw + 3, head_y - hw + 3, head_x + hw + 3, head_y + hw + 3],
                 fill=(0, 0, 0, 50))
    # 头部深色边框
    draw.ellipse([head_x - hw - 1, head_y - hw - 1, head_x + hw + 1, head_y + hw + 1],
                 fill=body_color_dark)
    # 头部主体
    draw.ellipse([head_x - hw, head_y - hw, head_x + hw, head_y + hw], fill=body_color)
    # 头部高光
    draw.ellipse([head_x - hw * 0.5, head_y - hw * 0.7, head_x + hw * 0.3, head_y - hw * 0.1],
                 fill=body_color_light)

    # === 蛇眼 ===
    eye_r = hw * 0.32
    eye_offset = hw * 0.4
    # 右眼
    ex1 = head_x + eye_offset * 0.5
    ey1 = head_y - eye_offset * 0.5
    # 左眼
    ex2 = head_x - eye_offset * 0.3
    ey2 = head_y - eye_offset * 0.5

    for ex, ey in [(ex1, ey1), (ex2, ey2)]:
        # 眼白
        draw.ellipse([ex - eye_r, ey - eye_r, ex + eye_r, ey + eye_r],
                     fill=(255, 255, 255, 255))
        # 瞳孔
        pr = eye_r * 0.55
        draw.ellipse([ex - pr, ey - pr, ex + pr, ey + pr],
                     fill=(26, 26, 46, 255))
        # 高光
        sr = eye_r * 0.2
        draw.ellipse([ex - pr + sr, ey - pr, ex - pr + sr * 3, ey - pr + sr * 2],
                     fill=(255, 255, 255, 255))

    # === 蛇舌头 ===
    tongue_start_x = head_x + hw * 0.8
    tongue_start_y = head_y + hw * 0.2
    tongue_end_x = head_x + hw * 1.5
    tongue_end_y = head_y + hw * 0.4
    draw.line([(tongue_start_x, tongue_start_y), (tongue_end_x, tongue_end_y)],
              fill=(255, 71, 87, 255), width=max(2, int(s * 0.012)))
    # 分叉
    fork_len = hw * 0.3
    draw.line([(tongue_end_x, tongue_end_y),
               (tongue_end_x + fork_len, tongue_end_y - fork_len)],
              fill=(255, 71, 87, 255), width=max(2, int(s * 0.012)))
    draw.line([(tongue_end_x, tongue_end_y),
               (tongue_end_x + fork_len, tongue_end_y + fork_len)],
              fill=(255, 71, 87, 255), width=max(2, int(s * 0.012)))

    # === 苹果装饰 (左下角) ===
    apple_cx = s * 0.22
    apple_cy = s * 0.78
    apple_r = s * 0.07
    # 阴影
    draw.ellipse([apple_cx - apple_r + 2, apple_cy - apple_r + 2,
                  apple_cx + apple_r + 2, apple_cy + apple_r + 2],
                 fill=(0, 0, 0, 40))
    # 苹果主体
    draw.ellipse([apple_cx - apple_r, apple_cy - apple_r,
                  apple_cx + apple_r, apple_cy + apple_r],
                 fill=(232, 56, 56, 255))
    # 高光
    draw.ellipse([apple_cx - apple_r * 0.5, apple_cy - apple_r * 0.6,
                  apple_cx - apple_r * 0.1, apple_cy - apple_r * 0.2],
                 fill=(255, 150, 150, 200))
    # 叶子
    draw.ellipse([apple_cx + apple_r * 0.1, apple_cy - apple_r * 1.3,
                  apple_cx + apple_r * 0.7, apple_cy - apple_r * 0.8],
                 fill=(76, 175, 80, 255))

    # === 星星装饰 (右上角) ===
    star_cx = s * 0.78
    star_cy = s * 0.22
    star_r = s * 0.05
    star_points = []
    for i in range(10):
        angle = (i / 10) * math.pi * 2 - math.pi / 2
        radius = star_r if i % 2 == 0 else star_r * 0.45
        star_points.append((star_cx + math.cos(angle) * radius,
                           star_cy + math.sin(angle) * radius))
    draw.polygon(star_points, fill=(255, 215, 0, 255), outline=(230, 168, 23, 255))

    return img

# 生成 256x256 图标
icon = create_icon(256)
icon.save(r'C:\Users\SW.DAI\Desktop\Snake\assets\icon.png')

# 生成 512x512 高清版本
icon_hq = create_icon(512)
icon_hq.save(r'C:\Users\SW.DAI\Desktop\Snake\assets\icon_512.png')

print("图标生成完成！")
