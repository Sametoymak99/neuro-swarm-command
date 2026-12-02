"""
BrainFlow DSP Filtering, 30-Second Personalized Baseline Calibration,
and Hybrid Rate / Delta-Modulation Spike Train Encoder.
"""

from __future__ import annotations

import json
import pathlib
import time
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
from brainflow.data_filter import DataFilter, DetrendOperations, FilterTypes, NoiseTypes

import config

DEFAULT_PROFILES_DIR = pathlib.Path(__file__).resolve().parent / "profiles"


class DSPCalibrationPipeline:
    """
    Applies official BrainFlow 50 Hz Notch + 8-30 Hz Bandpass filters,
    EOG eye-blink artifact suppression, EMG jaw-clench & SSVEP hybrid BCI decoding,
    30-second resting-state operator calibration with JSON profile persistence,
    and encodes normalized EEG into spike trains for snnTorch inference.
    """

    def __init__(self, sampling_rate: int = config.SAMPLING_RATE):
        self.sampling_rate = sampling_rate
        self.num_channels = config.NUM_CHANNELS
        self.timesteps = config.SNN_TIMESTEPS

        # Personalized resting-state baseline parameters (matched to resting physiological uV)
        # Motor resting RMS ~13.6 uV (8-30 Hz); Frontal resting RMS ~10.8 uV (8-30 Hz)
        self.baseline_rms = np.array(
            [13.6, 13.6, 13.6, 10.8, 10.8, 10.8, 10.8, 10.2], dtype=np.float64
        )
        self.baseline_theta_rms = np.array(
            [4.5, 4.5, 4.5, 9.8, 9.8, 9.8, 9.8, 9.4], dtype=np.float64
        )
        self.delta_thresholds = np.array(
            [8.5, 8.5, 8.5, 7.2, 7.2, 7.2, 7.2, 6.8], dtype=np.float64
        )

        # 30-Second Calibration State
        self.is_calibrating: bool = False
        self.is_calibrated: bool = False
        self.active_profile_name: Optional[str] = None
        self.calibration_duration: float = config.CALIBRATION_DURATION_SEC
        self._calib_start_time: float = 0.0
        self._calib_rms_samples: List[np.ndarray] = []
        self._calib_theta_samples: List[np.ndarray] = []
        self._calib_delta_samples: List[np.ndarray] = []

        # Last Hybrid BCI & Artifact Diagnostics
        self.last_hybrid_metrics: Dict[str, Any] = {
            "eog_blink_suppressed": False,
            "emg_rms_uv": 0.0,
            "emg_brake_triggered": False,
            "ssvep_target": "NONE",
            "ssvep_snr_db": 0.0,
        }

        self._rng = np.random.default_rng(101)

    def start_calibration(self) -> None:
        """Begin a 30-second resting-state baseline calibration session."""
        self.is_calibrating = True
        self._calib_start_time = time.time()
        self._calib_rms_samples.clear()
        self._calib_theta_samples.clear()
        self._calib_delta_samples.clear()

    def save_profile(
        self, name: str, profiles_dir: pathlib.Path = DEFAULT_PROFILES_DIR
    ) -> Dict[str, Any]:
        """Persist current operator baseline thresholds to a JSON profile."""
        safe_name = "".join(c for c in name.strip() if c.isalnum() or c in ("-", "_"))
        if not safe_name:
            safe_name = "operator_default"
        profiles_dir.mkdir(parents=True, exist_ok=True)
        payload = {
            "profile_name": safe_name,
            "saved_at": datetime.now().isoformat(),
            "sampling_rate": self.sampling_rate,
            "channels": list(config.ELECTRODE_MAP),
            "baseline_rms": [round(float(v), 4) for v in self.baseline_rms],
            "baseline_theta_rms": [round(float(v), 4) for v in self.baseline_theta_rms],
            "delta_thresholds": [round(float(v), 4) for v in self.delta_thresholds],
        }
        out_path = profiles_dir / f"{safe_name}.json"
        out_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
        self.active_profile_name = safe_name
        return payload

    def load_profile(
        self, name: str, profiles_dir: pathlib.Path = DEFAULT_PROFILES_DIR
    ) -> Dict[str, Any]:
        """Load a previously saved operator calibration profile."""
        safe_name = "".join(c for c in name.strip() if c.isalnum() or c in ("-", "_"))
        in_path = profiles_dir / f"{safe_name}.json"
        if not in_path.exists():
            raise FileNotFoundError(f"Calibration profile not found: {safe_name}")
        data = json.loads(in_path.read_text(encoding="utf-8"))
        self.baseline_rms = np.array(data["baseline_rms"], dtype=np.float64)
        self.baseline_theta_rms = np.array(data["baseline_theta_rms"], dtype=np.float64)
        self.delta_thresholds = np.array(data["delta_thresholds"], dtype=np.float64)
        self.is_calibrating = False
        self.is_calibrated = True
        self.active_profile_name = safe_name
        return data

    @staticmethod
    def list_profiles(profiles_dir: pathlib.Path = DEFAULT_PROFILES_DIR) -> List[Dict[str, Any]]:
        """List all saved operator calibration profiles."""
        if not profiles_dir.exists():
            return []
        items: List[Dict[str, Any]] = []
        for fp in sorted(profiles_dir.glob("*.json")):
            try:
                data = json.loads(fp.read_text(encoding="utf-8"))
                items.append(
                    {
                        "profile_name": data.get("profile_name", fp.stem),
                        "saved_at": data.get("saved_at", ""),
                        "sampling_rate": data.get("sampling_rate", config.SAMPLING_RATE),
                    }
                )
            except Exception:
                continue
        return items

    def get_calibration_status(self) -> Dict[str, Any]:
        """Return live calibration progress for frontend HUD."""
        if not self.is_calibrating:
            elapsed = self.calibration_duration if self.is_calibrated else 0.0
            progress_pct = 100.0 if self.is_calibrated else 0.0
        else:
            elapsed = min(time.time() - self._calib_start_time, self.calibration_duration)
            progress_pct = round((elapsed / self.calibration_duration) * 100.0, 1)

        return {
            "is_calibrating": self.is_calibrating,
            "is_calibrated": self.is_calibrated,
            "active_profile": self.active_profile_name,
            "elapsed_sec": round(elapsed, 1),
            "total_sec": self.calibration_duration,
            "progress_pct": progress_pct,
            "baseline_rms_uv": [round(float(v), 2) for v in self.baseline_rms],
        }

    def suppress_eog_blinks(
        self, raw_window: np.ndarray, blink_threshold_uv: float = 95.0
    ) -> Tuple[np.ndarray, bool]:
        """
        Lightweight real-time EOG (eye-blink) artifact suppressor on Fp1 (ch 3) & Fp2 (ch 4).
        Prevents involuntary blinks from falsely inflating frontal cognitive workload >80%.
        """
        cleaned = raw_window.astype(np.float64, copy=True)
        blink_detected = False

        for ch in (3, 4):  # Fp1, Fp2
            sig = cleaned[ch]
            centered = sig - np.median(sig)
            peak_mask = np.abs(centered) > blink_threshold_uv
            if np.any(peak_mask):
                blink_detected = True
                # Soft-clip EOG excursion using tanh saturation to preserve underlying EEG rhythm
                cleaned[ch] = np.median(sig) + blink_threshold_uv * np.tanh(
                    centered / blink_threshold_uv
                )

        return cleaned, blink_detected

    def analyze_hybrid_bci(
        self,
        raw_window: np.ndarray,
        emg_threshold_uv: float = 48.0,
        ssvep_snr_threshold_db: float = 7.5,
    ) -> Dict[str, Any]:
        """
        Extract real-time Hybrid BCI features from the raw 250 Hz window:
          1. EMG Jaw-Clench Emergency Brake (55-100 Hz high-frequency burst RMS on frontal channels)
          2. SSVEP Gaze Target Estimator (10 Hz / 12 Hz / 15 Hz narrowband SNR on Pz channel)
        """
        n_samples = raw_window.shape[1]
        freqs = np.fft.rfftfreq(n_samples, d=1.0 / self.sampling_rate)
        hann = np.hanning(n_samples)

        # 1) EMG Jaw-Clench Detection (55-100 Hz on Fp1, Fp2, F3, F4)
        emg_mask = (freqs >= 55.0) & (freqs <= 100.0)
        emg_rms_vals: List[float] = []
        for ch in (3, 4, 5, 6):
            sig = raw_window[ch] - np.mean(raw_window[ch])
            spec = np.fft.rfft(sig * hann)
            band_power = np.sum(np.abs(spec[emg_mask]) ** 2) * (2.0 / (np.sum(hann ** 2) * n_samples))
            emg_rms_vals.append(float(np.sqrt(max(band_power, 0.0))))
        emg_rms_uv = float(np.mean(emg_rms_vals))
        emg_brake_triggered = bool(emg_rms_uv > emg_threshold_uv)

        # 2) SSVEP Frequency Estimation on Pz (ch 7) for 10 Hz / 12 Hz / 15 Hz beacons
        pz_sig = raw_window[7] - np.mean(raw_window[7])
        pz_psd = (np.abs(np.fft.rfft(pz_sig * hann)) ** 2) + 1e-12
        ssvep_targets = {
            "ALPHA_10HZ": 10.0,
            "BETA_12HZ": 12.0,
            "GAMMA_15HZ": 15.0,
        }
        best_target = "NONE"
        best_snr_db = 0.0

        for label, target_hz in ssvep_targets.items():
            idx = int(np.argmin(np.abs(freqs - target_hz)))
            sig_pow = float(pz_psd[idx])
            neighbor_mask = (np.abs(freqs - target_hz) >= 1.5) & (np.abs(freqs - target_hz) <= 3.5)
            noise_pow = float(np.mean(pz_psd[neighbor_mask])) if np.any(neighbor_mask) else 1e-12
            snr_db = float(10.0 * np.log10(sig_pow / max(noise_pow, 1e-12)))
            if snr_db > best_snr_db:
                best_snr_db = snr_db
                if snr_db >= ssvep_snr_threshold_db:
                    best_target = label

        return {
            "emg_rms_uv": round(emg_rms_uv, 2),
            "emg_brake_triggered": emg_brake_triggered,
            "ssvep_target": best_target,
            "ssvep_snr_db": round(best_snr_db, 2),
        }

    def filter_window(self, raw_window: np.ndarray) -> Tuple[np.ndarray, np.ndarray]:
        """
        Apply EOG blink suppression + official BrainFlow DataFilter 50 Hz Notch
        and 8-30 Hz Bandpass filters channel-by-channel, plus 4-8 Hz Theta Bandpass
        for cognitive workload analysis.

        Returns:
            filtered_8_30: shape [8, N] (Mu + Beta sensorimotor & frontal beta)
            filtered_theta: shape [8, N] (4-8 Hz frontal/parietal theta)
        """
        cleaned_window, eog_blink = self.suppress_eog_blinks(raw_window)
        hybrid = self.analyze_hybrid_bci(raw_window)
        self.last_hybrid_metrics = {
            "eog_blink_suppressed": eog_blink,
            **hybrid,
        }

        filtered_8_30 = np.zeros_like(cleaned_window, dtype=np.float64)
        filtered_theta = np.zeros_like(cleaned_window, dtype=np.float64)

        for ch in range(self.num_channels):
            # Contiguous float64 copy required by BrainFlow C++ in-place DataFilter
            sig_notched = np.ascontiguousarray(cleaned_window[ch].copy(), dtype=np.float64)
            DataFilter.detrend(sig_notched, DetrendOperations.CONSTANT.value)
            DataFilter.remove_environmental_noise(
                sig_notched, self.sampling_rate, NoiseTypes.FIFTY.value
            )
            DataFilter.perform_bandstop(
                sig_notched,
                self.sampling_rate,
                config.NOTCH_FREQ_HZ - 1.5,
                config.NOTCH_FREQ_HZ + 1.5,
                4,
                FilterTypes.BUTTERWORTH_ZERO_PHASE.value,
                0.0,
            )

            # 8-30 Hz Mu/Beta Bandpass
            sig_band = np.ascontiguousarray(sig_notched.copy(), dtype=np.float64)
            DataFilter.perform_bandpass(
                sig_band,
                self.sampling_rate,
                config.BANDPASS_LOW_HZ,
                config.BANDPASS_HIGH_HZ,
                4,
                FilterTypes.BUTTERWORTH_ZERO_PHASE.value,
                0.0,
            )
            filtered_8_30[ch] = sig_band

            # 4-8 Hz Theta Bandpass
            sig_theta = np.ascontiguousarray(sig_notched.copy(), dtype=np.float64)
            DataFilter.perform_bandpass(
                sig_theta,
                self.sampling_rate,
                config.THETA_LOW_HZ,
                config.THETA_HIGH_HZ,
                3,
                FilterTypes.BUTTERWORTH_ZERO_PHASE.value,
                0.0,
            )
            filtered_theta[ch] = sig_theta

        return filtered_8_30, filtered_theta

    def _update_calibration_if_active(
        self, core_8_30: np.ndarray, core_theta: np.ndarray
    ) -> bool:
        """
        Accumulate resting-state statistics and finalize calibration once 30s elapses.
        Returns True on the exact tick calibration finishes.
        """
        if not self.is_calibrating:
            return False

        ch_rms = np.sqrt(np.mean(core_8_30 ** 2, axis=1) + 1e-6)
        ch_theta_rms = np.sqrt(np.mean(core_theta ** 2, axis=1) + 1e-6)
        ch_delta = np.std(np.diff(core_8_30, axis=1), axis=1) * 1.15

        self._calib_rms_samples.append(ch_rms)
        self._calib_theta_samples.append(ch_theta_rms)
        self._calib_delta_samples.append(ch_delta)

        elapsed = time.time() - self._calib_start_time
        if elapsed >= self.calibration_duration and len(self._calib_rms_samples) >= 5:
            self.baseline_rms = np.clip(
                np.median(np.stack(self._calib_rms_samples, axis=0), axis=0), 2.0, 120.0
            )
            self.baseline_theta_rms = np.clip(
                np.median(np.stack(self._calib_theta_samples, axis=0), axis=0), 1.5, 100.0
            )
            self.delta_thresholds = np.clip(
                np.median(np.stack(self._calib_delta_samples, axis=0), axis=0), 1.0, 60.0
            )
            self.is_calibrating = False
            self.is_calibrated = True
            return True

        return False

    def process_and_encode(
        self, raw_window: np.ndarray
    ) -> Tuple[np.ndarray, np.ndarray, np.ndarray, bool]:
        """
        Full DSP + Spike Encoding step:
          1. EOG Blink Suppression + Hybrid BCI (EMG/SSVEP) + Notch 50 Hz + Bandpass 8-30 Hz & 4-8 Hz
          2. Trim filter edge transients (central 192 samples out of 250)
          3. Update 30s resting baseline calibration if active
          4. Encode personalized Rate + Delta-Modulation spike trains [T=24, F=16]

        Returns:
            filtered_8_30: [8, N] filtered EEG in uV
            spike_features: [T, 16] binary float32 spike tensor input for snnTorch
                - features [0..7]:  8-30 Hz normalized Rate Coding spikes (8 channels)
                - features [8..15]: Delta Modulation + Theta-Beta burst spikes (8 channels)
            channel_norm_ratios: [8] normalized band envelope relative to operator baseline
            just_finished_calibration: bool
        """
        filtered_8_30, filtered_theta = self.filter_window(raw_window)

        # Trim 29 samples on each boundary to avoid zero-phase filter edge artifacts (250 -> 192 = 24 * 8)
        trim = 29
        core_8_30 = filtered_8_30[:, trim:-trim]  # shape [8, 192]
        core_theta = filtered_theta[:, trim:-trim]

        just_calibrated = self._update_calibration_if_active(core_8_30, core_theta)

        # Split 192 samples into T=24 temporal bins of 8 samples each
        bins_8_30 = core_8_30.reshape(self.num_channels, self.timesteps, -1)
        bins_theta = core_theta.reshape(self.num_channels, self.timesteps, -1)

        bin_rms = np.sqrt(np.mean(bins_8_30 ** 2, axis=2) + 1e-6)  # [8, T]
        norm_env = bin_rms / (self.baseline_rms[:, None] + 1e-6)  # ~1.0 at resting state
        channel_norm_ratios = np.mean(norm_env, axis=1)  # [8]

        # 1) Rate Coding spikes [8, T]: maps normalized power ratio [0.45 .. 2.6] -> firing prob [0.03 .. 0.90]
        rate_probs = np.clip((norm_env - 0.55) / 2.15, 0.02, 0.92)
        rate_spikes = (self._rng.random(rate_probs.shape) < rate_probs).astype(np.float32)

        # 2) Delta Modulation + Frontal Theta-Beta spikes [8, T]:
        diffs = np.max(np.abs(np.diff(bins_8_30, axis=2)), axis=2)  # [8, T]
        delta_spikes = np.zeros((self.num_channels, self.timesteps), dtype=np.float32)

        # Motor delta modulation (fires on high-amplitude Beta ERS bursts)
        for ch in config.MOTOR_CHANNEL_INDICES:
            thresh = self.delta_thresholds[ch] * 1.45
            delta_spikes[ch] = (diffs[ch] > thresh).astype(np.float32)

        # Prefrontal/parietal theta + high-beta delta modulation
        bin_theta_rms = np.sqrt(np.mean(bins_theta ** 2, axis=2) + 1e-6)
        norm_theta = bin_theta_rms / (self.baseline_theta_rms[:, None] + 1e-6)
        for ch in config.COGNITIVE_CHANNEL_INDICES:
            # At calm baseline norm_env ~ 1.0, norm_theta ~ 1.0 -> stress_drive ~ 1.0
            # Under OVERLOAD norm_env ~ 2.9, norm_theta ~ 2.6 -> stress_drive ~ 2.76
            stress_drive = 0.58 * norm_env[ch] + 0.42 * norm_theta[ch]
            prob = np.clip((stress_drive - 0.95) / 1.95, 0.02, 0.94)
            delta_cross = diffs[ch] > (self.delta_thresholds[ch] * 1.85)
            stochastic = self._rng.random(self.timesteps) < prob
            delta_spikes[ch] = np.logical_or(delta_cross & (stress_drive > 1.45), stochastic).astype(
                np.float32
            )

        # Concatenate into [T, 16] spike train input for SNN
        spike_features = np.concatenate([rate_spikes, delta_spikes], axis=0).T.astype(np.float32)
        return filtered_8_30, spike_features, channel_norm_ratios, just_calibrated
