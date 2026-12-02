"""
Neuro-Swarm Command — Phase 2 FastAPI + WebSocket Real-Time Telemetry Server
Streams ~20 Hz BrainFlow / PhysioNet Replay 8-ch EEG, Watchdog health, 30s baseline
calibration, PhysioNet-trained snnTorch LIF inference, Cognitive Overload safety gate,
and live MAVLink v2 / ESP-NOW hardware TX packets.
"""

from __future__ import annotations

import asyncio
import json
import logging
import time
from contextlib import asynccontextmanager
from datetime import datetime
from typing import Any, Dict, List, Set

import numpy as np
from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

import config
from blackbox import FlightBlackboxRecorder
from brainflow_acquisition import BrainFlowAcquisition
from drone_bridge import DroneHardwareBridge
from dsp_calibration import DSPCalibrationPipeline
from snn_engine import SNNInferenceEngine

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)-7s | %(name)s | %(message)s",
)
logger = logging.getLogger("neuro_swarm.server")


class TelemetryHub:
    """Coordinates BrainFlow/PhysioNet acquisition, DSP, SNN, MAVLink Bridge, Blackbox, and WS clients."""

    def __init__(self):
        self.acquisition = BrainFlowAcquisition(
            board_mode=config.BOARD_MODE, serial_port=config.SERIAL_PORT
        )
        self.dsp = DSPCalibrationPipeline(sampling_rate=config.SAMPLING_RATE)
        self.snn = SNNInferenceEngine()
        self.drone_bridge = DroneHardwareBridge(mode=config.DRONE_BRIDGE_MODE)
        self.blackbox = FlightBlackboxRecorder()

        self.clients: Set[WebSocket] = set()
        self.stream_task: asyncio.Task | None = None
        self.running = False

        self._last_swarm_command: str = "HOLD"
        self._last_override: bool = False
        self._pre_calib_scenario: str = "AUTO"
        self._event_seq: int = 0
        self.recent_logs: List[Dict[str, Any]] = []

    def emit_log(self, level: str, message: str) -> Dict[str, Any]:
        self._event_seq += 1
        entry = {
            "id": self._event_seq,
            "time": datetime.now().strftime("%H:%M:%S"),
            "level": level,
            "message": message,
        }
        self.recent_logs = (self.recent_logs + [entry])[-45:]
        return entry

    def start_hardware(self) -> None:
        try:
            self.acquisition.start()
            self.dsp.sampling_rate = self.acquisition.sampling_rate
            self.emit_log(
                "SUCCESS",
                f"{self.acquisition.board_label} akışı başlatıldı ({self.acquisition.sampling_rate} Hz, 8 Kanal).",
            )
        except Exception as exc:
            logger.error("Hardware init failed (%s); falling back to SYNTHETIC_BOARD.", exc)
            self.acquisition = BrainFlowAcquisition(board_mode="SYNTHETIC")
            self.acquisition.start()
            self.emit_log(
                "WARNING",
                f"Cyton portu ({config.SERIAL_PORT}) bulunamadı; SYNTHETIC_BOARD moduna geçildi.",
            )

        if self.snn.weights_path.exists():
            acc = self.snn.training_meta.get("val_accuracy_pct", "N/A")
            self.emit_log(
                "SUCCESS",
                f"PhysioNet EEGBCI eğitilmiş SNN ağırlıkları yüklendi (snn_weights.pth · Doğruluk: %{acc}).",
            )
        self.emit_log(
            "INFO",
            f"MAVLink v2 / ESP-NOW Köprüsü aktif (Mod: {self.drone_bridge.mode}, 15 İHA).",
        )

    def stop_hardware(self) -> None:
        self.acquisition.stop()
        self.drone_bridge.close()

    def handle_client_message(self, raw_text: str) -> List[Dict[str, Any]]:
        """Process incoming WebSocket control commands from cockpit, Pipeline walkthrough, or Demo bar."""
        emitted: List[Dict[str, Any]] = []
        action = ""
        scenario = ""
        data: Dict[str, Any] = {}

        try:
            parsed = json.loads(raw_text)
            if isinstance(parsed, str):
                action = parsed.upper().strip()
            elif isinstance(parsed, dict):
                data = parsed
                action = str(parsed.get("action") or parsed.get("type") or "").upper().strip()
                scenario = str(parsed.get("scenario") or parsed.get("command") or "").upper().strip()
        except json.JSONDecodeError:
            action = raw_text.upper().strip()

        if action == "SET_BOARD_MODE":
            req_mode = str(data.get("board_mode", "")).upper().strip()
            active = self.acquisition.switch_mode(req_mode)
            emitted.append(
                self.emit_log(
                    "SUCCESS",
                    f"Veri kaynağı değiştirildi -> {self.acquisition.board_label} ({active})",
                )
            )
            return emitted

        if action == "TOGGLE_LEADER_FAILOVER":
            st = self.drone_bridge.toggle_leader_failover()
            msg = (
                "SELF-HEALING MESH: ALPHA-01 devre dışı -> RELAY-02 otonom yeni lider seçildi!"
                if st["leader_failed"]
                else "ALPHA-01 geri döndü -> Birincil liderlik yeniden devralındı."
            )
            emitted.append(self.emit_log("WARNING" if st["leader_failed"] else "SUCCESS", msg))
            return emitted

        if action == "TRIGGER_EMG_BRAKE":
            self.acquisition.set_scenario("HOLD")
            emitted.append(
                self.emit_log(
                    "CRITICAL",
                    "ÇENE EMG ACİL FRENİ (150ms) — Tüm 15 İHA anlık güvenli HOLD konumuna kilitlendi!",
                )
            )
            return emitted

        if action == "TOGGLE_ELECTRODE_FAULT":
            ch = str(data.get("channel", "")).strip()
            if ch in config.ELECTRODE_MAP and self.acquisition.board_mode != "CYTON":
                new_state = self.acquisition.toggle_channel_fault(ch)
                emitted.append(
                    self.emit_log(
                        "WARNING" if new_state != "AUTO" else "INFO",
                        f"Elektrot {ch} temas testi -> {new_state}",
                    )
                )
            return emitted

        if action == "START_CALIBRATION" or scenario == "START_CALIBRATION":
            if not self.dsp.is_calibrating:
                self._pre_calib_scenario = self.acquisition.active_scenario
                if self.acquisition.board_mode in {"SYNTHETIC", "DATASET_REPLAY"}:
                    self.acquisition.set_scenario("RESTING")
                self.dsp.start_calibration()
                emitted.append(
                    self.emit_log(
                        "INFO",
                        "30sn Resting-State Baseline Kalibrasyonu başlatıldı. Operatör dinlenme modunda.",
                    )
                )
            return emitted

        target_scenario = scenario if action in ("SET_SCENARIO", "SCENARIO", "COMMAND", "") else action
        valid_scenarios = {"AUTO", "SEARCH", "GATHER", "RTL", "HOLD", "OVERLOAD"}
        if target_scenario in valid_scenarios:
            if self.dsp.is_calibrating:
                self.dsp.is_calibrating = False
                emitted.append(
                    self.emit_log("WARNING", "Kalibrasyon manuel senaryo seçimiyle kesildi.")
                )
            self.acquisition.set_scenario(target_scenario)
            level = "CRITICAL" if target_scenario == "OVERLOAD" else "INFO"
            label_map = {
                "AUTO": "OTOMATİK DÖNGÜ (Canlı EEG Akışı)",
                "SEARCH": "MOTOR HAYALİ -> SEARCH (Geniş Saha Taraması)",
                "GATHER": "MOTOR HAYALİ -> GATHER (Merkez Yörünge Toplanma)",
                "RTL": "MOTOR HAYALİ -> RTL (Üsse Dönüş)",
                "HOLD": "DİNLENME / HOLD (Mevcut İrtifa Koruma)",
                "OVERLOAD": "STRES ENJEKSİYONU -> Bilişsel Aşırı Yüklenme Senaryosu",
            }
            emitted.append(
                self.emit_log(
                    level, f"Senaryo aktif: {label_map.get(target_scenario, target_scenario)}"
                )
            )

        return emitted

    async def broadcast(self, payload: Dict[str, Any]) -> None:
        if not self.clients:
            return
        msg = json.dumps(payload)
        stale: List[WebSocket] = []
        for ws in list(self.clients):
            try:
                await ws.send_text(msg)
            except Exception:
                stale.append(ws)
        for ws in stale:
            self.clients.discard(ws)

    async def telemetry_loop(self) -> None:
        """Main ~20 Hz real-time BrainFlow/Replay -> DSP -> SNN -> Safety Gate -> MAVLink loop."""
        self.running = True
        await asyncio.sleep(0.25)

        while self.running:
            loop_start = time.perf_counter()
            events_this_tick: List[Dict[str, Any]] = []

            try:
                raw_window, n_new = self.acquisition.poll_latest_window()
                watchdog = self.acquisition.get_watchdog_telemetry()
                contacts = self.acquisition.evaluate_contact_quality(raw_window)
                filtered_8_30, spike_features, norm_ratios, just_calibrated = (
                    self.dsp.process_and_encode(raw_window)
                )

                if just_calibrated:
                    if self.acquisition.board_mode in {"SYNTHETIC", "DATASET_REPLAY"}:
                        restore = (
                            self._pre_calib_scenario
                            if self._pre_calib_scenario != "RESTING"
                            else "AUTO"
                        )
                        self.acquisition.set_scenario(restore)
                    events_this_tick.append(
                        self.emit_log(
                            "SUCCESS",
                            "30sn Baseline Kalibrasyonu tamamlandı. Kişiye özel SNN spike eşikleri kilitlendi.",
                        )
                    )

                snn_out = self.snn.infer(spike_features, norm_ratios)
                cognitive_load = snn_out["cognitive_load"]
                bci_command = snn_out["bci_command"]

                # Safety Gate: Cognitive Overload (>80%) OR Hardware Watchdog Dropout
                ai_override = bool(cognitive_load > config.COGNITIVE_OVERLOAD_THRESHOLD)
                if ai_override:
                    effective_swarm_command = "AI_AUTONOMY_OVERRIDE"
                elif watchdog["safe_hold_active"] or self.dsp.is_calibrating:
                    effective_swarm_command = "HOLD"
                else:
                    effective_swarm_command = bci_command

                if ai_override != self._last_override:
                    self._last_override = ai_override
                    if ai_override:
                        events_this_tick.append(
                            self.emit_log(
                                "CRITICAL",
                                f"BİLİŞSEL AŞIRI YÜKLENME ({cognitive_load:.1f}% > 80%) — BCI kilitlendi, AI Otonomi devraldı!",
                            )
                        )
                    else:
                        events_this_tick.append(
                            self.emit_log(
                                "SUCCESS",
                                f"Bilişsel yük normale döndü ({cognitive_load:.1f}%). Operatör SNN-BCI kontrolü yeniden aktif.",
                            )
                        )

                if effective_swarm_command != self._last_swarm_command:
                    self._last_swarm_command = effective_swarm_command
                    if not ai_override:
                        events_this_tick.append(
                            self.emit_log(
                                "COMMAND",
                                f"SNN Komut Çıkarımı: {effective_swarm_command} (Güven: %{snn_out['confidence']*100:.0f})",
                            )
                        )

                # Step MAVLink v2 / ESP-NOW Drone Hardware Bridge
                bridge_out = self.drone_bridge.step_swarm_Setpoints(
                    effective_swarm_command, ai_override
                )

                n_trace = min(
                    config.EEG_PACKET_SAMPLES, max(n_new, 8), filtered_8_30.shape[1] - 32
                )
                end_idx = filtered_8_30.shape[1] - 30
                start_idx = max(0, end_idx - n_trace)
                oscilloscope_chunk = np.round(
                    filtered_8_30[:, start_idx:end_idx], 2
                ).tolist()
                ch_rms_uv = np.round(
                    np.sqrt(np.mean(filtered_8_30[:, 30:-30] ** 2, axis=1)), 2
                ).tolist()

                board_badge = self.acquisition.board_label
                if self.acquisition.board_mode == "CYTON":
                    board_badge = "OPENBCI CYTON 8-CH READY"

                packet: Dict[str, Any] = {
                    "timestamp": round(time.time(), 3),
                    "board_mode": self.acquisition.board_mode,
                    "board_label": board_badge,
                    "serial_port": config.SERIAL_PORT,
                    "sampling_rate": self.acquisition.sampling_rate,
                    "channels": config.ELECTRODE_MAP,
                    "watchdog": watchdog,
                    "eeg_filtered": oscilloscope_chunk,
                    "channel_rms_uv": ch_rms_uv,
                    "contact_quality": contacts,
                    "calibration": self.dsp.get_calibration_status(),
                    "spike_raster": snn_out["spike_raster"],
                    "bci_command": bci_command,
                    "swarm_command": effective_swarm_command,
                    "ai_autonomy_override": ai_override,
                    "confidence": snn_out["confidence"],
                    "command_probs": snn_out["command_probs"],
                    "cognitive_load": cognitive_load,
                    "active_scenario": self.acquisition.active_scenario,
                    "effective_intent": self.acquisition.get_effective_intent(),
                    "model_info": snn_out["model_info"],
                    "energy_metrics": snn_out["energy_metrics"],
                    "hybrid_bci": self.dsp.last_hybrid_metrics,
                    "blackbox": self.blackbox.get_status(),
                    "drone_bridge": bridge_out,
                    "swarm_status": {
                        "drone_count": config.SWARM_DRONE_COUNT,
                        "formation": effective_swarm_command,
                        "bci_locked": ai_override
                        or self.dsp.is_calibrating
                        or watchdog["safe_hold_active"],
                    },
                    "events": events_this_tick,
                }

                self.blackbox.record(packet)
                await self.broadcast(packet)
            except Exception as exc:
                logger.exception("Transient error in telemetry_loop: %s", exc)

            elapsed = time.perf_counter() - loop_start
            await asyncio.sleep(max(0.005, config.STREAM_INTERVAL_SEC - elapsed))


hub = TelemetryHub()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    hub.start_hardware()
    hub.stream_task = asyncio.create_task(hub.telemetry_loop())
    yield
    hub.running = False
    if hub.stream_task is not None:
        hub.stream_task.cancel()
        try:
            await hub.stream_task
        except asyncio.CancelledError:
            pass
    hub.stop_hardware()


app = FastAPI(
    title="Neuro-Swarm Command API (Phase 2)",
    description="BrainFlow + PhysioNet SNN-BCI + MAVLink/ESP-NOW 3D UAV Swarm Command Center",
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
async def health_check() -> Dict[str, Any]:
    return {
        "status": "online",
        "version": "2.0.0",
        "board_mode": hub.acquisition.board_mode,
        "board_label": hub.acquisition.board_label,
        "sampling_rate": hub.acquisition.sampling_rate,
        "channels": config.ELECTRODE_MAP,
        "watchdog": hub.acquisition.get_watchdog_telemetry(),
        "model_info": {
            "weights_source": hub.snn.weights_source,
            "metadata": hub.snn.training_meta,
        },
        "drone_bridge_mode": hub.drone_bridge.mode,
        "calibration": hub.dsp.get_calibration_status(),
    }


@app.get("/api/export/report")
async def export_mission_report() -> Dict[str, Any]:
    """Export structured JSON engineering, SNN energy, and swarm mission report."""
    return {
        "project": "Neuro-Swarm Command",
        "generated_at": datetime.now().isoformat(),
        "acquisition": {
            "board_mode": hub.acquisition.board_mode,
            "board_label": hub.acquisition.board_label,
            "sampling_rate_hz": hub.acquisition.sampling_rate,
            "channels": config.ELECTRODE_MAP,
            "watchdog": hub.acquisition.get_watchdog_telemetry(),
        },
        "snn_model": {
            "weights_source": hub.snn.weights_source,
            "metadata": hub.snn.training_meta,
            "cumulative_sops": hub.snn._cumulative_sops,
            "cumulative_macs": hub.snn._cumulative_macs,
        },
        "swarm_bridge": {
            "mode": hub.drone_bridge.mode,
            "active_leader_id": hub.drone_bridge.active_leader_id,
            "leader_failed": hub.drone_bridge.leader_failed,
            "total_tx_packets": hub.drone_bridge._tx_seq,
            "recent_mavlink_frames": hub.drone_bridge.recent_tx_frames[-10:],
        },
        "mission_events": hub.recent_logs[-25:],
    }


@app.get("/api/profiles")
async def list_calibration_profiles() -> Dict[str, Any]:
    return {
        "active_profile": hub.dsp.active_profile_name,
        "profiles": hub.dsp.list_profiles(),
    }


@app.post("/api/profiles/save")
async def save_calibration_profile(name: str = "operator_default") -> Dict[str, Any]:
    saved = hub.dsp.save_profile(name)
    hub.emit_log("SUCCESS", f"Operatör kalibrasyon profili kaydedildi: {saved['profile_name']}")
    return saved


@app.post("/api/profiles/load/{name}")
async def load_calibration_profile(name: str) -> Dict[str, Any]:
    try:
        loaded = hub.dsp.load_profile(name)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    hub.emit_log("SUCCESS", f"Operatör kalibrasyon profili yüklendi: {loaded['profile_name']}")
    return loaded


@app.post("/api/blackbox/start")
async def start_blackbox(tag: str = "mission") -> Dict[str, Any]:
    st = hub.blackbox.start_session(tag)
    hub.emit_log("INFO", f"Uçuş Kara Kutusu kaydı başlatıldı: {st['session_file']}")
    return st


@app.post("/api/blackbox/stop")
async def stop_blackbox() -> Dict[str, Any]:
    st = hub.blackbox.stop_session()
    hub.emit_log(
        "SUCCESS", f"Uçuş Kara Kutusu kaydı tamamlandı ({st['frame_count']} telemetri karesi)."
    )
    return st


@app.get("/api/blackbox/sessions")
async def list_blackbox_sessions() -> Dict[str, Any]:
    return {
        "status": hub.blackbox.get_status(),
        "sessions": hub.blackbox.list_sessions(),
    }


@app.get("/api/blackbox/sessions/{filename}")
async def get_blackbox_session(filename: str, limit: int = 500) -> Dict[str, Any]:
    try:
        frames = hub.blackbox.load_session(filename, limit=limit)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return {"filename": filename, "count": len(frames), "frames": frames}


@app.websocket("/ws")
async def websocket_telemetry(ws: WebSocket) -> None:
    await ws.accept()
    hub.clients.add(ws)
    await ws.send_text(
        json.dumps(
            {
                "type": "INIT_LOGS",
                "events": hub.recent_logs,
                "mavlink_frames": hub.drone_bridge.recent_tx_frames,
            }
        )
    )
    try:
        while True:
            raw_msg = await ws.receive_text()
            emitted = hub.handle_client_message(raw_msg)
            if emitted:
                await hub.broadcast({"type": "EVENT_BATCH", "events": emitted})
    except WebSocketDisconnect:
        hub.clients.discard(ws)
    except Exception as exc:
        logger.debug("WebSocket connection closed: %s", exc)
        hub.clients.discard(ws)


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=False)
