"""
Real-Time Spiking Neural Network (SNN) Inference Engine (PyTorch + snnTorch)
Uses Leaky Integrate-and-Fire (snn.Leaky) neurons with surrogate gradients.
Automatically loads PhysioNet-trained weights (models/snn_weights.pth) when present.
"""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Any, Dict, List

import numpy as np
import snntorch as snn
from snntorch import surrogate
import torch
import torch.nn as nn

import config

logger = logging.getLogger("neuro_swarm.snn")


class NeuroSwarmSNN(nn.Module):
    """
    Two-stage Leaky Integrate-and-Fire (LIF) Spiking Neural Network with
    surrogate gradient support (fast_sigmoid) for BPTT training on real human EEG.
    """

    def __init__(self):
        super().__init__()
        self.in_features = config.NUM_CHANNELS * 2  # 8 Rate + 8 Delta/Theta-Beta = 16
        self.hidden1_size = config.SNN_HIDDEN_SIZE  # 32 LIF neurons
        self.hidden2_size = 16                      # 16 LIF neurons
        self.num_commands = len(config.SWARM_COMMANDS)  # 4 commands

        spike_grad = surrogate.fast_sigmoid(slope=25)

        self.fc1 = nn.Linear(self.in_features, self.hidden1_size, bias=True)
        self.lif1 = snn.Leaky(
            beta=config.SNN_LIF_BETA, threshold=1.0, spike_grad=spike_grad
        )

        self.fc2 = nn.Linear(self.hidden1_size, self.hidden2_size, bias=True)
        self.lif2 = snn.Leaky(beta=0.84, threshold=1.0, spike_grad=spike_grad)

        # Dual neuromorphic heads: Motor Command [4] + Cognitive Workload [1]
        self.fc_motor = nn.Linear(self.hidden2_size, self.num_commands, bias=True)
        self.lif_motor = snn.Leaky(beta=0.88, threshold=0.85, spike_grad=spike_grad)

        self.fc_cog = nn.Linear(self.hidden2_size, 1, bias=True)
        self.lif_cog = snn.Leaky(beta=0.88, threshold=0.75, spike_grad=spike_grad)

        self._init_neurophysiological_weights()

    def _init_neurophysiological_weights(self) -> None:
        """
        Configure structured prior synaptic weights mapping sensorimotor ERD/ERS
        topographies (C3, Cz, C4) and prefrontal Theta/Beta ensembles (Fp1..Pz).
        """
        torch.manual_seed(42)
        with torch.no_grad():
            nn.init.normal_(self.fc1.weight, mean=0.0, std=0.06)
            nn.init.constant_(self.fc1.bias, -0.05)

            # Subgroup A (0..5): Right-hand imagery -> SEARCH (C4 ERS high, C3 ERD low)
            for n in range(0, 6):
                self.fc1.weight[n, 2] = 0.85
                self.fc1.weight[n, 10] = 0.45
                self.fc1.weight[n, 0] = -0.75
                self.fc1.weight[n, 1] = -0.15
                self.fc1.bias[n] = 0.02

            # Subgroup B (6..11): Left-hand imagery -> GATHER (C3 ERS high, C4 ERD low)
            for n in range(6, 12):
                self.fc1.weight[n, 0] = 0.85
                self.fc1.weight[n, 8] = 0.45
                self.fc1.weight[n, 2] = -0.75
                self.fc1.weight[n, 1] = -0.15
                self.fc1.bias[n] = 0.02

            # Subgroup C (12..17): Midline foot imagery -> RTL (Cz ERS high, bilateral C3/C4 ERD)
            for n in range(12, 18):
                self.fc1.weight[n, 1] = 0.95
                self.fc1.weight[n, 9] = 0.50
                self.fc1.weight[n, 0] = -0.50
                self.fc1.weight[n, 2] = -0.50
                self.fc1.bias[n] = 0.02

            # Subgroup D (18..23): Balanced resting sensorimotor -> HOLD detector
            for n in range(18, 24):
                self.fc1.weight[n, 0] = 0.22
                self.fc1.weight[n, 1] = 0.22
                self.fc1.weight[n, 2] = 0.22
                self.fc1.weight[n, 8] = -0.35
                self.fc1.weight[n, 9] = -0.35
                self.fc1.weight[n, 10] = -0.35
                self.fc1.bias[n] = 0.16

            # Subgroup E (24..31): Prefrontal & Parietal Cognitive Workload ensemble
            for n in range(24, 32):
                for ch_r in (3, 4, 5, 6, 7):
                    self.fc1.weight[n, ch_r] = 0.24
                for ch_d in (11, 12, 13, 14, 15):
                    self.fc1.weight[n, ch_d] = 0.28
                self.fc1.bias[n] = -0.12 - 0.03 * (n - 24)

            nn.init.normal_(self.fc2.weight, mean=0.0, std=0.04)
            nn.init.constant_(self.fc2.bias, -0.04)

            self.fc2.weight[0:3, 0:6] = 0.36
            self.fc2.weight[0:3, 6:18] = -0.14

            self.fc2.weight[3:6, 6:12] = 0.36
            self.fc2.weight[3:6, 0:6] = -0.14
            self.fc2.weight[3:6, 12:18] = -0.14

            self.fc2.weight[6:9, 12:18] = 0.38
            self.fc2.weight[6:9, 0:12] = -0.14

            self.fc2.weight[9:12, 18:24] = 0.42
            self.fc2.weight[9:12, 0:18] = -0.32
            self.fc2.bias[9:12] = 0.10

            self.fc2.weight[12:16, 24:32] = 0.30
            self.fc2.bias[12:16] = -0.05

            nn.init.zeros_(self.fc_motor.weight)
            nn.init.constant_(self.fc_motor.bias, -0.02)
            self.fc_motor.weight[0, 0:3] = 0.58   # SEARCH
            self.fc_motor.weight[1, 3:6] = 0.58   # GATHER
            self.fc_motor.weight[2, 6:9] = 0.58   # RTL
            self.fc_motor.weight[3, 9:12] = 0.52  # HOLD
            self.fc_motor.weight[0, 3:12] = -0.16
            self.fc_motor.weight[1, 0:3] = -0.16
            self.fc_motor.weight[1, 6:12] = -0.16
            self.fc_motor.weight[2, 0:6] = -0.16
            self.fc_motor.weight[2, 9:12] = -0.16
            self.fc_motor.weight[3, 0:9] = -0.26

            nn.init.zeros_(self.fc_cog.weight)
            self.fc_cog.weight[0, 12:16] = 0.48
            self.fc_cog.bias[0] = -0.02

    def forward(self, spike_seq: torch.Tensor) -> Dict[str, torch.Tensor]:
        """
        Unroll LIF dynamics across T timesteps.
        Args:
            spike_seq: [T, B, 16] binary spike input tensor
        """
        timesteps = spike_seq.shape[0]
        mem1 = self.lif1.init_leaky()
        mem2 = self.lif2.init_leaky()
        mem_motor = self.lif_motor.init_leaky()
        mem_cog = self.lif_cog.init_leaky()

        spk1_rec = []
        spk2_rec = []
        spk_motor_rec = []
        mem_motor_rec = []
        spk_cog_rec = []
        mem_cog_rec = []

        for t in range(timesteps):
            x_t = spike_seq[t]
            cur1 = self.fc1(x_t)
            spk1, mem1 = self.lif1(cur1, mem1)

            cur2 = self.fc2(spk1)
            spk2, mem2 = self.lif2(cur2, mem2)

            cur_m = self.fc_motor(spk2)
            spk_m, mem_m = self.lif_motor(cur_m, mem_motor)
            mem_motor = mem_m

            cur_c = self.fc_cog(spk2)
            spk_c, mem_c = self.lif_cog(cur_c, mem_cog)
            mem_cog = mem_c

            spk1_rec.append(spk1)
            spk2_rec.append(spk2)
            spk_motor_rec.append(spk_m)
            mem_motor_rec.append(mem_m)
            spk_cog_rec.append(spk_c)
            mem_cog_rec.append(mem_c)

        return {
            "spk1": torch.stack(spk1_rec, dim=0),            # [T, B, 32]
            "spk2": torch.stack(spk2_rec, dim=0),            # [T, B, 16]
            "spk_motor": torch.stack(spk_motor_rec, dim=0),  # [T, B, 4]
            "mem_motor": torch.stack(mem_motor_rec, dim=0),  # [T, B, 4]
            "spk_cog": torch.stack(spk_cog_rec, dim=0),      # [T, B, 1]
            "mem_cog": torch.stack(mem_cog_rec, dim=0),      # [T, B, 1]
        }


class SNNInferenceEngine:
    """
    Real-time SNN wrapper handling PhysioNet weight loading, temporal smoothing,
    command decoding, cognitive overload detection, and SOPs vs. MACs benchmarking.
    """

    def __init__(self, weights_path: Path = config.SNN_WEIGHTS_PATH):
        self.device = torch.device("cpu")
        self.model = NeuroSwarmSNN().to(self.device)
        self.weights_path = Path(weights_path)
        self.weights_source = "ANALYTICAL_PRIOR"
        self.training_meta: Dict[str, Any] = {}

        self.reload_weights_if_available()
        self.model.eval()

        self._smoothed_motor_logits = np.array([0.1, 0.1, 0.1, 0.7], dtype=np.float64)
        self._smoothed_cog_load = 26.0
        self._cumulative_sops = 0
        self._cumulative_macs = 0

    def reload_weights_if_available(self) -> bool:
        """Load trained PhysioNet snn_weights.pth checkpoint if present on disk."""
        if not self.weights_path.exists():
            return False
        try:
            ckpt = torch.load(self.weights_path, map_location=self.device, weights_only=False)
            state_dict = ckpt.get("model_state_dict", ckpt)
            self.model.load_state_dict(state_dict, strict=True)
            self.model.eval()
            self.weights_source = str(ckpt.get("source", "PHYSIONET_EEGBCI"))
            self.training_meta = dict(ckpt.get("metadata", {}))
            logger.info(
                "Loaded trained SNN weights from %s (source=%s, val_acc=%s)",
                self.weights_path,
                self.weights_source,
                self.training_meta.get("val_accuracy_pct", "N/A"),
            )
            return True
        except Exception as exc:
            logger.warning("Failed to load %s (%s); keeping prior weights.", self.weights_path, exc)
            return False

    def infer(
        self, spike_features: np.ndarray, channel_norm_ratios: np.ndarray
    ) -> Dict[str, Any]:
        """
        Execute single-window SNN inference.
        """
        timesteps = spike_features.shape[0]
        x = torch.from_numpy(spike_features).unsqueeze(1).to(self.device)  # [T, 1, 16]

        with torch.no_grad():
            out = self.model(x)

        spk1 = out["spk1"][:, 0, :].cpu().numpy()            # [T, 32]
        spk2 = out["spk2"][:, 0, :].cpu().numpy()            # [T, 16]
        spk_motor = out["spk_motor"][:, 0, :].cpu().numpy()  # [T, 4]
        mem_motor = out["mem_motor"][:, 0, :].cpu().numpy()  # [T, 4]
        spk_cog = out["spk_cog"][:, 0, 0].cpu().numpy()      # [T]

        # 1) Decode Motor Swarm Command from LIF output spike rate + membrane potential
        motor_spike_rate = np.mean(spk_motor, axis=0)
        motor_mem_mean = np.mean(mem_motor, axis=0)
        raw_scores = 2.6 * motor_spike_rate + 1.15 * motor_mem_mean

        # Reinforce HOLD when C3, Cz, C4 normalized ratios are balanced near baseline
        motor_ratios = channel_norm_ratios[0:3]
        asymmetry = float(np.max(motor_ratios) - np.min(motor_ratios))
        if asymmetry < 0.42 and float(np.max(motor_ratios)) < 1.38:
            raw_scores[3] += 1.25

        self._smoothed_motor_logits = (
            0.60 * self._smoothed_motor_logits + 0.40 * raw_scores
        )

        scaled = (self._smoothed_motor_logits - np.max(self._smoothed_motor_logits)) * 3.2
        exp_scores = np.exp(scaled)
        probs = exp_scores / (np.sum(exp_scores) + 1e-9)

        best_idx = int(np.argmax(probs))
        decoded_command = config.SWARM_COMMANDS[best_idx]
        confidence = float(np.clip(probs[best_idx], 0.0, 0.98))

        # 2) Decode Operator Cognitive Workload (0 - 100%)
        cog_spike_rate = float(0.35 * np.mean(spk_cog[:12]) + 0.65 * np.mean(spk_cog[12:]))
        cog_h2_rate = float(0.35 * np.mean(spk2[:12, 12:16]) + 0.65 * np.mean(spk2[12:, 12:16]))
        frontal_ratio = float(np.mean(channel_norm_ratios[3:8]))

        snn_cog_raw = (
            16.0
            + 41.0 * cog_spike_rate
            + 20.0 * cog_h2_rate
            + 28.0 * float(np.clip((frontal_ratio - 0.85) / 1.75, 0.0, 1.25))
        )
        raw_cog_pct = float(np.clip(snn_cog_raw, 12.0, 97.5))
        self._smoothed_cog_load = 0.58 * self._smoothed_cog_load + 0.42 * raw_cog_pct
        cognitive_load_pct = round(float(np.clip(self._smoothed_cog_load, 0.0, 100.0)), 1)

        # 3) Neuromorphic Energy Benchmark: SOPs vs. Equivalent ANN MACs
        macs_per_step = (16 * 32) + (32 * 16) + (16 * 5)
        window_macs = int(timesteps * macs_per_step)  # 26,496 MACs

        in_spikes_count = float(np.sum(spike_features))
        h1_spikes_count = float(np.sum(spk1))
        h2_spikes_count = float(np.sum(spk2))
        out_spikes_count = float(np.sum(spk_motor) + np.sum(spk_cog))

        sops_fc1 = int(in_spikes_count * 32)
        sops_fc2 = int(h1_spikes_count * 16)
        sops_out = int(h2_spikes_count * 5)
        window_sops = sops_fc1 + sops_fc2 + sops_out

        total_possible_spikes = float(timesteps * (16 + 32 + 16 + 5))
        total_actual_spikes = (
            in_spikes_count + h1_spikes_count + h2_spikes_count + out_spikes_count
        )
        mean_firing_rate_hz = round(
            float((total_actual_spikes / max(total_possible_spikes, 1.0)) * config.SNN_TIMESTEPS),
            2,
        )
        sparsity_pct = round(
            float(np.clip((1.0 - total_actual_spikes / total_possible_spikes) * 100.0, 0.0, 99.9)),
            1,
        )

        ann_energy_nj = (window_macs * config.ENERGY_PER_MAC_PJ) / 1000.0
        snn_energy_nj = (window_sops * config.ENERGY_PER_SOP_PJ) / 1000.0
        energy_saving_pct = round(
            float(np.clip((1.0 - (snn_energy_nj / max(ann_energy_nj, 1e-6))) * 100.0, 0.0, 99.9)),
            1,
        )

        self._cumulative_macs += window_macs
        self._cumulative_sops += window_sops

        cortical_raster = np.clip(
            spike_features[:, 0:8] + spike_features[:, 8:16], 0.0, 1.0
        ).T.astype(int)
        lif_neuron_indices = [0, 6, 12, 18, 24, 26, 28, 30]
        lif_raster = spk1[:, lif_neuron_indices].T.astype(int)
        raster_16x24: List[List[int]] = np.vstack([cortical_raster, lif_raster]).tolist()

        return {
            "bci_command": decoded_command,
            "confidence": round(confidence, 3),
            "command_probs": {
                cmd: round(float(probs[i]), 3) for i, cmd in enumerate(config.SWARM_COMMANDS)
            },
            "cognitive_load": cognitive_load_pct,
            "spike_raster": raster_16x24,
            "model_info": {
                "weights_source": self.weights_source,
                "weights_loaded": self.weights_path.exists(),
                "val_accuracy_pct": self.training_meta.get("val_accuracy_pct"),
                "dataset": self.training_meta.get("dataset", "PhysioNet EEGBCI"),
                "firing_rate_hz": mean_firing_rate_hz,
            },
            "energy_metrics": {
                "sops": window_sops,
                "macs": window_macs,
                "snn_energy_nj": round(snn_energy_nj, 2),
                "ann_energy_nj": round(ann_energy_nj, 2),
                "sparsity_pct": sparsity_pct,
                "energy_saving_pct": energy_saving_pct,
                "active_spikes": int(total_actual_spikes),
                "total_neuron_steps": int(total_possible_spikes),
                "firing_rate_hz": mean_firing_rate_hz,
            },
        }
