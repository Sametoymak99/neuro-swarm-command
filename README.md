# Neuro-Swarm Command

**BrainFlow + OpenBCI Cyton + PhysioNet SNN-BCI + ESP-NOW P2P Mesh 3D Otonom İHA Sürüsü Komuta Merkezi**

<p align="center">
  <img src="docs/images/neuro_swarm_system_overview.jpg" alt="Neuro-Swarm Command — Beyinden Gökyüzüne Uçtan Uca Sistem Mimarisi" width="100%" />
</p>

<p align="center">
  <strong>PhysioNet İnsan EEG Doğruluğu: %94.3</strong> &nbsp;·&nbsp;
  <strong>Nöromorfik SNN Enerji Tasarrufu: -%95.4</strong> &nbsp;·&nbsp;
  <strong>ESP-NOW P2P Mesh Gecikmesi: &lt; 3 ms</strong> &nbsp;·&nbsp;
  <strong>15 Otonom İHA + Self-Healing Lider Seçimi</strong>
</p>

**Neuro-Swarm Command**, tek bir operatörün ellerini kullanmadan **15 otonom İHA'dan oluşan sürüyü** 8 kanallı EEG beyin sinyalleriyle yönetmesini sağlayan; dronların havada baz istasyonuna ihtiyaç duymadan kendi aralarında **2.4 GHz ESP-NOW P2P Mesh ağ** kurduğu ve operatörde **bilişsel aşırı yüklenme (`>%80`)** algılandığında kontrolü otomatik olarak **Yapay Zeka Otonomisine (`AI_AUTONOMY_OVERRIDE`)** devreden uçtan uca bir nöro-robotik yazılım ve donanım ekosistemidir.

---

## Donanım Prototipi & Teknik CAD Tasarımı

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

---

## Öne Çıkan Özellikler

1. **Beyin-Bilgisayar Arayüzü & PhysioNet Eğitilmiş SNN (`backend/snn_engine.py`, `backend/train_snn.py`):**
   - Resmi **BrainFlow SDK** ile 8 kanallı `10-20` EEG montajı (`C3, Cz, C4, Fp1, Fp2, F3, F4, Pz` @ `250 Hz`).
   - `mne` üzerinden **PhysioNet EEG Motor Movement/Imagery (`eegbci`)** gerçek insan kayıtlarıyla Surrogate-Gradient BPTT ile eğitilmiş `snnTorch` LIF ağırlıkları (`backend/models/snn_weights.pth` — **%94.3 doğrulama başarımı**).
   - 50 Hz Notch + 8–30 Hz Mu/Beta + 4–8 Hz Theta DSP filtreleme, **30 saniyelik kişiye özel Resting-State kalibrasyon** ve klasik ANN'lere kıyasla canlı **SOPs vs. MACs** enerji tasarrufu ölçümü (**-%95.4**).
   - **`DATASET_REPLAY`** modu ile sunumlarda kaydedilmiş gerçek insan EEG denemeleri canlı akıtılabilir; **`BOARD_MODE = "CYTON"`** ile tek satırda fiziksel OpenBCI Cyton donanımına geçilir.
2. **Çift Katmanlı Güvenlik: Bilişsel Aşırı Yük Kapısı (`>%80`) & EMG Acil Fren:**
   - Prefrontal kanallardan ölçülen bilişsel yük `%80`'i aştığında sistem hatalı BCI komutlarını kilitler ve **`AI_AUTONOMY_OVERRIDE`** ile sürüyü güvenli koruma çemberine alır.
   - Çene sıkma (**EMG Acil Fren**) ve kablosuz bağlantı kopmasına karşı **BrainFlow Auto-Reconnect Watchdog** desteği bulunur.
3. **Dronlar Arası P2P Mesh & Self-Healing Lider Seçimi (`backend/drone_bridge.py`, `firmware/esp32_swarm_mesh/`):**
   - `pymavlink` ile 15 İHA için standart ikili **MAVLink v2 (`0xFD`)** (`SET_POSITION_TARGET_LOCAL_NED`, `COMMAND_LONG`) ve **ESP-NOW P2P Mesh** paketleri üretir.
   - **Self-Healing Leader Failover:** Lider İHA (`ALPHA-01`) devre dışı kaldığında komşu röle drone (`RELAY-02`) `<500 ms` içinde havada otonom yeni lider seçilir.
   - `firmware/esp32_swarm_mesh/src/main.cpp` içinde doğrudan **ESP32-S3** kartına yüklenebilir gerçek **PlatformIO / Arduino C++** gömülü yazılımı yer alır.
4. **3D Sürü Komuta Kokpiti, Drone CAD Lab & Görsel Boru Hattı (`frontend/`):**
   - **React Three Fiber 3D Sahne (`SwarmScene.jsx`):** Engebeli prosedürel arazi üzerinde Reynolds **Boids** algoritmasıyla çarpışmadan uçan 15 detaylı 3D İHA, canlı P2P mesh lazer bağları ve tıklanabilir drone inceleyici.
   - **Görsel Mimari Paneli (`PipelineVisualizer.jsx`):** Beyinden dronelara 6 aşamalı canlı veri boru hattı ve etkileşimli test rehberi.
   - **3D Drone CAD Lab (`DroneLab.jsx`) & Platform Sitesi (`PlatformWebsite.jsx`):** Parametrik 3D drone tasarımcısı, gerçek prototip & CAD paftası, 6 aşamalı yol haritası ve ölçek/bütçe hesaplayıcı.

---

## Klasör Yapısı

```text
neuro-swarm-command/
├── docs/
│   └── images/
│       └── neuro_swarm_system_overview.jpg  # Uçtan uca sistem mimarisi kapak görseli
├── backend/
│   ├── models/
│   │   ├── snn_weights.pth                  # PhysioNet insan EEG verisiyle eğitilmiş SNN ağırlıkları
│   │   └── eegbci_replay_trials.npz         # DATASET_REPLAY modu için gerçek insan EEG denemeleri
│   ├── config.py                            # Donanım (SYNTHETIC / DATASET_REPLAY / CYTON) & MAVLink ayarları
│   ├── brainflow_acquisition.py             # BrainFlow BoardShim + DATASET_REPLAY + Auto-Reconnect Watchdog
│   ├── dsp_calibration.py                   # 50 Hz Notch, 8-30 Hz Bandpass, 30sn kalibrasyon & Spike kodlama
│   ├── snn_engine.py                        # PyTorch + snnTorch LIF çıkarım motoru & SOPs/MACs analizi
│   ├── train_snn.py                         # MNE + PhysioNet EEGBCI otomatik indirme ve BPTT SNN eğitimi
│   ├── drone_bridge.py                      # pymavlink MAVLink v2 + ESP-NOW P2P Mesh & Leader Failover köprüsü
│   ├── main.py                              # FastAPI + 20 Hz WebSocket telemetri sunucusu & JSON rapor API
│   └── requirements.txt                     # Python 3.12 bağımlılıkları
├── firmware/
│   └── esp32_swarm_mesh/
│       ├── platformio.ini                   # ESP32-S3 PlatformIO yapılandırması
│       └── src/main.cpp                     # Gerçek ESP-NOW P2P Mesh + Leader Election + MAVLink UART2 C++ kodu
├── frontend/
│   ├── public/assets/                       # Sistem mimarisi, gerçek prototip ve CAD pafta görselleri
│   ├── src/components/
│   │   ├── PlatformWebsite.jsx              # Çok paydaşlı vitrin, 6 aşamalı yol haritası & bütçe hesaplayıcı
│   │   ├── SwarmScene.jsx                   # 3D arazi, 15 İHA Boids sürüsü & canlı P2P mesh hatları
│   │   ├── DroneLab.jsx                     # 3D Parametrik CAD + 2D Teknik Pafta + Gerçek Prototip stüdyosu
│   │   ├── PipelineVisualizer.jsx           # 6-aşamalı canlı mimari şeması & teknik kartlar
│   │   ├── ElectrodeCapHUD.jsx              # 8-kanallı 10-20 OpenBCI haritası & 30sn kalibrasyon
│   │   ├── BrainHUD.jsx                     # 60 FPS Canvas EEG Osiloskop & SNN Spike Raster Plot
│   │   ├── TelemetryPanel.jsx               # Bilişsel yük, SOPs/MACs kartı & canlı MAVLink TX Stream
│   │   └── DemoControls.jsx                 # Jüri sunumu için gerçek zamanlı senaryo kontrol çubuğu
│   └── package.json
└── README.md
```

---

## Kurulum ve Çalıştırma (Windows PowerShell)

### 1. Backend Kurulumu ve PhysioNet SNN Eğitimi

```powershell
cd neuro-swarm-command\backend

python -m venv .venv
.\.venv\Scripts\Activate.ps1

pip install --upgrade pip
pip install -r requirements.txt

# (İsteğe bağlı) Gerçek PhysioNet insan EEG verisiyle SNN modelini yeniden eğitin:
python train_snn.py --epochs 20 --subjects 1 2

# FastAPI + WebSocket sunucusunu başlatın (Port 8000)
python -m uvicorn main:app --host 0.0.0.0 --port 8000
```

### 2. Frontend (3D Komuta Merkezi & Drone CAD Lab)

```powershell
cd neuro-swarm-command\frontend

npm install
npm run dev
```

Tarayıcınızda `http://localhost:5173` adresini açarak **Platform Vitrini**, **3D Sürü & Mesh Stüdyosu**, **Drone CAD Lab** ve **Canlı Veri Boru Hattı** ekranlarını kullanabilirsiniz.

### 3. ESP32-S3 Gömülü Mesh Yazılımı (Opsiyonel Donanım Yükleme)

```powershell
cd neuro-swarm-command\firmware\esp32_swarm_mesh
pio run --target upload
```

---

## Saha Geçişi: OpenBCI Cyton ve Gerçek MAVLink / ESP-NOW Bağlantısı

Fiziksel donanımlar bağlandığında tüm geçiş `backend/config.py` dosyasından tek parametreyle yapılır:

```python
# backend/config.py

# 1) EEG Veri Kaynağı Seçimi:
#    "SYNTHETIC"      -> Sanal BrainFlow test kartı
#    "DATASET_REPLAY" -> Kaydedilmiş gerçek PhysioNet insan EEG denemeleri
#    "CYTON"          -> Fiziksel 8-kanallı OpenBCI Cyton (Watchdog korumalı)
BOARD_MODE = "CYTON"
SERIAL_PORT = "COM3"

# 2) Fiziksel Sürü Haberleşme Çıkışı:
#    "DRY_RUN"        -> Donanımsız simülasyon (MAVLink hex paketleri arayüzde akar)
#    "MAVLINK_UDP"    -> PX4 / ArduPilot SITL veya QGroundControl UDP çıkışı
#    "MAVLINK_SERIAL" -> SiK Telemetri Radyosu üzerinden fiziksel İHA sürüsü çıkışı
#    "ESP_NOW_UDP"    -> ESP32 ESP-NOW mikro-drone ağ geçidi çıkışı
DRONE_BRIDGE_MODE = "MAVLINK_UDP"
MAVLINK_UDP_ENDPOINT = "udpout:127.0.0.1:14550"
MAVLINK_SERIAL_PORT = "COM5"
MAVLINK_SERIAL_BAUD = 57600
```
