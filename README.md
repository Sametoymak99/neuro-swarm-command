# Neuro-Swarm Command

**BrainFlow + OpenBCI Cyton + PhysioNet SNN-BCI + ESP-NOW P2P Mesh 3D Otonom İHA Sürüsü Komuta Merkezi**

<p align="center">
  <a href="https://github.com/Sametoymak99/neuro-swarm-command/actions/workflows/ci.yml">
    <img src="https://github.com/Sametoymak99/neuro-swarm-command/actions/workflows/ci.yml/badge.svg" alt="Neuro-Swarm CI" />
  </a>
  <a href="https://sametoymak99.github.io/neuro-swarm-command/">
    <img src="https://img.shields.io/badge/Canl%C4%B1%20Demo-GitHub%20Pages-0ea5e9?style=flat&logo=github" alt="Canlı Web Demo" />
  </a>
  <img src="https://img.shields.io/badge/Python-3.12-3776ab?style=flat&logo=python&logoColor=white" alt="Python 3.12" />
  <img src="https://img.shields.io/badge/PyTorch-snnTorch%20LIF-ee4c2c?style=flat&logo=pytorch&logoColor=white" alt="PyTorch snnTorch" />
  <img src="https://img.shields.io/badge/MAVLink%20v2-ESP--NOW%20Mesh-10b981?style=flat" alt="MAVLink v2 + ESP-NOW" />
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/License-MIT-f59e0b?style=flat" alt="MIT License" />
  </a>
</p>

<p align="center">
  <img src="docs/images/neuro_swarm_system_overview.jpg" alt="Neuro-Swarm Command — Beyinden Gökyüzüne Uçtan Uca Sistem Mimarisi" width="100%" />
</p>

<p align="center">
  <strong><a href="https://sametoymak99.github.io/neuro-swarm-command/">Canlı Etkileşimli Web Platformunu Aç (Kurulum Gerektirmez)</a></strong>
  &nbsp;·&nbsp;
  <a href="docs/WIRING_AND_BOM.md">Donanım Pin Şeması &amp; BOM</a>
  &nbsp;·&nbsp;
  <a href="cad/">Üretime Hazır CAD (.STL / .DXF)</a>
</p>

<p align="center">
  <strong>PhysioNet İnsan EEG Doğruluğu: %94.3</strong> &nbsp;·&nbsp;
  <strong>Nöromorfik SNN Enerji Tasarrufu: -%95.4</strong> &nbsp;·&nbsp;
  <strong>ESP-NOW P2P Mesh Gecikmesi: &lt; 3 ms</strong> &nbsp;·&nbsp;
  <strong>15 Otonom İHA + Self-Healing Lider Seçimi</strong>
</p>

**Neuro-Swarm Command**, tek bir operatörün ellerini kullanmadan **15 otonom İHA'dan oluşan sürüyü** 8 kanallı EEG beyin sinyalleriyle yönetmesini sağlayan; dronların havada baz istasyonuna ihtiyaç duymadan kendi aralarında **2.4 GHz ESP-NOW P2P Mesh ağ** kurduğu ve operatörde **bilişsel aşırı yüklenme (`>%80`)** algılandığında kontrolü otomatik olarak **Yapay Zeka Otonomisine (`AI_AUTONOMY_OVERRIDE`)** devreden uçtan uca bir nöro-robotik yazılım ve donanım ekosistemidir.

---

## Donanım Prototipi & Üretime Hazır CAD Dosyaları

<table>
  <tr>
    <td width="50%" align="center">
      <img src="frontend/public/assets/custom_drone.jpg" alt="Özel 4 Motorlu T700 Karbon Sürü İHA Prototipi" width="100%" />
      <br />
      <sub><strong>Özel 4 Motorlu Sürü İHA Prototipi</strong> — T700 Karbon Gövde, STM32H743 Otopilot &amp; ESP32-S3 Mesh</sub>
    </td>
    <td width="50%" align="center">
      <img src="frontend/public/assets/drone_cad_blueprint.jpg" alt="SolidWorks / AutoCAD Ortografik Teknik Mühendislik Paftası" width="100%" />
      <br />
      <sub><strong>Üretim CAD Mühendislik Paftası</strong> — ISO A3 Ölçülendirilmiş Gövde &amp; Pervane Montajı</sub>
    </td>
  </tr>
</table>

- **CNC / 3D Baskı Dosyaları (`cad/`):**
  - [`cad/neuro_swarm_5in_frame.stl`](cad/neuro_swarm_5in_frame.stl) — 5" (225 mm) T700 karbon X-frame 3D gövde
  - [`cad/neuro_swarm_5in_bottom_plate.dxf`](cad/neuro_swarm_5in_bottom_plate.dxf) — AutoCAD R12 2D CNC karbon kesim profili (`30.5×30.5mm` FC + `20×20mm` ESP32-S3 + `16×16mm` motor delikleri)
  - [`cad/neuro_swarm_esp32_mount.stl`](cad/neuro_swarm_esp32_mount.stl) — 3D yazdırılabilir TPU/PETG ESP32-S3 & MTF-01 sensör yuvası
  - [`docs/WIRING_AND_BOM.md`](docs/WIRING_AND_BOM.md) — `STM32H743 (TELEM2)` ↔ `ESP32-S3 (UART2)` pin şeması, güç dağıtımı ve ~$195 birim BOM listesi

---

## Öne Çıkan Özellikler

1. **Beyin-Bilgisayar Arayüzü, EOG/EMG/SSVEP & PhysioNet SNN (`backend/dsp_calibration.py`, `backend/snn_engine.py`):**
   - Resmi **BrainFlow SDK** ile 8 kanallı `10-20` EEG montajı (`C3, Cz, C4, Fp1, Fp2, F3, F4, Pz` @ `250 Hz`).
   - **EOG Göz Kırpma Artefakt Bastırıcı (`Fp1/Fp2`):** İstemsiz göz kırpmaların bilişsel yükü yanlışlıkla `%80` üstüne çıkarmasını engeller.
   - **Gerçek Hibrit BCI Dekoderi:** 55–100 Hz çene sıkma **EMG Acil Freni** + `Pz` kanalında 10/12/15 Hz **SSVEP bakış hedef tespiti**.
   - `mne` üzerinden **PhysioNet EEGBCI** gerçek insan kayıtlarıyla eğitilmiş `snnTorch` LIF ağırlıkları (`backend/models/snn_weights.pth` — **%94.3 doğrulama başarımı**, **-%95.4 SOPs/MACs enerji tasarrufu**).
   - **Operatör Kalibrasyon Profili Kaydı:** 30 saniyelik kalibrasyon eşiklerini `POST /api/profiles/save` ile JSON olarak saklar ve sonraki oturumlarda tek tıkla yükler.
2. **Çift Katmanlı Güvenlik & Uçuş Kara Kutusu (`backend/blackbox.py`):**
   - Bilişsel yük `%80`'i aştığında BCI kilitlenir ve **`AI_AUTONOMY_OVERRIDE`** devralır; başlık koparsa **BrainFlow Auto-Reconnect Watchdog** sürüyü `HOLD` modunda korur.
   - **Flight Blackbox Recorder:** `POST /api/blackbox/start` ile tüm EEG, SNN kararları ve 15 İHA telemetrisini zaman damgalı `.jsonl` kara kutu dosyasına kaydeder ve geri oynatır.
3. **MAVLink v2, ESP-NOW P2P Mesh & Self-Healing Lider Seçimi (`backend/drone_bridge.py`, `firmware/esp32_swarm_mesh/`):**
   - `pymavlink` ile standart ikili **MAVLink v2 (`0xFD`)** ve **ESP-NOW P2P Mesh** paketleri üretir; `scripts/sitl_bridge_test.py` ile PX4/ArduPilot SITL veya yerel UDP loopback doğrulaması yapılabilir.
   - `firmware/esp32_swarm_mesh/src/main.cpp` içinde doğrudan **ESP32-S3** kartına yüklenebilir gerçek **PlatformIO / Arduino C++** gömülü yazılımı yer alır.
4. **3D Sürü Komuta Kokpiti, Drone CAD Lab & Otomatik CI (`frontend/`, `tests/`, `.github/workflows/`):**
   - React Three Fiber 3D arazi üzerinde 15 İHA Boids sürüsü, canlı P2P mesh lazer bağları, parametrik 3D CAD Lab ve 6 aşamalı görsel boru hattı.
   - Her push'ta çalışan **GitHub Actions CI** (`pytest` + SITL loopback + frontend lint/build) ve otomatik **GitHub Pages** canlı demo yayını.

---

## Klasör Yapısı

```text
neuro-swarm-command/
├── .github/workflows/
│   ├── ci.yml                               # Otomatik pytest + SITL loopback + frontend build CI
│   └── pages.yml                            # GitHub Pages canlı web demo yayını
├── cad/
│   ├── generate_frame_cad.py                # Parametrik Python STL/DXF üreteci
│   ├── neuro_swarm_5in_frame.stl            # 5" T700 karbon X-frame 3D STL
│   ├── neuro_swarm_5in_bottom_plate.dxf     # AutoCAD R12 2D CNC kesim DXF
│   └── neuro_swarm_esp32_mount.stl          # 3D yazdırılabilir ESP32-S3 & MTF-01 tutucu
├── docs/
│   ├── index.html                           # GitHub Pages canlı etkileşimli platform
│   ├── WIRING_AND_BOM.md                    # Pin haritası, güç şeması, BOM & uçuş kontrol listesi
│   └── images/
│       └── neuro_swarm_system_overview.jpg  # Uçtan uca sistem mimarisi kapak görseli
├── backend/
│   ├── models/
│   │   ├── snn_weights.pth                  # PhysioNet eğitilmiş SNN ağırlıkları (%94.3)
│   │   └── eegbci_replay_trials.npz         # DATASET_REPLAY gerçek insan EEG denemeleri
│   ├── config.py                            # Donanım (SYNTHETIC / DATASET_REPLAY / CYTON) ayarları
│   ├── brainflow_acquisition.py             # BrainFlow BoardShim + DATASET_REPLAY + Watchdog
│   ├── dsp_calibration.py                   # Notch/Bandpass + EOG/EMG/SSVEP + Profil Kaydı + Spike Kodlama
│   ├── snn_engine.py                        # PyTorch + snnTorch LIF çıkarım & SOPs/MACs analizi
│   ├── train_snn.py                         # MNE + PhysioNet EEGBCI BPTT eğitim scripti
│   ├── drone_bridge.py                      # pymavlink MAVLink v2 + ESP-NOW P2P Mesh & Leader Failover
│   ├── blackbox.py                          # JSONL Uçuş Kara Kutusu kaydedici & replay
│   ├── main.py                              # FastAPI + 20 Hz WebSocket + Profil/Blackbox/Rapor API
│   └── requirements.txt
├── firmware/esp32_swarm_mesh/               # Gerçek ESP32-S3 PlatformIO C++ ESP-NOW + MAVLink yazılımı
├── frontend/                                # React + Three.js 3D Kokpit, Drone CAD Lab & Platform Sitesi
├── scripts/sitl_bridge_test.py              # PX4 / ArduPilot SITL & UDP loopback MAVLink v2 testi
├── tests/test_neuro_swarm.py                # 7 modüllü otomatik pytest doğrulama paketi
├── LICENSE                                  # MIT Lisansı
└── README.md
```

---

## Kurulum, Test ve Çalıştırma (Windows PowerShell)

### 1. Backend Kurulumu ve Otomatik Testler

```powershell
cd neuro-swarm-command\backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install --upgrade pip
pip install -r requirements.txt pytest

# 7 modüllü otomatik doğrulama testlerini ve SITL MAVLink v2 loopback testini çalıştırın:
cd ..
pytest -v tests/
python scripts\sitl_bridge_test.py --loopback --steps 8

# FastAPI + WebSocket sunucusunu başlatın (Port 8000):
cd backend
python -m uvicorn main:app --host 0.0.0.0 --port 8000
```

### 2. Frontend (3D Komuta Merkezi & Drone CAD Lab)

```powershell
cd neuro-swarm-command\frontend
npm install
npm run dev
```

### 3. ESP32-S3 Gömülü Mesh Yazılımı & CAD Üretimi

```powershell
# Parametrik .STL / .DXF dosyalarını yeniden üretmek için:
python cad\generate_frame_cad.py

# ESP32-S3 kartına ESP-NOW + MAVLink yazılımını yüklemek için:
cd firmware\esp32_swarm_mesh
pio run --target upload
```

---

## Saha Geçişi: OpenBCI Cyton ve Gerçek MAVLink / ESP-NOW Bağlantısı

Fiziksel donanımlar bağlandığında tüm geçiş `backend/config.py` dosyasından tek parametreyle yapılır:

```python
# backend/config.py
BOARD_MODE = "CYTON"            # "SYNTHETIC" | "DATASET_REPLAY" | "CYTON"
SERIAL_PORT = "COM3"

DRONE_BRIDGE_MODE = "MAVLINK_UDP"  # "DRY_RUN" | "MAVLINK_UDP" | "MAVLINK_SERIAL" | "ESP_NOW_UDP"
MAVLINK_UDP_ENDPOINT = "udpout:127.0.0.1:14550"
MAVLINK_SERIAL_PORT = "COM5"
MAVLINK_SERIAL_BAUD = 57600
```
