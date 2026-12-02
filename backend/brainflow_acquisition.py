"""
BrainFlow Acquisition Wrapper + PhysioNet DATASET_REPLAY + Auto-Reconnect Watchdog
Supports:
  - "SYNTHETIC":      BrainFlow BoardIds.SYNTHETIC_BOARD + live physiological modulation
  - "DATASET_REPLAY": Streams real recorded human EEG trials from PhysioNet EEGBCI @ 250 Hz
  - "CYTON":          Real 8-channel OpenBCI Cyton serial stream + fault-tolerant Watchdog
"""

from __future__ import annotations

import logging
import math
import time
from pathlib import Path
from typing import Any, Dict, List, Tuple

import numpy as np
from brainflow.board_shim import BoardIds, BoardShim, BrainFlowInputParams

import config

logger = logging.getLogger("neuro_swarm.acquisition")


class BrainFlowAcquisition:
    """
    Real-time 8-channel EEG stream manager with fault-tolerant Auto-Reconnect Watchdog
    and PhysioNet human EEG dataset replay support.
    """

    def __init__(
        self,
        board_mode: str = config.BOARD_MODE,
        serial_port: str = config.SERIAL_PORT,
    ):
        self.board_mode = board_mode.upper().strip()
        if self.board_mode not in {"SYNTHETIC", "CYTON", "DATASET_REPLAY"}:
            self.board_mode = "SYNTHETIC"

        self.serial_port = serial_port
        self.sampling_rate = config.SAMPLING_RATE
        self.num_channels = config.NUM_CHANNELS

        BoardShim.disable_board_logger()
        self.params = BrainFlowInputParams()
        self.board_id = BoardIds.SYNTHETIC_BOARD.value
        self.board: BoardShim | None = None
        self.eeg_channels: List[int] = []
        self.is_streaming = False

        # Continuous rolling raw EEG buffer (2 seconds = 500 samples)
        self.buffer_len = self.sampling_rate * 2
        self.raw_buffer = np.zeros((self.num_channels, self.buffer_len), dtype=np.float64)
        self.sample_counter = 0

        # Scenario & modulation state
        self.active_scenario = "AUTO"
        self._auto_cycle_modes = ["SEARCH", "GATHER", "RTL", "HOLD"]
        self._start_wall_time = time.time()
        self._rng = np.random.default_rng(42)
        self._current_gains = np.ones(self.num_channels, dtype=np.float64)
        self._current_stress = 0.28
        self.simulated_faults: Dict[str, str] = {}

        # Fault-Tolerant Watchdog State
        self._last_fresh_sample_ts: float = time.time()
        self._last_reconnect_attempt_ts: float = 0.0
        self.watchdog_state: str = "HEALTHY"  # HEALTHY | RECONNECTING | SAFE_HOLD
        self.watchdog_reconnects: int = 0
        self.watchdog_last_error: str | None = None

        # PhysioNet Human EEG Dataset Replay Bank
        self._replay_trials: np.ndarray | None = None
        self._replay_labels: List[str] = []
        self._replay_trial_idx: int = 0
        self._replay_cursor: int = 0
        self._replay_last_poll_ts: float = time.time()
        self._load_replay_dataset()

    def _load_replay_dataset(self, path: Path = config.REPLAY_DATASET_PATH) -> bool:
        """Load cached PhysioNet 8-channel 250 Hz human EEG trials if available."""
        if not path.exists():
            return False
        try:
            data = np.load(path, allow_pickle=False)
            self._replay_trials = data["trials_uv"].astype(np.float64)
            self._replay_labels = [str(x) for x in data["labels"].tolist()]
            logger.info(
                "Loaded %d PhysioNet human EEG replay trials from %s",
                len(self._replay_labels),
                path,
            )
            return True
        except Exception as exc:
            logger.warning("Could not load replay dataset %s: %s", path, exc)
            return False

    @property
    def board_label(self) -> str:
        if self.board_mode == "CYTON":
            return f"OPENBCI CYTON 8-CH ({self.serial_port})"
        if self.board_mode == "DATASET_REPLAY":
            return "PHYSIONET HUMAN EEG (REPLAY)"
        return "BRAINFLOW: SYNTHETIC_BOARD"

    def start(self) -> None:
        """Initialize acquisition session according to active board_mode."""
        if self.is_streaming:
            return

        self._start_wall_time = time.time()
        self._last_fresh_sample_ts = time.time()
        self._replay_last_poll_ts = time.time()

        if self.board_mode == "DATASET_REPLAY":
            if self._replay_trials is None:
                self._load_replay_dataset()
            if self._replay_trials is None:
                logger.warning("Replay trials missing; falling back to SYNTHETIC_BOARD.")
                self.board_mode = "SYNTHETIC"
            else:
                self.is_streaming = True
                self.watchdog_state = "HEALTHY"
                logger.info(
                    "Started DATASET_REPLAY stream (%d real human trials @ %d Hz)",
                    len(self._replay_labels),
                    self.sampling_rate,
                )
                return

        self.params = BrainFlowInputParams()
        if self.board_mode == "CYTON":
            self.board_id = BoardIds.CYTON_BOARD.value
            self.params.serial_port = self.serial_port
        else:
            self.board_mode = "SYNTHETIC"
            self.board_id = BoardIds.SYNTHETIC_BOARD.value

        all_eeg = BoardShim.get_eeg_channels(self.board_id)
        self.eeg_channels = list(all_eeg[: self.num_channels])
        native_sr = BoardShim.get_sampling_rate(self.board_id)
        self.sampling_rate = int(native_sr) if native_sr > 0 else config.SAMPLING_RATE

        self.board = BoardShim(self.board_id, self.params)
        self.board.prepare_session()
        self.board.start_stream(45000)
        self.is_streaming = True
        self.watchdog_state = "HEALTHY"

        logger.info(
            "BrainFlow stream started | mode=%s | board_id=%s | sr=%d Hz",
            self.board_mode,
            self.board_id,
            self.sampling_rate,
        )

    def stop(self) -> None:
        """Safely stop stream and release BrainFlow hardware session."""
        if self.board is not None:
            try:
                self.board.stop_stream()
            except Exception:
                pass
            try:
                self.board.release_session()
            except Exception:
                pass
        self.is_streaming = False
        self.board = None

    def switch_mode(self, new_mode: str) -> str:
        """Hot-swap between SYNTHETIC and DATASET_REPLAY during live presentations."""
        target = new_mode.upper().strip()
        if target not in {"SYNTHETIC", "DATASET_REPLAY"}:
            return self.board_mode
        if target == "DATASET_REPLAY" and self._replay_trials is None:
            if not self._load_replay_dataset():
                return self.board_mode
        if target == self.board_mode:
            return self.board_mode

        self.stop()
        self.board_mode = target
        self.start()
        return self.board_mode

    def set_scenario(self, scenario: str) -> None:
        valid = {"AUTO", "SEARCH", "GATHER", "RTL", "HOLD", "OVERLOAD", "RESTING"}
        upper = scenario.upper().strip()
        if upper in valid:
            self.active_scenario = upper
            # In DATASET_REPLAY, jump immediately to a matching real human trial
            if self.board_mode == "DATASET_REPLAY" and upper != "AUTO":
                target_lbl = "HOLD" if upper == "RESTING" else upper
                matching = [
                    i for i, lbl in enumerate(self._replay_labels) if lbl == target_lbl
                ]
                if matching:
                    self._replay_trial_idx = matching[0]
                    self._replay_cursor = 0

    def get_effective_intent(self) -> str:
        if self.board_mode == "DATASET_REPLAY" and self._replay_labels:
            if self.active_scenario == "AUTO":
                return self._replay_labels[self._replay_trial_idx % len(self._replay_labels)]
            return "HOLD" if self.active_scenario == "RESTING" else self.active_scenario
        if self.active_scenario != "AUTO":
            return self.active_scenario
        elapsed = time.time() - self._start_wall_time
        idx = int(elapsed // 12.0) % len(self._auto_cycle_modes)
        return self._auto_cycle_modes[idx]

    def _poll_dataset_replay_chunk(self) -> np.ndarray:
        """Stream real PhysioNet human EEG samples at wall-clock 250 Hz."""
        now = time.time()
        dt = min(0.25, max(0.01, now - self._replay_last_poll_ts))
        self._replay_last_poll_ts = now
        n_samples = max(4, int(round(dt * self.sampling_rate)))

        if self._replay_trials is None or len(self._replay_trials) == 0:
            return np.zeros((self.num_channels, n_samples), dtype=np.float64)

        total_trials, _, trial_len = self._replay_trials.shape
        out_cols: List[np.ndarray] = []
        remaining = n_samples

        while remaining > 0:
            idx = self._replay_trial_idx % total_trials
            avail = trial_len - self._replay_cursor
            take = min(remaining, avail)
            seg = self._replay_trials[
                idx, :, self._replay_cursor : self._replay_cursor + take
            ]
            out_cols.append(seg)
            self._replay_cursor += take
            remaining -= take

            if self._replay_cursor >= trial_len:
                self._replay_cursor = 0
                if self.active_scenario == "AUTO":
                    self._replay_trial_idx = (self._replay_trial_idx + 1) % total_trials
                else:
                    target_lbl = (
                        "HOLD"
                        if self.active_scenario == "RESTING"
                        else self.active_scenario
                    )
                    matching = [
                        i
                        for i, lbl in enumerate(self._replay_labels)
                        if lbl == target_lbl
                    ]
                    if matching:
                        cur_pos = (
                            matching.index(idx) if idx in matching else -1
                        )
                        self._replay_trial_idx = matching[(cur_pos + 1) % len(matching)]
                    else:
                        self._replay_trial_idx = (self._replay_trial_idx + 1) % total_trials

        chunk = np.concatenate(out_cols, axis=1)
        # Add realistic 50 Hz mains hum so DataFilter Notch 50Hz actively cleans replay stream too
        t = (
            np.arange(self.sample_counter, self.sample_counter + chunk.shape[1], dtype=np.float64)
            / float(self.sampling_rate)
        )
        self.sample_counter += chunk.shape[1]
        chunk = chunk + 5.0 * np.sin(2.0 * np.pi * config.NOTCH_FREQ_HZ * t)[None, :]
        return chunk

    def _modulate_synthetic_chunk(self, raw_chunk: np.ndarray) -> np.ndarray:
        n_samples = raw_chunk.shape[1]
        if n_samples == 0:
            return raw_chunk

        sample_indices = np.arange(
            self.sample_counter, self.sample_counter + n_samples, dtype=np.float64
        )
        t = sample_indices / float(self.sampling_rate)
        self.sample_counter += n_samples

        intent = self.get_effective_intent()
        target_gains = np.ones(self.num_channels, dtype=np.float64)
        target_stress = 0.26 + 0.06 * math.sin(time.time() * 0.35)

        if intent == "RESTING":
            target_gains[:] = 1.0
            target_stress = 0.20
        elif intent == "HOLD":
            target_gains[0:3] = [1.02, 0.98, 1.02]
            target_stress = 0.24
        elif intent == "SEARCH":
            target_gains[0:3] = [0.38, 0.92, 2.25]
            target_stress = 0.38 + 0.05 * math.sin(time.time() * 0.5)
        elif intent == "GATHER":
            target_gains[0:3] = [2.25, 0.92, 0.38]
            target_stress = 0.44 + 0.05 * math.cos(time.time() * 0.45)
        elif intent == "RTL":
            target_gains[0:3] = [0.48, 2.45, 0.48]
            target_stress = 0.50 + 0.04 * math.sin(time.time() * 0.6)
        elif intent == "OVERLOAD":
            target_gains[0:3] = [1.35, 1.40, 1.30]
            target_gains[3:8] = [2.95, 3.05, 2.85, 2.90, 2.55]
            target_stress = 0.92

        if intent != "OVERLOAD":
            frontal_scale = 0.72 + 1.15 * target_stress
            target_gains[3:8] = [
                frontal_scale,
                frontal_scale * 1.03,
                frontal_scale * 0.97,
                frontal_scale * 1.01,
                frontal_scale * 0.92,
            ]

        alpha = 0.28
        self._current_gains = (1.0 - alpha) * self._current_gains + alpha * target_gains
        self._current_stress = (1.0 - alpha) * self._current_stress + alpha * target_stress

        ch_scales = np.maximum(np.std(raw_chunk, axis=1, keepdims=True), 1.0)
        carrier = (raw_chunk / ch_scales) * 4.2
        modulated = np.zeros_like(raw_chunk, dtype=np.float64)

        phase_offsets = [0.0, 0.85, 1.70, 0.3, 1.1, 1.9, 2.5, 3.1]
        for ch in range(3):
            g = self._current_gains[ch]
            phi = phase_offsets[ch]
            mu_wave = 14.0 * g * np.sin(2.0 * np.pi * 10.5 * t + phi)
            beta_wave = 11.5 * g * np.sin(2.0 * np.pi * 20.5 * t + 1.3 * phi)
            high_beta = 5.5 * (g ** 1.15) * np.sin(2.0 * np.pi * 25.0 * t + 0.5 * phi)
            pink_noise = self._rng.normal(0.0, 2.4, size=n_samples)
            powerline_50hz = 6.5 * np.sin(2.0 * np.pi * config.NOTCH_FREQ_HZ * t)
            modulated[ch] = carrier[ch] + mu_wave + beta_wave + high_beta + pink_noise + powerline_50hz

        stress = self._current_stress
        for ch in range(3, self.num_channels):
            g = self._current_gains[ch]
            phi = phase_offsets[ch]
            theta_wave = (8.0 + 26.0 * stress) * np.sin(2.0 * np.pi * 6.0 * t + phi)
            stress_beta = 10.5 * g * np.sin(2.0 * np.pi * 23.5 * t + 0.9 * phi)
            low_beta = 7.5 * g * np.sin(2.0 * np.pi * 16.5 * t + 1.6 * phi)
            emg_std = 3.0 + (26.0 if (stress > 0.78 and ch in (3, 4)) else 0.0)
            noise = self._rng.normal(0.0, emg_std, size=n_samples)
            powerline_50hz = 6.5 * np.sin(2.0 * np.pi * config.NOTCH_FREQ_HZ * t)
            modulated[ch] = carrier[ch] + theta_wave + stress_beta + low_beta + noise + powerline_50hz

        return modulated

    def _attempt_watchdog_reconnect(self) -> None:
        """
        Fault-tolerant Watchdog: if OpenBCI Cyton wireless serial link drops out,
        safely tear down and attempt session recovery while preserving last safe state.
        """
        now = time.time()
        if (now - self._last_reconnect_attempt_ts) < config.WATCHDOG_RECONNECT_COOLDOWN_SEC:
            return

        self._last_reconnect_attempt_ts = now
        self.watchdog_state = "RECONNECTING"
        self.watchdog_reconnects += 1
        logger.warning(
            "BrainFlow Watchdog: stream stalled; attempting auto-reconnect #%d (%s)...",
            self.watchdog_reconnects,
            self.board_mode,
        )

        self.stop()
        try:
            self.start()
            self.watchdog_state = "HEALTHY"
            self.watchdog_last_error = None
            logger.info("BrainFlow Watchdog: stream recovered successfully.")
        except Exception as exc:
            self.watchdog_state = "SAFE_HOLD"
            self.watchdog_last_error = str(exc)
            logger.error("BrainFlow Watchdog reconnect failed (%s); holding safe state.", exc)

    def toggle_channel_fault(self, channel_name: str) -> str:
        if channel_name not in config.ELECTRODE_MAP:
            return "GOOD"
        cur = self.simulated_faults.get(channel_name)
        if cur is None:
            self.simulated_faults[channel_name] = "FAIR"
            return "FAIR"
        elif cur == "FAIR":
            self.simulated_faults[channel_name] = "NO_CONTACT"
            return "NO_CONTACT"
        else:
            self.simulated_faults.pop(channel_name, None)
            return "AUTO"

    def get_watchdog_telemetry(self) -> Dict[str, Any]:
        return {
            "state": self.watchdog_state,
            "reconnect_count": self.watchdog_reconnects,
            "safe_hold_active": self.watchdog_state != "HEALTHY",
            "last_error": self.watchdog_last_error,
        }

    def poll_latest_window(self) -> Tuple[np.ndarray, int]:
        """
        Pull newly arrived samples (from BrainFlow ring buffer or PhysioNet replay),
        enforce Watchdog health checks, and return (window_data [8, 250], new_samples).
        """
        now = time.time()

        if self.board_mode == "DATASET_REPLAY":
            eeg_chunk = self._poll_dataset_replay_chunk()
            n_new = eeg_chunk.shape[1]
            self._last_fresh_sample_ts = now
            self.watchdog_state = "HEALTHY"
            if n_new >= self.buffer_len:
                self.raw_buffer = eeg_chunk[:, -self.buffer_len :]
            else:
                self.raw_buffer = np.roll(self.raw_buffer, -n_new, axis=1)
                self.raw_buffer[:, -n_new:] = eeg_chunk
            return self.raw_buffer[:, -config.DSP_WINDOW_SAMPLES :].copy(), n_new

        if not self.is_streaming or self.board is None:
            self._attempt_watchdog_reconnect()
            return self.raw_buffer[:, -config.DSP_WINDOW_SAMPLES :].copy(), 0

        try:
            board_data = self.board.get_board_data()
            n_new = board_data.shape[1]
        except Exception as exc:
            self.watchdog_last_error = str(exc)
            self._attempt_watchdog_reconnect()
            return self.raw_buffer[:, -config.DSP_WINDOW_SAMPLES :].copy(), 0

        if n_new > 0:
            self._last_fresh_sample_ts = now
            self.watchdog_state = "HEALTHY"
            eeg_chunk = board_data[self.eeg_channels, :].astype(np.float64)
            if self.board_mode == "SYNTHETIC":
                eeg_chunk = self._modulate_synthetic_chunk(eeg_chunk)

            if n_new >= self.buffer_len:
                self.raw_buffer = eeg_chunk[:, -self.buffer_len :]
            else:
                self.raw_buffer = np.roll(self.raw_buffer, -n_new, axis=1)
                self.raw_buffer[:, -n_new:] = eeg_chunk
        elif (now - self._last_fresh_sample_ts) > config.WATCHDOG_STALE_TIMEOUT_SEC:
            self._attempt_watchdog_reconnect()

        window = self.raw_buffer[:, -config.DSP_WINDOW_SAMPLES :].copy()
        return window, n_new

    def evaluate_contact_quality(self, raw_window: np.ndarray) -> Dict[str, str]:
        statuses: Dict[str, str] = {}
        for idx, ch_name in enumerate(config.ELECTRODE_MAP):
            if ch_name in self.simulated_faults:
                statuses[ch_name] = self.simulated_faults[ch_name]
                continue
            if self.watchdog_state != "HEALTHY":
                statuses[ch_name] = "NO_CONTACT"
                continue

            sig = raw_window[idx]
            centered = sig - np.mean(sig)
            std_uv = float(np.std(centered))
            peak_uv = float(np.percentile(np.abs(centered), 98))

            if std_uv < config.CONTACT_MIN_STD_UV or peak_uv > config.CONTACT_FAIR_MAX_UV:
                statuses[ch_name] = "NO_CONTACT"
            elif peak_uv > config.CONTACT_GOOD_MAX_UV:
                statuses[ch_name] = "FAIR"
            else:
                statuses[ch_name] = "GOOD"
        return statuses
