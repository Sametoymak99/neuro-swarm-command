"""
BrainFlow DSP Filtering, 30-Second Personalized Baseline Calibration,
and Hybrid Rate / Delta-Modulation Spike Train Encoder.
"""

from __future__ import annotations

import time
from typing import Any, Dict, List, Tuple

import numpy as np
from brainflow.data_filter import DataFilter, DetrendOperations, FilterTypes, NoiseTypes

import config


class DSPCalibrationPipeline:
    """
    Applies official BrainFlow 50 Hz Notch + 8-30 Hz Bandpass filters, manages
    30-second resting-state operator calibration, and encodes normalized EEG
    into spike trains for snnTorch inference.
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
        self.calibration_duration: float = config.CALIBRATION_DURATION_SEC
        self._calib_start_time: float = 0.0
        self._calib_rms_samples: List[np.ndarray] = []
        self._calib_theta_samples: List[np.ndarray] = []
        self._calib_delta_samples: List[np.ndarray] = []

        self._rng = np.random.default_rng(101)

    def start_calibration(self) -> None:
        """Begin a 30-second resting-state baseline calibration session."""
        self.is_calibrating = True
        self._calib_start_time = time.time()
        self._calib_rms_samples.clear()
        self._calib_theta_samples.clear()
        self._calib_delta_samples.clear()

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
            "elapsed_sec": round(elapsed, 1),
            "total_sec": self.calibration_duration,
            "progress_pct": progress_pct,
            "baseline_rms_uv": [round(float(v), 2) for v in self.baseline_rms],
        }

    def filter_window(self, raw_window: np.ndarray) -> Tuple[np.ndarray, np.ndarray]:
        """
        Apply BrainFlow DataFilter 50 Hz Notch and 8-30 Hz Bandpass filters
        channel-by-channel, plus 4-8 Hz Theta Bandpass for cognitive workload analysis.

        Returns:
            filtered_8_30: shape [8, N] (Mu + Beta sensorimotor & frontal beta)
            filtered_theta: shape [8, N] (4-8 Hz frontal/parietal theta)
        """
        filtered_8_30 = np.zeros_like(raw_window, dtype=np.float64)
        filtered_theta = np.zeros_like(raw_window, dtype=np.float64)

        for ch in range(self.num_channels):
            # Contiguous float64 copy required by BrainFlow C++ in-place DataFilter
            sig_notched = np.ascontiguousarray(raw_window[ch].copy(), dtype=np.float64)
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
          1. Notch 50 Hz + Bandpass 8-30 Hz & 4-8 Hz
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
