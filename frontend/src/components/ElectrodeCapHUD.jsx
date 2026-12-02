import React from 'react'
import { CheckCircle2, Cpu, Play, Sliders } from 'lucide-react'

const CORTICAL_NODES = [
  { id: 'Fp1', pin: 'N4P', x: 76, y: 40, wireY: 54, color: '#f59e0b', role: 'COG' },
  { id: 'Fp2', pin: 'N5P', x: 118, y: 40, wireY: 66, color: '#f59e0b', role: 'COG' },
  { id: 'F3', pin: 'N6P', x: 66, y: 68, wireY: 78, color: '#fbbf24', role: 'COG' },
  { id: 'F4', pin: 'N7P', x: 128, y: 68, wireY: 90, color: '#fbbf24', role: 'COG' },
  { id: 'C3', pin: 'N1P', x: 58, y: 100, wireY: 18, color: '#06b6d4', role: 'MOTOR' },
  { id: 'Cz', pin: 'N2P', x: 97, y: 100, wireY: 30, color: '#22d3ee', role: 'MOTOR' },
  { id: 'C4', pin: 'N3P', x: 136, y: 100, wireY: 42, color: '#06b6d4', role: 'MOTOR' },
  { id: 'Pz', pin: 'N8P', x: 97, y: 138, wireY: 102, color: '#38bdf8', role: 'COG' },
]

const STATUS_COLORS = {
  GOOD: '#10b981',
  FAIR: '#f59e0b',
  NO_CONTACT: '#ef4444',
}

export default function ElectrodeCapHUD({
  boardLabel = 'BRAINFLOW: SYNTHETIC_BOARD',
  samplingRate = 250,
  contactQuality = {},
  channelRms = [],
  cognitiveLoad = 22.0,
  calibration = {},
  onStartCalibration,
  onToggleElectrodeFault,
}) {
  const isCalibrating = Boolean(calibration?.is_calibrating)
  const isCalibrated = Boolean(calibration?.is_calibrated)
  const elapsedSec = Number(calibration?.elapsed_sec || 0)
  const progressPct = Number(calibration?.progress_pct || 0)

  const chIndexMap = {
    C3: 0,
    Cz: 1,
    C4: 2,
    Fp1: 3,
    Fp2: 4,
    F3: 5,
    F4: 6,
    Pz: 7,
  }

  const frontalGlow = Math.min(0.62, Math.max(0.08, Number(cognitiveLoad) / 145))
  const c3Power = Math.min(0.65, Number(channelRms[0] || 14) / 36)
  const c4Power = Math.min(0.65, Number(channelRms[2] || 14) / 36)

  return (
    <section
      aria-label="OpenBCI Cyton 8-Kanal Donanım ve Kortikal Aktivasyon Haritası"
      className="bg-[#090e17]/90 backdrop-blur-md border border-[#1d2a3f] p-3 flex flex-col gap-2"
    >
      <div className="flex items-center justify-between gap-2 border-b border-[#192436] pb-1.5">
        <div className="flex items-center gap-1.5">
          <Cpu className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span className="text-[11px] font-mono font-bold tracking-wider text-slate-100">
            OPENBCI CYTON &amp; KORTEKS HARİTASI
          </span>
        </div>
        <span className="px-1.5 py-0.5 text-[9px] font-mono text-cyan-300 bg-cyan-950/50 border border-cyan-500/40">
          {samplingRate} Hz · ADS1299
        </span>
      </div>

      {/* Visual Hardware Diagram: Cortical Brain Lobes <-> Wire Harness <-> OpenBCI Cyton PCB */}
      <div className="bg-[#060a11] border border-[#162133] p-1.5">
        <svg
          viewBox="0 0 330 176"
          className="w-full h-[158px] select-none"
          role="img"
          aria-label="OpenBCI Cyton PCB ve 3D Korteks Bağlantı Şeması"
        >
          <defs>
            <radialGradient id="frontalHeat" cx="50%" cy="30%" r="55%">
              <stop
                offset="0%"
                stopColor={cognitiveLoad > 80 ? '#ef4444' : '#f59e0b'}
                stopOpacity={frontalGlow}
              />
              <stop offset="100%" stopColor="#060a11" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="c3Heat" cx="30%" cy="55%" r="40%">
              <stop offset="0%" stopColor="#06b6d4" stopOpacity={c3Power} />
              <stop offset="100%" stopColor="#060a11" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="c4Heat" cx="70%" cy="55%" r="40%">
              <stop offset="0%" stopColor="#22d3ee" stopOpacity={c4Power} />
              <stop offset="100%" stopColor="#060a11" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* --- LEFT: ULTRACORTEX HEAD & DUAL CEREBRAL HEMISPHERES --- */}
          <path d="M 88 20 L 97 7 L 106 20" fill="#0d1522" stroke="#475569" strokeWidth="1.4" />
          <ellipse cx="97" cy="94" rx="68" ry="70" fill="#0b121e" stroke="#334155" strokeWidth="1.6" />

          {/* Left & Right Brain Hemisphere Gyri Contours */}
          <path
            d="M 95 30 C 56 32, 38 62, 40 98 C 42 132, 64 154, 95 154 Z"
            fill="#101929"
            stroke="#27364d"
            strokeWidth="1.2"
          />
          <path
            d="M 99 30 C 138 32, 156 62, 154 98 C 152 132, 130 154, 99 154 Z"
            fill="#101929"
            stroke="#27364d"
            strokeWidth="1.2"
          />
          {/* Sulcus folds */}
          <path
            d="M 50 76 Q 72 70 94 78 M 46 102 Q 72 96 94 102 M 100 78 Q 122 70 144 76 M 100 102 Q 122 96 148 102"
            fill="none"
            stroke="#1e2d42"
            strokeWidth="1"
          />

          {/* Live Cortical Dipole Heatmaps */}
          <ellipse cx="97" cy="56" rx="54" ry="34" fill="url(#frontalHeat)" />
          <circle cx="62" cy="100" r="32" fill="url(#c3Heat)" />
          <circle cx="132" cy="100" r="32" fill="url(#c4Heat)" />

          {/* Ear Reference Clips (SRB2 & BIAS) */}
          <rect x="21" y="86" width="7" height="18" rx="2" fill="#1e293b" stroke="#64748b" />
          <rect x="166" y="86" width="7" height="18" rx="2" fill="#1e293b" stroke="#64748b" />

          {/* --- RIGHT: OCTAGONAL OPENBCI CYTON 8-CH HARDWARE BOARD --- */}
          <polygon
            points="226,14 308,14 320,26 320,150 308,162 226,162 214,150 214,26"
            fill="#0e1726"
            stroke="#38bdf8"
            strokeWidth="1.4"
          />
          {/* Mounting Holes */}
          <circle cx="224" cy="24" r="2.5" fill="#060a11" stroke="#475569" />
          <circle cx="310" cy="24" r="2.5" fill="#060a11" stroke="#475569" />
          <circle cx="224" cy="152" r="2.5" fill="#060a11" stroke="#475569" />
          <circle cx="310" cy="152" r="2.5" fill="#060a11" stroke="#475569" />

          {/* Cyton Board Silkscreen & ICs */}
          <text x="268" y="28" textAnchor="middle" fill="#e2e8f0" fontSize="7.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
            OpenBCI CYTON
          </text>
          {/* ADS1299 24-Bit Analog Front End IC */}
          <rect x="246" y="42" width="44" height="34" rx="2" fill="#070b12" stroke="#475569" strokeWidth="1.1" />
          <text x="268" y="57" textAnchor="middle" fill="#22d3ee" fontSize="7" fontFamily="JetBrains Mono, monospace" fontWeight="700">
            ADS1299
          </text>
          <text x="268" y="67" textAnchor="middle" fill="#94a3b8" fontSize="5.8" fontFamily="JetBrains Mono, monospace">
            24-BIT EEG
          </text>

          {/* PIC32MX250 MCU & RFduino BLE/2.4GHz Radio */}
          <rect x="248" y="84" width="40" height="26" rx="2" fill="#070b12" stroke="#334155" />
          <text x="268" y="99" textAnchor="middle" fill="#cbd5e1" fontSize="6.5" fontFamily="JetBrains Mono, monospace">
            PIC32 MCU
          </text>
          <rect x="246" y="118" width="44" height="22" rx="2" fill="#0c192c" stroke="#0284c7" />
          <text x="268" y="132" textAnchor="middle" fill="#38bdf8" fontSize="6.2" fontFamily="JetBrains Mono, monospace">
            RFDuino RF
          </text>

          {/* Physical Ribbon Wires & N1P..N8P Gold Header Pins */}
          {CORTICAL_NODES.map((node) => {
            const st = contactQuality[node.id] || 'GOOD'
            const stCol = STATUS_COLORS[st] || STATUS_COLORS.GOOD
            const isMotor = node.role === 'MOTOR'
            const pinY = 26 + node.wireY * 1.05
            const rmsVal = Number(channelRms[chIndexMap[node.id]] || 12)

            return (
              <g
                key={node.id}
                onClick={() => {
                  if (onToggleElectrodeFault) onToggleElectrodeFault(node.id)
                }}
                className="cursor-pointer"
              >
                <title>{`${node.id} <-> Cyton ${node.pin} (${rmsVal.toFixed(1)} µV · ${st})`}</title>
                {/* Physical Lead Wire from Scalp Electrode to Cyton Pin Header */}
                <path
                  d={`M ${node.x} ${node.y} C 172 ${node.y}, 182 ${pinY}, 216 ${pinY}`}
                  fill="none"
                  stroke={st === 'GOOD' ? (isMotor ? '#06b6d4' : '#f59e0b') : stCol}
                  strokeOpacity={st === 'GOOD' ? '0.45' : '0.85'}
                  strokeWidth={isMotor ? '1.35' : '1.0'}
                />

                {/* Gold Pin Header on Cyton PCB */}
                <rect
                  x="216"
                  y={pinY - 3}
                  width="6"
                  height="6"
                  fill="#eab308"
                  stroke="#713f12"
                  strokeWidth="0.6"
                />
                <text
                  x="225"
                  y={pinY + 2}
                  fill="#94a3b8"
                  fontSize="5.8"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {node.pin}
                </text>

                {/* Cortical Active Dry-Comb Electrode Cup */}
                <circle
                  cx={node.x}
                  cy={node.y}
                  r="10.5"
                  fill="#080d16"
                  stroke={stCol}
                  strokeWidth="1.9"
                />
                <circle
                  cx={node.x}
                  cy={node.y}
                  r="3.2"
                  fill={isMotor ? '#22d3ee' : '#fbbf24'}
                  fillOpacity="0.35"
                />
                <text
                  x={node.x}
                  y={node.y + 3}
                  textAnchor="middle"
                  fill="#f1f5f9"
                  fontSize="7.4"
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="700"
                >
                  {node.id}
                </text>
              </g>
            )
          })}
        </svg>
      </div>

      {/* Compact Hardware Calibration Strip */}
      <div className="flex items-center justify-between gap-2 bg-[#070b12] border border-[#182334] px-2.5 py-1.5 font-mono text-[10px]">
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between text-slate-300">
            <span className="inline-flex items-center gap-1 truncate">
              <Sliders className="w-3 h-3 text-cyan-400 shrink-0" />
              {boardLabel}
            </span>
            {isCalibrating ? (
              <span className="text-amber-400 font-bold">{elapsedSec.toFixed(0)}/30s</span>
            ) : isCalibrated ? (
              <span className="text-emerald-400 inline-flex items-center gap-0.5">
                <CheckCircle2 className="w-3 h-3" /> KİLİTLİ
              </span>
            ) : null}
          </div>
          <div className="w-full h-1 bg-[#131c2b] mt-1 overflow-hidden">
            <div
              className="h-full bg-cyan-400 transition-all duration-150"
              style={{ width: `${isCalibrated ? 100 : progressPct}%` }}
            />
          </div>
        </div>

        <button
          id="start-calibration-btn"
          type="button"
          disabled={isCalibrating}
          onClick={onStartCalibration}
          className="shrink-0 px-2 py-1 bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/45 text-cyan-200 font-mono text-[10px] font-semibold cursor-pointer flex items-center gap-1"
        >
          <Play className="w-2.5 h-2.5" />
          {isCalibrating ? 'ÖLÇÜLÜYOR' : 'KALİBRE'}
        </button>
      </div>
    </section>
  )
}
