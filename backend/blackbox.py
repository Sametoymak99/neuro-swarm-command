"""
Neuro-Swarm Command — Flight Blackbox Recorder & Replay Engine
Records timestamped JSONL flight logs containing SNN decisions, cognitive load,
hybrid BCI metrics, and 15-UAV MAVLink/ESP-NOW telemetry for safety audits and replay.
"""

from __future__ import annotations

import json
import pathlib
from datetime import datetime
from typing import Any, Dict, List, Optional

DEFAULT_RECORDINGS_DIR = pathlib.Path(__file__).resolve().parent / "recordings"


class FlightBlackboxRecorder:
    """Lightweight append-only JSONL blackbox recorder for Neuro-Swarm missions."""

    def __init__(self, recordings_dir: pathlib.Path = DEFAULT_RECORDINGS_DIR):
        self.recordings_dir = recordings_dir
        self.is_recording: bool = False
        self.active_session_file: Optional[pathlib.Path] = None
        self.frame_count: int = 0
        self._fp = None

    def start_session(self, tag: str = "mission") -> Dict[str, Any]:
        if self.is_recording:
            return self.get_status()

        self.recordings_dir.mkdir(parents=True, exist_ok=True)
        safe_tag = "".join(c for c in tag.strip() if c.isalnum() or c in ("-", "_")) or "mission"
        ts = datetime.now().strftime("%Y%m%d_%H%M%S")
        self.active_session_file = self.recordings_dir / f"{safe_tag}_{ts}.jsonl"
        self._fp = self.active_session_file.open("a", encoding="utf-8")
        self.is_recording = True
        self.frame_count = 0
        return self.get_status()

    def record(self, packet: Dict[str, Any]) -> None:
        if not self.is_recording or self._fp is None:
            return

        compact = {
            "timestamp": packet.get("timestamp"),
            "board_mode": packet.get("board_mode"),
            "bci_command": packet.get("bci_command"),
            "swarm_command": packet.get("swarm_command"),
            "ai_autonomy_override": packet.get("ai_autonomy_override"),
            "cognitive_load": packet.get("cognitive_load"),
            "confidence": packet.get("confidence"),
            "hybrid_bci": packet.get("hybrid_bci"),
            "channel_rms_uv": packet.get("channel_rms_uv"),
            "energy_metrics": packet.get("energy_metrics"),
            "active_leader_id": (packet.get("drone_bridge") or {}).get("active_leader_id"),
            "mesh_summary": (packet.get("drone_bridge") or {}).get("mesh_summary"),
        }
        self._fp.write(json.dumps(compact) + "\n")
        self._fp.flush()
        self.frame_count += 1

    def stop_session(self) -> Dict[str, Any]:
        status = self.get_status()
        if self._fp is not None:
            self._fp.close()
            self._fp = None
        self.is_recording = False
        status["is_recording"] = False
        return status

    def get_status(self) -> Dict[str, Any]:
        return {
            "is_recording": self.is_recording,
            "session_file": self.active_session_file.name if self.active_session_file else None,
            "frame_count": self.frame_count,
        }

    def list_sessions(self) -> List[Dict[str, Any]]:
        if not self.recordings_dir.exists():
            return []
        sessions: List[Dict[str, Any]] = []
        for fp in sorted(self.recordings_dir.glob("*.jsonl"), reverse=True):
            sessions.append(
                {
                    "filename": fp.name,
                    "size_bytes": fp.stat().st_size,
                }
            )
        return sessions

    def load_session(self, filename: str, limit: int = 500) -> List[Dict[str, Any]]:
        safe_name = pathlib.Path(filename).name
        target = self.recordings_dir / safe_name
        if not target.exists():
            raise FileNotFoundError(f"Blackbox session not found: {safe_name}")
        frames: List[Dict[str, Any]] = []
        with target.open("r", encoding="utf-8") as f:
            for idx, line in enumerate(f):
                if idx >= limit:
                    break
                line = line.strip()
                if line:
                    frames.append(json.loads(line))
        return frames
