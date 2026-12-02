"""
Central Hardware, Signal Processing, SNN, and MAVLink/ESP-NOW Configuration
Neuro-Swarm Command — Phase 2 Field-Ready SNN-BCI Platform
"""

from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent

# ============================================================================
# 1. HARDWARE & ACQUISITION CONFIGURATION (SINGLE-LINE SWITCH)
# ============================================================================
# Options:
#   "SYNTHETIC"      -> Hardware-free BrainFlow virtual board + live rhythm modulation
#   "DATASET_REPLAY" -> Streams real PhysioNet human motor-imagery EEG trials @ 250 Hz
#   "CYTON"          -> Real 8-channel OpenBCI Cyton board over USB serial dongle
BOARD_MODE = "SYNTHETIC"

# Windows Serial Port for OpenBCI USB Dongle (e.g., "COM3", "COM4")
SERIAL_PORT = "COM3"

# Native sampling rate for OpenBCI Cyton & BrainFlow pipeline (Hz)
SAMPLING_RATE = 250

# Fault-Tolerant BrainFlow Watchdog (Auto-Reconnect on Wireless/USB Dropouts)
WATCHDOG_STALE_TIMEOUT_SEC = 1.25
WATCHDOG_RECONNECT_COOLDOWN_SEC = 2.5

# ============================================================================
# 2. 8-CHANNEL INTERNATIONAL 10-20 ELECTRODE MONTAGE
# ============================================================================
# First 3 channels  -> Sensorimotor Cortex (Motor Imagery Swarm Commands)
# Last 5 channels   -> Prefrontal / Frontal / Parietal (Cognitive Workload)
ELECTRODE_MAP = ["C3", "Cz", "C4", "Fp1", "Fp2", "F3", "F4", "Pz"]

MOTOR_CHANNEL_INDICES = [0, 1, 2]            # C3, Cz, C4
COGNITIVE_CHANNEL_INDICES = [3, 4, 5, 6, 7]  # Fp1, Fp2, F3, F4, Pz
NUM_CHANNELS = len(ELECTRODE_MAP)

# Contact / Railed Signal Thresholds (microvolts RMS & peak)
CONTACT_MIN_STD_UV = 1.5
CONTACT_GOOD_MAX_UV = 95.0
CONTACT_FAIR_MAX_UV = 185.0

# ============================================================================
# 3. DSP & PERSONALIZED BASELINE CALIBRATION SETTINGS
# ============================================================================
NOTCH_FREQ_HZ = 50.0
BANDPASS_LOW_HZ = 8.0
BANDPASS_HIGH_HZ = 30.0
THETA_LOW_HZ = 4.0
THETA_HIGH_HZ = 8.0

CALIBRATION_DURATION_SEC = 30.0
DSP_WINDOW_SEC = 1.0
DSP_WINDOW_SAMPLES = int(SAMPLING_RATE * DSP_WINDOW_SEC)

# ============================================================================
# 4. SNN (SPIKING NEURAL NETWORK) & PHYSIONET MODEL WEIGHTS
# ============================================================================
SNN_TIMESTEPS = 24
SNN_HIDDEN_SIZE = 32
SNN_LIF_BETA = 0.86

MODELS_DIR = BASE_DIR / "models"
SNN_WEIGHTS_PATH = MODELS_DIR / "snn_weights.pth"
REPLAY_DATASET_PATH = MODELS_DIR / "eegbci_replay_trials.npz"

SWARM_COMMANDS = ["SEARCH", "GATHER", "RTL", "HOLD"]
COGNITIVE_OVERLOAD_THRESHOLD = 80.0  # > 80% triggers AI_AUTONOMY_OVERRIDE

# Energy Estimation Constants (45nm CMOS neuromorphic benchmark)
ENERGY_PER_MAC_PJ = 4.6
ENERGY_PER_SOP_PJ = 0.9

# ============================================================================
# 5. MAVLINK v2 / ESP-NOW DRONE HARDWARE BRIDGE SETTINGS
# ============================================================================
# Options:
#   "DRY_RUN"        -> Builds real MAVLink v2 + ESP-NOW packets & streams TX hex to UI
#   "MAVLINK_UDP"    -> Sends live MAVLink v2 packets via UDP (PX4 / ArduPilot SITL / GCS)
#   "MAVLINK_SERIAL" -> Sends live MAVLink v2 packets over SiK Telemetry Radio serial port
#   "ESP_NOW_UDP"    -> Sends compact swarm frames to ESP32 ESP-NOW gateway over UDP
DRONE_BRIDGE_MODE = "DRY_RUN"

MAVLINK_UDP_ENDPOINT = "udpout:127.0.0.1:14550"
MAVLINK_SERIAL_PORT = "COM5"
MAVLINK_SERIAL_BAUD = 57600
ESP_NOW_GATEWAY_HOST = "192.168.4.1"
ESP_NOW_GATEWAY_PORT = 3333

# ============================================================================
# 6. TELEMETRY STREAMING & SWARM PARAMETERS
# ============================================================================
STREAM_RATE_HZ = 20
STREAM_INTERVAL_SEC = 1.0 / STREAM_RATE_HZ
EEG_PACKET_SAMPLES = 12
SWARM_DRONE_COUNT = 15
