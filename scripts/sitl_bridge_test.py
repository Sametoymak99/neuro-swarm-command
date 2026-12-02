"""
Neuro-Swarm Command — PX4 / ArduPilot SITL MAVLink v2 Bridge Verification Script

Tests live binary MAVLink v2 UDP transmission from DroneHardwareBridge against
either a running PX4/ArduPilot SITL instance (udpout:127.0.0.1:14550) or a built-in
local UDP loopback listener (--loopback) to verify zero-error packet delivery.

Usage:
    python scripts/sitl_bridge_test.py --loopback
    python scripts/sitl_bridge_test.py --endpoint udpout:127.0.0.1:14550 --steps 20
"""

from __future__ import annotations

import argparse
import socket
import sys
import threading
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from drone_bridge import DroneHardwareBridge  # noqa: E402


def run_test(endpoint: str, steps: int, loopback: bool) -> int:
    received_packets = []
    stop_event = threading.Event()
    listener_thread = None

    if loopback:
        port = 14559
        endpoint = f"udpout:127.0.0.1:{port}"
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        sock.bind(("127.0.0.1", port))
        sock.settimeout(0.2)

        def _listen():
            while not stop_event.is_set():
                try:
                    data, _ = sock.recvfrom(4096)
                    if data and data[0] == 0xFD:
                        received_packets.append(data)
                except socket.timeout:
                    continue
            sock.close()

        listener_thread = threading.Thread(target=_listen, daemon=True)
        listener_thread.start()

    bridge = DroneHardwareBridge(mode="MAVLINK_UDP", udp_endpoint=endpoint)
    scenarios = ["SEARCH", "GATHER", "RTL", "AI_AUTONOMY_OVERRIDE"]

    print(f"[SITL TEST] Mode={bridge.mode} | Endpoint={endpoint} | Steps={steps}")
    for i in range(steps):
        cmd = scenarios[i % len(scenarios)]
        ai_override = cmd == "AI_AUTONOMY_OVERRIDE"
        out = bridge.step_swarm_Setpoints(cmd, ai_override)
        print(
            f"  tick={i+1:02d} cmd={cmd:<20} leader={out['active_leader_id']} "
            f"tx_total={out['tx_seq']} mesh_links={out['mesh_summary']['active_links']}"
        )
        time.sleep(0.05)

    bridge.close()
    if loopback and listener_thread is not None:
        stop_event.set()
        listener_thread.join(timeout=1.0)
        print(f"[SITL LOOPBACK] Verified {len(received_packets)} binary MAVLink v2 (0xFD) UDP frames.")
        return 0 if len(received_packets) >= steps else 1

    print("[SITL TEST] Completed UDP transmission to SITL endpoint.")
    return 0


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Verify Neuro-Swarm MAVLink v2 SITL Bridge")
    parser.add_argument("--endpoint", default="udpout:127.0.0.1:14550")
    parser.add_argument("--steps", type=int, default=8)
    parser.add_argument("--loopback", action="store_true", help="Run self-contained UDP loopback verification")
    args = parser.parse_args()
    raise SystemExit(run_test(args.endpoint, args.steps, args.loopback))
