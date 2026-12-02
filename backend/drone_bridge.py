"""
MAVLink v2 & ESP-NOW Swarm Mesh Communication Bridge
Computes:
  1. 15-UAV 3D NED positions & roles (ALPHA-01 Leader, Mesh Relays, Wingmen)
  2. Dynamic Inter-Drone Ad-Hoc Mesh Topology (ESP-NOW P2P links, RSSI dBm, multi-hop routing)
  3. Standard MAVLink v2 (SET_POSITION_TARGET_LOCAL_NED / COMMAND_LONG) binary frames
"""

from __future__ import annotations

import json
import logging
import math
import socket
import time
from datetime import datetime
from typing import Any, Dict, List, Tuple

from pymavlink import mavutil
from pymavlink.dialects.v20 import common as mavlink2

import config

logger = logging.getLogger("neuro_swarm.drone_bridge")

POSITION_TARGET_TYPEMASK = 0b0000110111111000
MESH_MAX_RANGE_M = 34.0


class DroneHardwareBridge:
    """
    Translates SNN/AI swarm commands into 3D trajectories, P2P inter-drone ESP-NOW
    mesh links, and hardware-ready MAVLink v2 frames for 15 autonomous UAVs.
    """

    def __init__(
        self,
        mode: str = config.DRONE_BRIDGE_MODE,
        udp_endpoint: str = config.MAVLINK_UDP_ENDPOINT,
    ):
        self.mode = mode.upper().strip()
        self.udp_endpoint = udp_endpoint
        self.drone_count = config.SWARM_DRONE_COUNT
        self.boot_wall_time = time.time()

        self.mav_encoder = mavlink2.MAVLink(None, srcSystem=255, srcComponent=190)

        self._mav_conn = None
        self._esp_udp_sock: socket.socket | None = None
        self._last_swarm_command: str = ""
        self._round_robin_uav: int = 0
        self._tx_seq: int = 0
        self._tx_bytes_total: int = 0
        self._tx_timestamps: List[float] = []
        self.recent_tx_frames: List[Dict[str, Any]] = []
        self.leader_failed: bool = False
        self.active_leader_id: int = 1

        self._init_transport()

    def toggle_leader_failover(self) -> Dict[str, Any]:
        """Simulate ALPHA-01 failure and trigger decentralized RELAY-02 leader promotion."""
        self.leader_failed = not self.leader_failed
        self.active_leader_id = 2 if self.leader_failed else 1
        return {
            "leader_failed": self.leader_failed,
            "active_leader_id": self.active_leader_id,
        }

    def _init_transport(self) -> None:
        if self.mode == "DRY_RUN":
            logger.info("DroneHardwareBridge initialized in DRY_RUN mode (MAVLink v2 + ESP-NOW Mesh).")
            return

        try:
            if self.mode == "MAVLINK_UDP":
                self._mav_conn = mavutil.mavlink_connection(self.udp_endpoint)
            elif self.mode == "MAVLINK_SERIAL":
                self._mav_conn = mavutil.mavlink_connection(
                    config.MAVLINK_SERIAL_PORT, baud=config.MAVLINK_SERIAL_BAUD
                )
            elif self.mode == "ESP_NOW_UDP":
                self._esp_udp_sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
                self._esp_udp_sock.setblocking(False)
        except Exception as exc:
            logger.warning("Physical drone bridge unavailable (%s); using DRY_RUN.", exc)
            self.mode = "DRY_RUN"

    def close(self) -> None:
        if self._mav_conn is not None:
            try:
                self._mav_conn.close()
            except Exception:
                pass
        if self._esp_udp_sock is not None:
            try:
                self._esp_udp_sock.close()
            except Exception:
                pass

    def _compute_uav_ned_target(
        self, uav_idx: int, swarm_command: str, elapsed: float
    ) -> Tuple[float, float, float, float]:
        n = self.drone_count
        if swarm_command == "AI_AUTONOMY_OVERRIDE":
            ang = (uav_idx / n) * 2.0 * math.pi + elapsed * 0.52
            rad = 25.0 + (1.5 if uav_idx % 2 == 0 else -1.5)
            north = math.cos(ang) * rad
            east = math.sin(ang) * rad
            alt = 23.5
            yaw = ang + math.pi / 2.0
        elif swarm_command == "SEARCH":
            ring = uav_idx % 3
            idx_in_ring = uav_idx // 3
            radii = (16.5, 30.5, 44.0)
            speeds = (0.34, -0.24, 0.18)
            ang = (idx_in_ring / 5.0) * 2.0 * math.pi + elapsed * speeds[ring]
            rad = radii[ring] + math.sin(elapsed * 0.7 + uav_idx) * 3.0
            north = math.cos(ang) * rad
            east = math.sin(ang) * rad
            alt = 11.5 + ring * 1.5
            yaw = ang + (math.pi / 2.0 if speeds[ring] > 0 else -math.pi / 2.0)
        elif swarm_command == "GATHER":
            head = elapsed * 0.38
            lead_n = math.cos(head) * 11.0
            lead_e = math.sin(head) * 11.0
            fn, fe = -math.sin(head), math.cos(head)
            rn, re = math.cos(head), math.sin(head)
            rank = math.ceil(uav_idx / 2.0)
            side = 0 if uav_idx == 0 else (1 if uav_idx % 2 == 1 else -1)
            north = lead_n - fn * rank * 2.55 + rn * side * rank * 2.35
            east = lead_e - fe * rank * 2.55 + re * side * rank * 2.35
            alt = 14.0 + rank * 0.2
            yaw = math.atan2(fe, fn)
        elif swarm_command == "RTL":
            if uav_idx == 0:
                north, east = 0.0, 0.0
            else:
                inner = uav_idx <= 6
                cnt = 6 if inner else 8
                slot = (uav_idx - 1) if inner else (uav_idx - 7)
                rad = 3.4 if inner else 6.6
                ang = (slot / cnt) * 2.0 * math.pi
                north, east = math.cos(ang) * rad, math.sin(ang) * rad
            alt = 0.8
            yaw = 0.0
        else:  # HOLD
            ang = (uav_idx / n) * 2.0 * math.pi + elapsed * 0.16
            rad = 17.5 + (uav_idx % 3) * 2.2
            north = math.cos(ang) * rad
            east = math.sin(ang) * rad
            alt = 12.5
            yaw = ang + math.pi / 2.0

        return round(north, 2), round(east, 2), round(-alt, 2), round(yaw, 2)

    def _compute_mesh_topology(
        self, uav_coords: List[Tuple[float, float, float]]
    ) -> Tuple[List[Dict[str, Any]], Dict[str, Any]]:
        """
        Build dynamic ESP-NOW P2P Swarm Mesh graph across all 15 UAVs:
          - UAV-01 is Swarm Leader (GCS Uplink Gateway)
          - UAV-02..04 are Primary Mesh Relays
          - Links connect nearest neighbors within MESH_MAX_RANGE_M with RSSI (dBm)
        """
        links: List[Dict[str, Any]] = []
        seen_pairs = set()
        peer_counts = [0] * self.drone_count
        rssi_accum: List[float] = []

        for i in range(self.drone_count):
            dists: List[Tuple[float, int]] = []
            n1, e1, d1 = uav_coords[i]
            for j in range(self.drone_count):
                if i == j:
                    continue
                n2, e2, d2 = uav_coords[j]
                dist_m = math.sqrt((n1 - n2) ** 2 + (e1 - e2) ** 2 + (d1 - d2) ** 2)
                dists.append((dist_m, j))
            dists.sort(key=lambda x: x[0])

            # Connect up to 2 nearest peers within range (or nearest 1 if stretched out)
            for rank_idx, (dist_m, j) in enumerate(dists[:2]):
                if rank_idx > 0 and dist_m > MESH_MAX_RANGE_M:
                    continue
                a, b = (i, j) if i < j else (j, i)
                if (a, b) in seen_pairs:
                    continue
                seen_pairs.add((a, b))
                peer_counts[a] += 1
                peer_counts[b] += 1

                # Free-space path loss approximation @ 2.4 GHz ESP-NOW
                rssi_dbm = round(-42.0 - 18.5 * math.log10(max(dist_m, 1.0)), 1)
                rssi_accum.append(rssi_dbm)
                quality = "STRONG" if rssi_dbm > -64 else "MEDIUM" if rssi_dbm > -74 else "WEAK"
                links.append(
                    {
                        "from": a + 1,
                        "to": b + 1,
                        "dist_m": round(dist_m, 1),
                        "rssi_dbm": rssi_dbm,
                        "quality": quality,
                    }
                )

        avg_rssi = round(sum(rssi_accum) / max(len(rssi_accum), 1), 1)
        summary = {
            "protocol": "ESP-NOW 2.4GHz P2P + MAVLink",
            "leader_id": self.active_leader_id,
            "leader_failed": self.leader_failed,
            "active_links": len(links),
            "avg_rssi_dbm": avg_rssi,
            "mesh_latency_ms": round(2.1 + 0.08 * len(links), 1),
            "consensus_health_pct": 100.0 if min(peer_counts) >= 1 else 93.3,
        }
        return links, summary

    def _transmit_raw_bytes(self, raw_bytes: bytes, esp_payload: Dict[str, Any]) -> None:
        if self.mode in ("MAVLINK_UDP", "MAVLINK_SERIAL") and self._mav_conn is not None:
            try:
                self._mav_conn.write(raw_bytes)
            except Exception:
                pass
        elif self.mode == "ESP_NOW_UDP" and self._esp_udp_sock is not None:
            try:
                datagram = json.dumps(esp_payload, separators=(",", ":")).encode("utf-8")
                self._esp_udp_sock.sendto(
                    datagram, (config.ESP_NOW_GATEWAY_HOST, config.ESP_NOW_GATEWAY_PORT)
                )
            except Exception:
                pass

    def step_swarm_Setpoints(self, swarm_command: str, ai_override: bool) -> Dict[str, Any]:
        now = time.time()
        elapsed = now - self.boot_wall_time
        boot_ms = int(elapsed * 1000.0) & 0xFFFFFFFF
        new_frames: List[Dict[str, Any]] = []

        if swarm_command != self._last_swarm_command:
            self._last_swarm_command = swarm_command
            if swarm_command == "RTL":
                mav_cmd = mavlink2.MAV_CMD_NAV_RETURN_TO_LAUNCH
                cmd_name = "MAV_CMD_NAV_RTL"
            elif swarm_command == "HOLD":
                mav_cmd = mavlink2.MAV_CMD_NAV_LOITER_UNLIM
                cmd_name = "MAV_CMD_LOITER_UNLIM"
            else:
                mav_cmd = mavlink2.MAV_CMD_DO_SET_MODE
                cmd_name = (
                    "MAV_CMD_AI_SHIELD_OVERRIDE"
                    if ai_override
                    else f"MAV_CMD_GUIDED_{swarm_command}"
                )

            cmd_msg = self.mav_encoder.command_long_encode(
                0,
                1,
                mav_cmd,
                0,
                1.0 if ai_override else 4.0,
                float(self.drone_count),
                23.5 if ai_override else 12.5,
                0.0,
                0.0,
                0.0,
                0.0,
            )
            packed_cmd = cmd_msg.pack(self.mav_encoder)
            self._tx_seq += 1
            self._tx_bytes_total += len(packed_cmd)
            self._tx_timestamps.append(now)

            esp_bcast = {
                "proto": "ESP-NOW",
                "seq": self._tx_seq,
                "src": "GCS->UAV01",
                "dst": "MESH_BCAST",
                "cmd": swarm_command,
            }
            self._transmit_raw_bytes(packed_cmd, esp_bcast)

            new_frames.append(
                {
                    "seq": self._tx_seq,
                    "time": datetime.now().strftime("%H:%M:%S.%f")[:-3],
                    "msg_type": "COMMAND_LONG (#76)",
                    "target": "GCS -> ALPHA-01 -> MESH",
                    "summary": cmd_name,
                    "hex": packed_cmd[:18].hex(" ").upper() + " ..",
                    "esp_now": json.dumps(esp_bcast, separators=(",", ":")),
                    "len_bytes": len(packed_cmd),
                }
            )

        spotlight_uav = self._round_robin_uav % self.drone_count
        self._round_robin_uav += 1
        uav_coords: List[Tuple[float, float, float]] = []

        for uav_idx in range(self.drone_count):
            sys_id = uav_idx + 1
            north, east, down, yaw = self._compute_uav_ned_target(
                uav_idx, swarm_command, elapsed
            )
            uav_coords.append((north, east, down))

            pos_msg = self.mav_encoder.set_position_target_local_ned_encode(
                boot_ms,
                sys_id,
                1,
                mavlink2.MAV_FRAME_LOCAL_NED,
                POSITION_TARGET_TYPEMASK,
                north,
                east,
                down,
                0.0,
                0.0,
                0.0,
                0.0,
                0.0,
                0.0,
                yaw,
                0.0,
            )
            packed_pos = pos_msg.pack(self.mav_encoder)
            self._tx_seq += 1
            self._tx_bytes_total += len(packed_pos)
            self._tx_timestamps.append(now)

            esp_pkt = {
                "proto": "ESP-NOW",
                "uav": sys_id,
                "ned": [north, east, down],
            }
            self._transmit_raw_bytes(packed_pos, esp_pkt)

            if uav_idx == spotlight_uav and (self._round_robin_uav % 3 == 0):
                peer_next = ((uav_idx + 1) % self.drone_count) + 1
                new_frames.append(
                    {
                        "seq": self._tx_seq,
                        "time": datetime.now().strftime("%H:%M:%S.%f")[:-3],
                        "msg_type": "MESH_SYNC + NED (#84)",
                        "target": f"U{sys_id:02d} <-> U{peer_next:02d}",
                        "summary": f"N:{north:+5.1f} E:{east:+5.1f} Alt:{-down:4.1f}m",
                        "hex": packed_pos[:16].hex(" ").upper() + " ..",
                        "esp_now": json.dumps(esp_pkt, separators=(",", ":")),
                        "len_bytes": len(packed_pos),
                    }
                )

        mesh_links, mesh_summary = self._compute_mesh_topology(uav_coords)

        cutoff = now - 1.0
        self._tx_timestamps = [ts for ts in self._tx_timestamps if ts >= cutoff]
        if new_frames:
            self.recent_tx_frames = (self.recent_tx_frames + new_frames)[-24:]

        return {
            "bridge_mode": self.mode,
            "protocol": "MAVLink v2 + ESP-NOW Mesh",
            "active_leader_id": self.active_leader_id,
            "tx_pkt_per_sec": len(self._tx_timestamps),
            "tx_seq": self._tx_seq,
            "lead_target_ned": list(uav_coords[0]),
            "mesh_summary": mesh_summary,
            "mesh_links": mesh_links,
            "new_tx_frames": new_frames,
        }
