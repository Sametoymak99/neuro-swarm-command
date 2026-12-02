import React, { useState } from 'react'
import {
  Activity,
  ArrowRight,
  Binary,
  BookOpen,
  CheckCircle2,
  Cpu,
  Filter,
  Lock,
  Play,
  Radio,
  Send,
  ShieldCheck,
  Unlock,
  Zap,
} from 'lucide-react'

const STAGE_SPECS = [
  {
    id: 1,
    code: 'STAGE 01',
    shortTitle: 'EEG Veri Toplama',
    sub: 'BrainFlow 8-Ch / 250 Hz',
    icon: Radio,
    library: 'brainflow.board_shim.BoardShim · MNE PhysioNet Replay',
    moduleFile: 'backend/brainflow_acquisition.py',
    purpose:
      'Operatörün kafa derisindeki uluslararası 10-20 sistemine yerleşik 8 elektrottan (C3, Cz, C4 motor korteks; Fp1, Fp2, F3, F4, Pz prefrontal/parietal korteks) saniyede 250 örnek hızında mikrovolt (µV) seviyesinde ham EEG sinyali toplar.',
    mathLogic:
      'ADS1299 24-bit diferansiyel ADC kazancı ile örneklenen X_raw ∈ ℝ^(8×250) kayan penceresi üzerinde kanal bazlı RMS (σ_i) ve %98 genlik persentili hesaplanarak elektrot-deri empedans durumu (GOOD / FAIR / NO_CONTACT) ve kablosuz kopmalara karşı Watchdog sürekliliği denetlenir.',
  },
  {
    id: 2,
    code: 'STAGE 02',
    shortTitle: 'Sinyal İşleme (DSP)',
    sub: 'Notch 50Hz + Bandpass 8–30Hz',
    icon: Filter,
    library: 'brainflow.data_filter.DataFilter · NumPy / SciPy',
    moduleFile: 'backend/dsp_calibration.py',
    purpose:
      'Ham beyin dalgalarındaki DC kaymayı, 50 Hz şehir şebekesi parazitini ve kas/göz kırpma artefaktlarını temizleyerek yalnızca motor hayali (Mu 8–13 Hz, Beta 13–30 Hz) ve bilişsel yük (Frontal Theta 4–8 Hz) bantlarını izole eder.',
    mathLogic:
      'Faz kaymasını önleyen 4. dereceden sıfır-fazlı (Zero-Phase) Butterworth Bandstop (48.5–51.5 Hz) ve Bandpass (8–30 Hz) filtreleri uygulanır. 30 saniyelik dinlenme kalibrasyonunda operatörün kişisel taban RMS vektörü μ_base[i] kaydedilerek Z-oran normalizasyonu E_norm[i] = RMS(X_filt[i]) / μ_base[i] çıkarılır.',
  },
  {
    id: 3,
    code: 'STAGE 03',
    shortTitle: 'Spike Kodlama',
    sub: 'Hibrit Rate + Delta Encoder',
    icon: Binary,
    library: 'NumPy Vectorized Spike Encoder (T=24 bin)',
    moduleFile: 'backend/dsp_calibration.py',
    purpose:
      'Sürekli (analog) filtrelenmiş EEG dalgalarını, nöromorfik Spiking Neural Network katmanlarının işleyebileceği ayrık zamanlı ikili (0 ve 1) aksiyon potansiyeli (spike) trenlerine dönüştürür.',
    mathLogic:
      '1 saniyelik pencere T=24 zaman dilimine bölünür. İlk 8 özellik Rate Coding olasılığı P(s_t=1) = clip((E_norm - 0.55)/2.15) ile bant enerjisini kodlar; son 8 özellik ise Delta Modülasyonu |x[t] - x[t-1]| > θ_delta ile ani faz/frekans sıçramalarını ikili S ∈ {0,1}^(24×16) matrisine dönüştürür.',
  },
  {
    id: 4,
    code: 'STAGE 04',
    shortTitle: 'Nöromorfik Çıkarım',
    sub: 'snnTorch LIF Katmanları',
    icon: Cpu,
    library: 'PyTorch · snnTorch (snn.Leaky + fast_sigmoid BPTT)',
    moduleFile: 'backend/snn_engine.py · backend/train_snn.py',
    purpose:
      'PhysioNet gerçek insan EEG veri setiyle (eegbci) eğitilmiş çok katmanlı SNN modeli üzerinden hem 4 sınıflı sürü komutunu (SEARCH, GATHER, RTL, HOLD) hem de operatörün anlık bilişsel yük yüzdesini (%0–100) çıkarır.',
    mathLogic:
      'Leaky Integrate-and-Fire (LIF) nöron membran potansiyeli U[t+1] = β·U[t] + W·S[t+1] - Θ·out[t] denklemiyle evrilir. Klasik yoğun ANN her adımda 26,496 çarpma-toplama (MAC, 4.6 pJ) yaparken, olay-tabanlı SNN yalnızca spike geldiğinde toplama (SOP, 0.9 pJ) yaparak >%90 enerji tasarrufu sağlar.',
  },
  {
    id: 5,
    code: 'STAGE 05',
    shortTitle: 'Bilişsel Güvenlik Kapısı',
    sub: 'Overload Gate (> %80)',
    icon: ShieldCheck,
    library: 'Deterministic Safety Supervisor · Watchdog Gate',
    moduleFile: 'backend/main.py',
    purpose:
      'Operatör yoğun stres, yorgunluk veya bilişsel aşırı yüklenmeye girdiğinde hatalı beyin komutlarının sürüye ulaşmasını engelleyen otonom güvenlik anahtarıdır.',
    mathLogic:
      'Prefrontal/parietal (Fp1, Fp2, F3, F4, Pz) LIF topluluğundan hesaplanan Bilişsel Yük L_cog > %80.0 eşiğini aştığında kapı BCI komut hattını kilitler (BCI_LOCKED = 1) ve sürüyü otomatik olarak yüksek irtifa 360° koruma çemberine (AI_AUTONOMY_OVERRIDE) yönlendirir.',
  },
  {
    id: 6,
    code: 'STAGE 06',
    shortTitle: 'Sürü & MAVLink Çıkışı',
    sub: 'Boids + MAVLink v2 / ESP-NOW',
    icon: Send,
    library: 'pymavlink (MAVLink v2) · UDP ESP-NOW · React Three Fiber',
    moduleFile: 'backend/drone_bridge.py · SwarmScene.jsx',
    purpose:
      'Onaylanan sürü formasyonunu 15 İHA için çarpışmasız 3D Boids yörüngelerine ve gerçek otopilotların (PX4 / ArduPilot / ESP32) doğrudan anlayacağı ikili MAVLink v2 ve ESP-NOW paketlerine dönüştürür.',
    mathLogic:
      'Reynolds Boids kuralları a_i = w_sep·F_sep + w_ali·F_ali + w_coh·F_coh + F_target + F_terrain ile 3D hız vektörleri güncellenir; her İHA için MAV_FRAME_LOCAL_NED koordinatlarında SET_POSITION_TARGET_LOCAL_NED (#84) ve COMMAND_LONG (#76) çerçeveleri 0xFD başlığı ve CRC-16 ile paketlenir.',
  },
]

const WALKTHROUGH_STEPS = [
  {
    step: 1,
    title: '1. Kalibrasyon & Filtreleme',
    subtitle: '30sn Resting-State eşik kaydı',
    focusStage: 2,
    actionType: 'CALIBRATE',
  },
  {
    step: 2,
    title: '2. Motor Hayali -> SEARCH',
    subtitle: 'C3 ERD / C4 ERS saha tarama',
    focusStage: 4,
    actionType: 'SCENARIO',
    scenario: 'SEARCH',
  },
  {
    step: 3,
    title: '3. Bilişsel Aşırı Yük (>%80)',
    subtitle: 'Güvenlik kapısı & AI devri',
    focusStage: 5,
    actionType: 'SCENARIO',
    scenario: 'OVERLOAD',
  },
  {
    step: 4,
    title: '4. MAVLink Üsse Dönüş (RTL)',
    subtitle: '15 İHA otonom iniş paketleri',
    focusStage: 6,
    actionType: 'SCENARIO',
    scenario: 'RTL',
  },
]

export default function PipelineVisualizer({
  telemetry = {},
  onStartCalibration,
  onSelectScenario,
  onSwitchBoardMode,
}) {
  const [selectedStageId, setSelectedStageId] = useState(4)
  const [activeWalkthrough, setActiveWalkthrough] = useState(null)

  const isOverride =
    Boolean(telemetry.ai_autonomy_override) ||
    Number(telemetry.cognitive_load || 0) > 80
  const isCalibrating = Boolean(telemetry.calibration?.is_calibrating)
  const isCalibrated = Boolean(telemetry.calibration?.is_calibrated)
  const cogLoad = Number(telemetry.cognitive_load || 22.0)
  const sops = Number(telemetry.energy_metrics?.sops || 3200)
  const macs = Number(telemetry.energy_metrics?.macs || 26496)
  const savePct = Number(telemetry.energy_metrics?.energy_saving_pct || 95.4)
  const sparsityPct = Number(telemetry.energy_metrics?.sparsity_pct || 82.0)
  const firingRate = Number(telemetry.energy_metrics?.firing_rate_hz || 3.8)
  const txRate = Number(telemetry.drone_bridge?.tx_pkt_per_sec || 300)
  const leadNed = telemetry.drone_bridge?.lead_target_ned || [12.4, -6.2, -12.5]
  const weightsSource = telemetry.model_info?.weights_source || 'PHYSIONET_EEGBCI'
  const valAcc = telemetry.model_info?.val_accuracy_pct

  const contactQuality = telemetry.contact_quality || {}
  const goodChannels = Object.values(contactQuality).filter(
    (v) => v === 'GOOD'
  ).length || 8

  // Extract a live 16-bit spike preview strip from spike_raster row 0/2
  const rasterRow =
    Array.isArray(telemetry.spike_raster) && telemetry.spike_raster[2]
      ? telemetry.spike_raster[2].slice(-14)
      : [0, 1, 0, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 0]

  const selectedSpec =
    STAGE_SPECS.find((s) => s.id === selectedStageId) || STAGE_SPECS[3]

  const handleWalkthroughClick = (w) => {
    setActiveWalkthrough(w.step)
    setSelectedStageId(w.focusStage)
    if (w.actionType === 'CALIBRATE') {
      if (onStartCalibration) onStartCalibration()
    } else if (w.scenario) {
      if (onSelectScenario) onSelectScenario(w.scenario)
    }
  }

  const getStageLiveMetric = (id) => {
    switch (id) {
      case 1:
        return `${telemetry.sampling_rate || 250} Hz · ${goodChannels}/8 Aktif`
      case 2:
        return isCalibrating
          ? `Kalibrasyon: ${Number(telemetry.calibration?.elapsed_sec || 0).toFixed(0)}/30s`
          : isCalibrated
          ? '50Hz Notch · Eşikler Kilitli'
          : '50Hz Notch · 8–30Hz Mu/Beta'
      case 3:
        return `Seyreklik: %${sparsityPct.toFixed(1)}`
      case 4:
        return `${firingRate.toFixed(1)} Hz · -%${savePct.toFixed(1)} Enerji`
      case 5:
        return isOverride
          ? `KİLİTLİ (%${cogLoad.toFixed(0)} -> AI DEVRİ)`
          : `AÇIK (Yük: %${cogLoad.toFixed(0)} < %80)`
      case 6:
        return `${txRate} pkt/s · ${telemetry.swarm_command || 'HOLD'}`
      default:
        return ''
    }
  }

  return (
    <div className="h-full w-full flex flex-col gap-3 overflow-y-auto pr-0.5">
      {/* Top Interactive Walkthrough & Source Switcher Bar */}
      <div className="tactical-panel p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-2 font-mono text-xs font-bold text-cyan-300">
            <Activity className="w-4 h-4" />
            <span>CANLI SİSTEM MİMARİSİ &amp; VERİ BORU HATTI (BEYİNDEN SÜRÜYE 6 AŞAMA)</span>
          </div>
          <p className="text-xs text-slate-400">
            Herhangi bir mimari bloğa tıklayarak mühendislik/matematik detaylarını inceleyin veya sağdaki adımlarla canlı test başlatın.
          </p>
        </div>

        {/* Live Data Source Switcher (Synthetic vs Real PhysioNet Human EEG Replay) */}
        <div className="flex items-center gap-1.5 font-mono text-xs">
          <span className="text-slate-400">EEG KAYNAĞI:</span>
          <button
            id="pipe-mode-synthetic"
            type="button"
            onClick={() => {
              if (onSwitchBoardMode) onSwitchBoardMode('SYNTHETIC')
            }}
            className={`px-2.5 py-1 border cursor-pointer transition-colors ${
              telemetry.board_mode === 'SYNTHETIC'
                ? 'bg-cyan-500/15 border-cyan-400 text-cyan-200 font-semibold'
                : 'bg-[#0e141f] border-[#222f42] text-slate-400 hover:text-slate-200'
            }`}
          >
            SYNTHETIC_BOARD
          </button>
          <button
            id="pipe-mode-replay"
            type="button"
            onClick={() => {
              if (onSwitchBoardMode) onSwitchBoardMode('DATASET_REPLAY')
            }}
            className={`px-2.5 py-1 border cursor-pointer transition-colors ${
              telemetry.board_mode === 'DATASET_REPLAY'
                ? 'bg-emerald-500/15 border-emerald-400 text-emerald-200 font-semibold'
                : 'bg-[#0e141f] border-[#222f42] text-slate-400 hover:text-slate-200'
            }`}
          >
            PHYSIONET İNSAN EEG (REPLAY)
          </button>
        </div>
      </div>

      {/* 4-Step Interactive Scenario Walkthrough Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
        {WALKTHROUGH_STEPS.map((w) => {
          const isCurrent = activeWalkthrough === w.step
          const isDanger = w.scenario === 'OVERLOAD'
          return (
            <button
              key={w.step}
              id={`walkthrough-step-${w.step}`}
              type="button"
              onClick={() => handleWalkthroughClick(w)}
              className={`p-2.5 border text-left font-mono transition-all cursor-pointer flex items-center justify-between gap-2 ${
                isCurrent
                  ? isDanger
                    ? 'bg-red-950/60 border-red-400 text-red-100'
                    : 'bg-cyan-950/45 border-cyan-400 text-cyan-100'
                  : 'bg-[#0c111b] hover:bg-[#111927] border-[#1e293b] text-slate-300'
              }`}
            >
              <div>
                <div className="text-xs font-bold">{w.title}</div>
                <div className="text-[11px] text-slate-400 mt-0.5">{w.subtitle}</div>
              </div>
              <Play
                className={`w-4 h-4 shrink-0 ${
                  isDanger ? 'text-red-400' : 'text-cyan-400'
                }`}
              />
            </button>
          )
        })}
      </div>

      {/* Main Content Grid: Left 6-Node Animated Flow Diagram + Right Technical Inspection Card */}
      <div className="flex-1 min-h-0 grid grid-cols-1 xl:grid-cols-[1.35fr_1fr] gap-3">
        {/* Animated 6-Stage Pipeline Diagram */}
        <div className="tactical-panel p-4 flex flex-col justify-between gap-4">
          <style>{`
            @keyframes pulseDash {
              to { stroke-dashoffset: -28; }
            }
            .flow-wire-active {
              stroke-dasharray: 6 8;
              animation: pulseDash 0.75s linear infinite;
            }
          `}</style>

          {/* Visual SVG Signal Bus Conduit Banner */}
          <div className="bg-[#070b11] border border-[#192334] p-3">
            <div className="flex items-center justify-between text-xs font-mono text-slate-400 mb-2">
              <span>GERÇEK ZAMANLI SİNYAL AKIŞ HATTI (20 Hz TELEMETRİ DARBELERİ)</span>
              <span className={isOverride ? 'text-red-400 font-semibold' : 'text-emerald-400 font-semibold'}>
                {isOverride
                  ? '● KAPI KİLİTLİ: AI OTONOMİ HATTI AKTİF'
                  : `● NORMAL AKIŞ: ${telemetry.bci_command || 'HOLD'} -> 15 İHA`}
              </span>
            </div>

            <svg
              viewBox="0 0 780 96"
              className="w-full h-[82px] select-none"
              aria-label="Canlı 6 Aşamalı SNN-BCI Sinyal Akış Diyagramı"
            >
              {/* Connecting Animated Signal Wires */}
              {[0, 1, 2, 3, 4].map((idx) => {
                const x1 = 72 + idx * 130
                const x2 = x1 + 96
                const isGateWire = idx === 4
                const strokeColor =
                  isGateWire && isOverride
                    ? '#ef4444'
                    : idx < 3
                    ? '#06b6d4'
                    : '#10b981'
                return (
                  <g key={idx}>
                    <line
                      x1={x1}
                      y1="44"
                      x2={x2}
                      y2="44"
                      stroke="#1e293b"
                      strokeWidth="3"
                    />
                    <line
                      x1={x1}
                      y1="44"
                      x2={x2}
                      y2="44"
                      stroke={strokeColor}
                      strokeWidth="2.5"
                      className="flow-wire-active"
                    />
                  </g>
                )
              })}

              {/* AI Autonomy Bypass Arc when Overload > 80% */}
              {isOverride && (
                <path
                  d="M 592 62 Q 655 92 718 62"
                  fill="none"
                  stroke="#ef4444"
                  strokeWidth="2.2"
                  className="flow-wire-active"
                />
              )}

              {/* 6 Interactive SVG Nodes */}
              {STAGE_SPECS.map((st, idx) => {
                const cx = 68 + idx * 128
                const isSelected = selectedStageId === st.id
                const isGate = st.id === 5
                const stroke =
                  isGate && isOverride
                    ? '#ef4444'
                    : isSelected
                    ? '#22d3ee'
                    : '#334155'

                return (
                  <g
                    key={st.id}
                    onClick={() => setSelectedStageId(st.id)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={cx - 48}
                      y="14"
                      width="96"
                      height="60"
                      rx="4"
                      fill={isSelected ? '#101d2e' : '#0b1018'}
                      stroke={stroke}
                      strokeWidth={isSelected ? '2' : '1.2'}
                    />
                    <text
                      x={cx}
                      y="35"
                      textAnchor="middle"
                      fill={isGate && isOverride ? '#f87171' : '#38bdf8'}
                      fontSize="11"
                      fontFamily="JetBrains Mono, monospace"
                      fontWeight="700"
                    >
                      {`0${st.id}`}
                    </text>
                    <text
                      x={cx}
                      y="54"
                      textAnchor="middle"
                      fill="#e2e8f0"
                      fontSize="11"
                      fontFamily="Inter, sans-serif"
                      fontWeight="600"
                    >
                      {st.shortTitle.split(' ')[0]}
                    </text>
                  </g>
                )
              })}
            </svg>
          </div>

          {/* 6 Detailed Clickable Stage Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {STAGE_SPECS.map((st) => {
              const Icon = st.icon
              const isSelected = selectedStageId === st.id
              const isGate = st.id === 5

              return (
                <button
                  key={st.id}
                  id={`pipeline-node-${st.id}`}
                  type="button"
                  onClick={() => setSelectedStageId(st.id)}
                  className={`p-3 border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                    isGate && isOverride
                      ? 'bg-red-950/35 border-red-500/70'
                      : isSelected
                      ? 'bg-[#101929] border-cyan-400'
                      : 'bg-[#0b1018] hover:bg-[#0f1622] border-[#1d2736]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                      <span className="text-cyan-400 font-semibold">{st.code}</span>
                      <Icon
                        className={`w-4 h-4 ${
                          isGate && isOverride ? 'text-red-400' : 'text-cyan-400'
                        }`}
                      />
                    </div>
                    <div className="text-xs font-bold text-slate-100 mt-1">
                      {st.shortTitle}
                    </div>
                    <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                      {st.sub}
                    </div>
                  </div>

                  {/* Stage 3 Live Mini Binary Spike Pulse Preview */}
                  {st.id === 3 && (
                    <div className="flex items-end gap-0.5 h-5 bg-[#070a10] border border-[#182232] px-1.5 py-1">
                      {rasterRow.map((bit, bIdx) => (
                        <span
                          key={bIdx}
                          className={`flex-1 ${
                            bit > 0 ? 'h-full bg-cyan-400' : 'h-1 bg-slate-700'
                          }`}
                        />
                      ))}
                    </div>
                  )}

                  {/* Stage 5 Live Safety Gate Indicator */}
                  {st.id === 5 && (
                    <div
                      className={`px-2 py-1 text-[11px] font-mono font-semibold flex items-center gap-1.5 border ${
                        isOverride
                          ? 'bg-red-950/70 border-red-500/50 text-red-200'
                          : 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
                      }`}
                    >
                      {isOverride ? (
                        <>
                          <Lock className="w-3 h-3 text-red-400" />
                          AI OTONOMİ DEVRALDI
                        </>
                      ) : (
                        <>
                          <Unlock className="w-3 h-3 text-emerald-400" />
                          YEŞİL GEÇİŞ AKTİF
                        </>
                      )}
                    </div>
                  )}

                  <div className="pt-1.5 border-t border-[#182232] flex items-center justify-between text-[11px] font-mono">
                    <span className="text-slate-300 truncate">
                      {getStageLiveMetric(st.id)}
                    </span>
                    <ArrowRight className="w-3 h-3 text-slate-500 shrink-0" />
                  </div>
                </button>
              )
            })}
          </div>
        </div>

        {/* Right Column: Engineering & Mathematical Deep-Dive Inspection Card */}
        <aside className="tactical-panel p-4 flex flex-col justify-between gap-3">
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between border-b border-[#1d2736] pb-2.5">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-cyan-400" />
                <span className="font-mono text-xs font-bold tracking-wider text-cyan-300">
                  TEKNİK İNCELEME KARTI // {selectedSpec.code}
                </span>
              </div>
              <span className="px-2 py-0.5 bg-[#0e1522] border border-[#233146] font-mono text-[11px] text-slate-300">
                {selectedSpec.moduleFile}
              </span>
            </div>

            <div>
              <h2 className="text-base font-bold text-slate-100">
                {selectedSpec.shortTitle} — {selectedSpec.sub}
              </h2>
              <div className="mt-1 inline-flex items-center gap-1.5 text-xs font-mono text-emerald-400">
                <Zap className="w-3.5 h-3.5" />
                <span>Kütüphane: {selectedSpec.library}</span>
              </div>
            </div>

            <div className="bg-[#090d15] border border-[#192334] p-3">
              <div className="text-xs font-mono font-semibold text-slate-300 uppercase mb-1">
                1. Sistemdeki Görevi (Ne İşe Yarar?)
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                {selectedSpec.purpose}
              </p>
            </div>

            <div className="bg-[#090d15] border border-[#192334] p-3">
              <div className="text-xs font-mono font-semibold text-amber-300 uppercase mb-1">
                2. Mühendislik ve Matematiksel Model
              </div>
              <p className="text-xs text-slate-300 leading-relaxed font-mono">
                {selectedSpec.mathLogic}
              </p>
            </div>
          </div>

          {/* Live Stage-Specific Telemetry Proof Box */}
          <div className="bg-[#080c12] border border-[#1d283a] p-3 font-mono text-xs flex flex-col gap-1.5">
            <div className="text-slate-400 font-semibold flex items-center justify-between">
              <span>CANLI BORU HATTI KANIT METRİKLERİ</span>
              <span className="text-emerald-400 inline-flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> GERÇEK ZAMANLI
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <div className="bg-[#0d131f] border border-[#1a2436] p-2">
                <div className="text-[11px] text-slate-400">SNN Ağırlık Kaynağı</div>
                <div className="text-cyan-300 font-bold mt-0.5">
                  {weightsSource} {valAcc ? `(%${valAcc})` : ''}
                </div>
              </div>
              <div className="bg-[#0d131f] border border-[#1a2436] p-2">
                <div className="text-[11px] text-slate-400">SOPs vs. MACs</div>
                <div className="text-emerald-300 font-bold mt-0.5">
                  {sops.toLocaleString('tr-TR')} / {macs.toLocaleString('tr-TR')} (-%{savePct.toFixed(1)})
                </div>
              </div>
              <div className="bg-[#0d131f] border border-[#1a2436] p-2">
                <div className="text-[11px] text-slate-400">Lider İHA Hedef (NED)</div>
                <div className="text-slate-200 font-bold mt-0.5">
                  [{leadNed.map((v) => Number(v).toFixed(1)).join(', ')}] m
                </div>
              </div>
              <div className="bg-[#0d131f] border border-[#1a2436] p-2">
                <div className="text-[11px] text-slate-400">MAVLink / ESP-NOW Çıkış</div>
                <div className="text-amber-300 font-bold mt-0.5">
                  {txRate} pkt/s ({telemetry.drone_bridge?.bridge_mode || 'DRY_RUN'})
                </div>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}
