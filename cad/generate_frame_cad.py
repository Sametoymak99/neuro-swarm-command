"""
Neuro-Swarm Command — Parametric Manufacturable CAD Generator (.STL & .DXF)

Generates dimensionally accurate, CNC-cuttable and 3D-printable CAD artifacts
for the custom 5-inch T700 Carbon Fiber Swarm Quadcopter:
  1. cad/neuro_swarm_5in_frame.stl        -> 3D X-Frame + Central Deck + Motor Pods (mm)
  2. cad/neuro_swarm_esp32_mount.stl      -> 3D-Printable TPU/PETG ESP32-S3 & MTF-01 Mount (mm)
  3. cad/neuro_swarm_5in_bottom_plate.dxf -> AutoCAD R12 2D CNC Carbon Cutting Profile (mm)
"""

from __future__ import annotations

import math
import pathlib
import struct
from typing import List, Tuple

import numpy as np

Vec3 = Tuple[float, float, float]
Tri = Tuple[Vec3, Vec3, Vec3]


def _box_triangles(
    cx: float,
    cy: float,
    cz: float,
    sx: float,
    sy: float,
    sz: float,
    yaw_rad: float = 0.0,
) -> List[Tri]:
    """Generate 12 outward-facing triangles for an oriented 3D box (mm)."""
    hx, hy, hz = sx / 2.0, sy / 2.0, sz / 2.0
    local_verts = [
        (-hx, -hy, -hz),
        (hx, -hy, -hz),
        (hx, hy, -hz),
        (-hx, hy, -hz),
        (-hx, -hy, hz),
        (hx, -hy, hz),
        (hx, hy, hz),
        (-hx, hy, hz),
    ]
    c, s = math.cos(yaw_rad), math.sin(yaw_rad)
    verts: List[Vec3] = []
    for x, y, z in local_verts:
        rx = x * c - y * s + cx
        ry = x * s + y * c + cy
        rz = z + cz
        verts.append((rx, ry, rz))

    faces = [
        (0, 2, 1), (0, 3, 2),  # bottom
        (4, 5, 6), (4, 6, 7),  # top
        (0, 1, 5), (0, 5, 4),  # front
        (2, 3, 7), (2, 7, 6),  # back
        (1, 2, 6), (1, 6, 5),  # right
        (3, 0, 4), (3, 4, 7),  # left
    ]
    return [(verts[a], verts[b], verts[c_idx]) for a, b, c_idx in faces]


def _cylinder_triangles(
    cx: float,
    cy: float,
    cz: float,
    radius: float,
    height: float,
    segments: int = 24,
) -> List[Tri]:
    """Generate a watertight vertical cylinder mesh centered at (cx, cy, cz)."""
    z0, z1 = cz - height / 2.0, cz + height / 2.0
    tris: List[Tri] = []
    top_center = (cx, cy, z1)
    bot_center = (cx, cy, z0)

    ring_bot: List[Vec3] = []
    ring_top: List[Vec3] = []
    for i in range(segments):
        ang = 2.0 * math.pi * i / segments
        px = cx + radius * math.cos(ang)
        py = cy + radius * math.sin(ang)
        ring_bot.append((px, py, z0))
        ring_top.append((px, py, z1))

    for i in range(segments):
        nxt = (i + 1) % segments
        tris.append((bot_center, ring_bot[nxt], ring_bot[i]))
        tris.append((top_center, ring_top[i], ring_top[nxt]))
        tris.append((ring_bot[i], ring_bot[nxt], ring_top[nxt]))
        tris.append((ring_bot[i], ring_top[nxt], ring_top[i]))
    return tris


def write_binary_stl(path: pathlib.Path, triangles: List[Tri], header_label: str) -> None:
    """Write standard binary STL file readable by SolidWorks, Fusion 360, PrusaSlicer, Cura."""
    path.parent.mkdir(parents=True, exist_ok=True)
    header = header_label.encode("ascii", errors="ignore")[:80].ljust(80, b" ")
    with path.open("wb") as f:
        f.write(header)
        f.write(struct.pack("<I", len(triangles)))
        for p1, p2, p3 in triangles:
            v1 = np.array(p1, dtype=np.float32)
            v2 = np.array(p2, dtype=np.float32)
            v3 = np.array(p3, dtype=np.float32)
            n = np.cross(v2 - v1, v3 - v1)
            norm = float(np.linalg.norm(n))
            if norm > 1e-8:
                n = n / norm
            else:
                n = np.array([0.0, 0.0, 1.0], dtype=np.float32)
            f.write(
                struct.pack(
                    "<12fH",
                    float(n[0]), float(n[1]), float(n[2]),
                    float(v1[0]), float(v1[1]), float(v1[2]),
                    float(v2[0]), float(v2[1]), float(v2[2]),
                    float(v3[0]), float(v3[1]), float(v3[2]),
                    0,
                )
            )


def generate_5in_frame_stl(out_path: pathlib.Path, wheelbase_mm: float = 225.0) -> int:
    """Generate 5-inch T700 Carbon X-Frame STL (225mm diagonal motor-to-motor)."""
    tris: List[Tri] = []
    arm_reach = wheelbase_mm / 2.0  # 112.5 mm from center to motor axis

    # Central Bottom & Top Plates (3mm bottom, 2mm top, 24mm aluminum standoffs)
    tris += _box_triangles(0.0, 0.0, 1.5, 52.0, 68.0, 3.0)
    tris += _box_triangles(0.0, 0.0, 27.0, 44.0, 62.0, 2.0)

    # 4 Standoffs (M3 aluminum 24mm)
    for sx in (-15.25, 15.25):
        for sy in (-15.25, 15.25):
            tris += _cylinder_triangles(sx, sy, 14.5, 2.5, 23.0, segments=16)

    # 4 Carbon Arms (5mm thick x 14mm wide) + Motor Mounting Pods
    for deg in (45.0, 135.0, 225.0, 315.0):
        rad = math.radians(deg)
        mx = arm_reach * math.cos(rad)
        my = arm_reach * math.sin(rad)
        tris += _box_triangles(mx * 0.52, my * 0.52, 2.5, arm_reach * 0.92, 14.0, 5.0, yaw_rad=rad)
        tris += _cylinder_triangles(mx, my, 2.5, 13.5, 5.0, segments=24)

    # Front Camera Cage Side Walls
    tris += _box_triangles(-14.0, 32.0, 14.5, 2.5, 16.0, 24.0)
    tris += _box_triangles(14.0, 32.0, 14.5, 2.5, 16.0, 24.0)

    write_binary_stl(out_path, tris, "Neuro-Swarm 5in T700 Carbon Frame (225mm WB, Units: mm)")
    return len(tris)


def generate_esp32_mount_stl(out_path: pathlib.Path) -> int:
    """Generate 3D-printable TPU/PETG vibration-damped ESP32-S3 + MTF-01 sensor bay."""
    tris: List[Tri] = []
    # Base plate with 20x20mm mount footprint
    tris += _box_triangles(0.0, 0.0, 1.5, 34.0, 44.0, 3.0)
    # Protective side rails for ESP32-S3 PCB (25.5mm x 38mm)
    tris += _box_triangles(-15.5, 0.0, 6.0, 3.0, 42.0, 6.0)
    tris += _box_triangles(15.5, 0.0, 6.0, 3.0, 42.0, 6.0)
    # Rear 2.4GHz SMA antenna collar
    tris += _cylinder_triangles(0.0, -22.0, 7.0, 5.5, 10.0, segments=20)
    write_binary_stl(out_path, tris, "Neuro-Swarm ESP32-S3 Mesh & MTF-01 Mount (Units: mm)")
    return len(tris)


def generate_bottom_plate_dxf(out_path: pathlib.Path, wheelbase_mm: float = 225.0) -> None:
    """Write standard AutoCAD R12 DXF 2D CNC cutting file for the 5-inch bottom plate."""
    out_path.parent.mkdir(parents=True, exist_ok=True)
    lines: List[str] = [
        "0", "SECTION",
        "2", "HEADER",
        "9", "$INSUNITS",
        "70", "4",  # millimeters
        "0", "ENDSEC",
        "0", "SECTION",
        "2", "ENTITIES",
    ]

    def add_line(x1: float, y1: float, x2: float, y2: float, layer: str = "OUTLINE") -> None:
        lines.extend([
            "0", "LINE",
            "8", layer,
            "10", f"{x1:.3f}", "20", f"{y1:.3f}", "30", "0.000",
            "11", f"{x2:.3f}", "21", f"{y2:.3f}", "31", "0.000",
        ])

    def add_circle(cx: float, cy: float, r: float, layer: str = "HOLES") -> None:
        lines.extend([
            "0", "CIRCLE",
            "8", layer,
            "10", f"{cx:.3f}", "20", f"{cy:.3f}", "30", "0.000",
            "40", f"{r:.3f}",
        ])

    # Central body plate outline (52mm x 68mm)
    w, h = 26.0, 34.0
    add_line(-w, -h, w, -h)
    add_line(w, -h, w, h)
    add_line(w, h, -w, h)
    add_line(-w, h, -w, -h)

    # 30.5 x 30.5 mm STM32H743 FC Stack M3 holes (3.2mm dia -> r=1.6mm)
    for sx in (-15.25, 15.25):
        for sy in (-15.25, 15.25):
            add_circle(sx, sy, 1.6, layer="FC_STACK_30_5MM")

    # 20 x 20 mm ESP32-S3 Mesh Bay M2 holes (2.2mm dia -> r=1.1mm)
    for sx in (-10.0, 10.0):
        for sy in (-10.0, 10.0):
            add_circle(sx, sy, 1.1, layer="ESP32_BAY_20MM")

    # 4 Motor pod centerlines + 16x16mm M3 motor mount pattern
    arm_reach = wheelbase_mm / 2.0
    for deg in (45.0, 135.0, 225.0, 315.0):
        rad = math.radians(deg)
        mx = arm_reach * math.cos(rad)
        my = arm_reach * math.sin(rad)
        add_line(0.0, 0.0, mx, my, layer="ARM_CENTERLINE")
        add_circle(mx, my, 13.5, layer="MOTOR_POD_OUTLINE")
        add_circle(mx, my, 4.0, layer="MOTOR_SHAFT_CLEARANCE")
        for mdeg in (0.0, 90.0, 180.0, 270.0):
            mrad = rad + math.radians(mdeg + 45.0)
            hx = mx + 8.0 * math.cos(mrad)
            hy = my + 8.0 * math.sin(mrad)
            add_circle(hx, hy, 1.6, layer="MOTOR_MOUNT_16MM")

    lines.extend(["0", "ENDSEC", "0", "EOF"])
    out_path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def generate_all(output_dir: pathlib.Path | None = None) -> dict:
    out = output_dir or pathlib.Path(__file__).resolve().parent
    frame_stl = out / "neuro_swarm_5in_frame.stl"
    esp_stl = out / "neuro_swarm_esp32_mount.stl"
    plate_dxf = out / "neuro_swarm_5in_bottom_plate.dxf"

    frame_tris = generate_5in_frame_stl(frame_stl)
    esp_tris = generate_esp32_mount_stl(esp_stl)
    generate_bottom_plate_dxf(plate_dxf)

    return {
        "frame_stl": str(frame_stl),
        "frame_triangles": frame_tris,
        "esp32_mount_stl": str(esp_stl),
        "esp32_triangles": esp_tris,
        "bottom_plate_dxf": str(plate_dxf),
    }


if __name__ == "__main__":
    result = generate_all()
    print("Generated manufacturable CAD artifacts:", result)
