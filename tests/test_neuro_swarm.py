"""
Neuro-Swarm Command — Automated Verification Suite (pytest)
Covers:
  1. BrainFlow 50 Hz Notch + 8-30 Hz Bandpass DSP & Spike Encoding
  2. EOG Eye-Blink Artifact Suppression, EMG Jaw-Clench Brake & SSVEP Frequency Estimator
  3. Operator Calibration Profile Persistence (save / list / load)
  4. PhysioNet-trained snnTorch LIF Inference & SOPs vs. MACs Energy Savings
  5. >80% Cognitive Overload AI Autonomy Safety Gate
  6. MAVLink v2 Binary Framing (0xFD) + ESP-NOW P2P Mesh + Self-Healing Leader Failover
  7. Flight Blackbox JSONL Recording & Replay
  8. Parametric Manufacturable CAD Generation (.STL & .DXF)
"""

from __future__ import annotations

import pathlib
import sys

import numpy as np
import pytest

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
sys.path.insert(0, str(ROOT / "cad"))

import config  # noqa: E402
from blackbox import FlightBlackboxRecorder  # noqa: E402
from drone_bridge import DroneHardwareBridge  # noqa: E402
from dsp_calibration import DSPCalibrationPipeline  # noqa: E402
from generate_frame_cad import generate_all  # noqa: E402
from snn_engine import SNNInferenceEngine  # noqa: E402


def _make_synthetic_eeg(
    fs: int = 250,
    n_samples: int = 250,
    emg_uv: float = 0.0,
    ssvep_hz: float | None = None,
    blink_uv: float = 0.0,
) -> np.ndarray:
    t = np.arange(n_samples, dtype=np.float64) / fs
    rng = np.random.default_rng(42)
    raw = rng.normal(0.0, 8.0, size=(config.NUM_CHANNELS, n_samples))
    # Baseline 10 Hz Mu + 20 Hz Beta + 50 Hz mains interference
    for ch in range(config.NUM_CHANNELS):
        raw[ch] += 12.0 * np.sin(2 * np.pi * 10.5 * t) + 6.0 * np.sin(2 * np.pi * 20.0 * t)
        raw[ch] += 25.0 * np.sin(2 * np.pi * 50.0 * t)

    if blink_uv > 0.0:
        # Inject realistic slow EOG eye-blink pulse on Fp1 (3) and Fp2 (4)
        blink = blink_uv * np.exp(-0.5 * ((t - 0.5) / 0.04) ** 2)
        raw[3] += blink
        raw[4] += blink

    if emg_uv > 0.0:
        # Inject 75 Hz jaw-clench EMG burst on frontal channels
        emg = emg_uv * np.sin(2 * np.pi * 75.0 * t) + (emg_uv * 0.6) * np.sin(2 * np.pi * 85.0 * t)
        for ch in (3, 4, 5, 6):
            raw[ch] += emg

    if ssvep_hz is not None:
        raw[7] += 35.0 * np.sin(2 * np.pi * ssvep_hz * t)

    return raw


def test_dsp_filtering_and_eog_suppression():
    dsp = DSPCalibrationPipeline(sampling_rate=250)
    raw_with_blink = _make_synthetic_eeg(blink_uv=240.0)

    cleaned, blink_detected = dsp.suppress_eog_blinks(raw_with_blink)
    assert blink_detected is True
    assert np.max(np.abs(cleaned[3] - np.median(cleaned[3]))) < 100.0

    filtered, spikes, norm_ratios, just_calib = dsp.process_and_encode(raw_with_blink)
    assert filtered.shape == (8, 250)
    assert spikes.shape == (config.SNN_TIMESTEPS, 16)
    assert norm_ratios.shape == (8,)
    assert just_calib is False
    assert dsp.last_hybrid_metrics["eog_blink_suppressed"] is True


def test_hybrid_bci_emg_brake_and_ssvep_decoding():
    dsp = DSPCalibrationPipeline(sampling_rate=250)

    raw_calm = _make_synthetic_eeg()
    calm_metrics = dsp.analyze_hybrid_bci(raw_calm)
    assert calm_metrics["emg_brake_triggered"] is False

    raw_jaw = _make_synthetic_eeg(emg_uv=90.0)
    jaw_metrics = dsp.analyze_hybrid_bci(raw_jaw)
    assert jaw_metrics["emg_brake_triggered"] is True
    assert jaw_metrics["emg_rms_uv"] > 48.0

    raw_ssvep_12 = _make_synthetic_eeg(ssvep_hz=12.0)
    ssvep_metrics = dsp.analyze_hybrid_bci(raw_ssvep_12)
    assert ssvep_metrics["ssvep_target"] == "BETA_12HZ"
    assert ssvep_metrics["ssvep_snr_db"] >= 7.5


def test_calibration_profile_save_and_load(tmp_path: pathlib.Path):
    dsp = DSPCalibrationPipeline(sampling_rate=250)
    dsp.baseline_rms = np.array([11.1, 12.2, 13.3, 9.4, 9.5, 9.6, 9.7, 8.8])
    saved = dsp.save_profile("pilot_alpha", profiles_dir=tmp_path)
    assert saved["profile_name"] == "pilot_alpha"

    profiles = DSPCalibrationPipeline.list_profiles(profiles_dir=tmp_path)
    assert len(profiles) == 1
    assert profiles[0]["profile_name"] == "pilot_alpha"

    dsp2 = DSPCalibrationPipeline(sampling_rate=250)
    dsp2.load_profile("pilot_alpha", profiles_dir=tmp_path)
    assert dsp2.is_calibrated is True
    assert dsp2.active_profile_name == "pilot_alpha"
    assert np.allclose(dsp2.baseline_rms, dsp.baseline_rms, atol=1e-3)


def test_snn_inference_energy_savings_and_overload_gate():
    snn = SNNInferenceEngine()
    assert snn.weights_path.exists(), "PhysioNet trained snn_weights.pth should exist"

    # Normal resting/motor spike tensor
    rng = np.random.default_rng(7)
    calm_spikes = (rng.random((config.SNN_TIMESTEPS, 16)) < 0.12).astype(np.float32)
    calm_ratios = np.array([0.85, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0])
    out_calm = snn.infer(calm_spikes, calm_ratios)

    assert out_calm["bci_command"] in {"SEARCH", "GATHER", "RTL", "HOLD"}
    assert out_calm["energy_metrics"]["energy_saving_pct"] > 80.0
    assert out_calm["cognitive_load"] < config.COGNITIVE_OVERLOAD_THRESHOLD

    # High frontal overload ratios -> cognitive load > 80%
    stress_spikes = np.ones((config.SNN_TIMESTEPS, 16), dtype=np.float32)
    stress_ratios = np.array([1.0, 1.0, 1.0, 3.1, 3.0, 2.9, 3.0, 2.8])
    for _ in range(8):
        out_stress = snn.infer(stress_spikes, stress_ratios)
    assert out_stress["cognitive_load"] > config.COGNITIVE_OVERLOAD_THRESHOLD


def test_mavlink_v2_bridge_mesh_and_leader_failover():
    bridge = DroneHardwareBridge(mode="DRY_RUN")
    res = bridge.step_swarm_Setpoints("SEARCH", ai_override=False)

    assert res["active_leader_id"] == 1
    assert res["tx_seq"] > 0
    assert res["mesh_summary"]["active_links"] > 0
    assert any(frame["hex"].startswith("FD") for frame in res["new_tx_frames"])

    # Trigger Self-Healing Leader Failover (ALPHA-01 -> RELAY-02)
    fail_state = bridge.toggle_leader_failover()
    assert fail_state["leader_failed"] is True
    assert fail_state["active_leader_id"] == 2
    bridge.close()


def test_blackbox_flight_recorder(tmp_path: pathlib.Path):
    bb = FlightBlackboxRecorder(recordings_dir=tmp_path)
    st = bb.start_session("unit_test")
    assert st["is_recording"] is True

    bb.record(
        {
            "timestamp": 1700000000.0,
            "board_mode": "SYNTHETIC",
            "bci_command": "SEARCH",
            "swarm_command": "SEARCH",
            "ai_autonomy_override": False,
            "cognitive_load": 24.5,
            "confidence": 0.91,
        }
    )
    end_st = bb.stop_session()
    assert end_st["is_recording"] is False
    assert end_st["frame_count"] == 1

    sessions = bb.list_sessions()
    assert len(sessions) == 1
    loaded = bb.load_session(sessions[0]["filename"])
    assert len(loaded) == 1
    assert loaded[0]["swarm_command"] == "SEARCH"


def test_parametric_cad_generator(tmp_path: pathlib.Path):
    out = generate_all(output_dir=tmp_path)
    frame_stl = pathlib.Path(out["frame_stl"])
    esp_stl = pathlib.Path(out["esp32_mount_stl"])
    plate_dxf = pathlib.Path(out["bottom_plate_dxf"])

    assert frame_stl.exists() and frame_stl.stat().st_size > 1000
    assert esp_stl.exists() and esp_stl.stat().st_size > 500
    assert plate_dxf.exists()
    dxf_text = plate_dxf.read_text(encoding="utf-8")
    assert "ENTITIES" in dxf_text and "FC_STACK_30_5MM" in dxf_text and "EOF" in dxf_text
