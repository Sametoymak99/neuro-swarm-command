# Donanım Bağlantı Şeması, Pin Haritası ve Malzeme Listesi (BOM)

Bu doküman, **Neuro-Swarm Command** özel 5-inç (225 mm) T700 karbon sürü İHA'sının elektriksel bağlantılarını, `STM32H743` ↔ `ESP32-S3` UART2/TELEM2 pin eşleşmesini ve uçuş öncesi kontrol listesini içerir.

---

## 1. Sistem Güç ve Veri Mimarisi

```mermaid
flowchart LR
    BAT["4S LiPo 1500mAh (14.8V)"] -->|"XT60 + 1000uF Kapasitör"| ESC["45A 4-in-1 BLHeli_32 ESC"]
    ESC -->|"4x 3-Faz"| MOT["4x 2207 1950KV Fırçasız Motor"]
    ESC -->|"VBAT + 5V BEC + DSHOT600"| FC["STM32H743 Otopilot (ArduPilot / PX4)"]
    FC -->|"TELEM2 UART (921600 baud)"| ESP["ESP32-S3 P2P Mesh Modülü"]
    FC -->|"UART4 (115200 baud)"| GPS["u-blox M10 GPS + Pusula"]
    FC -->|"UART3 / MSP"| OF["MTF-01 Optical Flow + ToF Lazer"]
    ESP <-->|"2.4 GHz ESP-NOW (<3ms)"| MESH["Diğer 14 Sürü İHA'sı"]
```

---

## 2. STM32H743 (`TELEM2`) ↔ ESP32-S3 (`UART2`) Pin Bağlantısı

| STM32H743 Otopilot (`TELEM2`) | ESP32-S3 Pin | Sinyal / Görev | Not |
| :--- | :--- | :--- | :--- |
| `5V` (Regüle BEC, min 1A) | `5V / VIN` | Besleme | 3.3V pinden beslemeyin |
| `GND` | `GND` | Ortak Toprak | Zorunlu ortak referans |
| `TX2` | `GPIO 16` (`RX2`) | MAVLink v2 Telemetri (FC → ESP32) | Çapraz bağlantı (`TX → RX`) |
| `RX2` | `GPIO 17` (`TX2`) | MAVLink v2 Komut (ESP32 → FC) | Çapraz bağlantı (`RX → TX`) |

> **ArduPilot Parametreleri:** `SERIAL2_PROTOCOL = 2` (MAVLink2), `SERIAL2_BAUD = 921` (921600 baud), `SR2_POSITION = 10` (10 Hz yerel konum yayını).

---

## 3. OpenBCI Cyton 8-Kanal 10-20 Elektrot Yerleşimi

| Kanal | 10-20 Konum | Korteks Bölgesi | Sistemdeki Görevi |
| :---: | :---: | :--- | :--- |
| CH1 | `C3` | Sol Motor Korteks | Sağ el motor hayali (`SEARCH`) |
| CH2 | `Cz` | Santral Motor Korteks | Ayak / duruş motor hayali (`RTL` / `HOLD`) |
| CH3 | `C4` | Sağ Motor Korteks | Sol el motor hayali (`GATHER`) |
| CH4–5 | `Fp1`, `Fp2` | Prefrontal Lob | Bilişsel yük + EOG göz kırpma bastırma + EMG çene freni |
| CH6–7 | `F3`, `F4` | Frontal Lob | Theta/Beta stres oranı (`>%80 AI Override`) |
| CH8 | `Pz` | Parietal Lob | SSVEP 10/12/15 Hz hedef frekans tespiti |

---

## 4. Birim İHA Malzeme Listesi (BOM — ~$195 / İHA)

| Bileşen | Model / Özellik | Adet | Yaklaşık Maliyet |
| :--- | :--- | :---: | :---: |
| Şasi | 5" (225mm) T700 3K Karbon (`cad/neuro_swarm_5in_bottom_plate.dxf`) | 1 | $28 |
| Otopilot | Matek H743-SLIM / Pixhawk 6C Mini (STM32H743) | 1 | $58 |
| ESC | 45A 4-in-1 BLHeli_32 / AM32 (DSHOT600) | 1 | $36 |
| Motor | 2207 1950KV Fırçasız (4S) | 4 | $38 |
| Mesh Kartı | ESP32-S3-DevKitC + Harici 2.4GHz SMA Anten (`firmware/esp32_swarm_mesh`) | 1 | $9 |
| Kapalı Alan Sensörü | MTF-01 Optical Flow + ToF Lazer Mesafe | 1 | $14 |
| GPS & Pervane | u-blox M10 GPS + 51433 3-Kanat Pervane Seti | 1 | $12 |
| **Toplam** | **Tekil Otonom Sürü İHA Birimi** | — | **~$195** |

---

## 5. Uçuş Öncesi Güvenlik Kontrol Listesi

1. Pervaneleri takmadan `scripts/sitl_bridge_test.py --loopback` ile MAVLink v2 UDP akışını doğrulayın.
2. ESP32-S3 seri monitörde (`115200 baud`) `ESP-NOW Mesh Ready` ve `Leader Heartbeat` satırlarını teyit edin.
3. OpenBCI başlığında tüm 8 kanalın `GOOD` veya `FAIR` temas durumunda olduğunu doğrulayın.
4. 30 saniyelik Baseline Kalibrasyonunu çalıştırıp profili `POST /api/profiles/save` ile kaydedin.
5. İlk gerçek uçuş öncesi kara kutu kaydını (`POST /api/blackbox/start`) aktif edin ve fiziksel kumandada acil `DISARM` anahtarını hazır tutun.
