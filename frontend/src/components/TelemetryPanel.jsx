import React, { useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  BatteryCharging,
  BrainCircuit,
  Lock,
  Navigation,
  Radio,
  Terminal,
  Unlock,
} from 'lucide-react'

const FORMATION_META = {
  SEARCH: {
    title: 'SEARCH',
    desc: 'Geniş Saha Keşif ve Tarama',
    colorClass: 'text-cyan-300 border-cyan-500/40 bg-cyan-500/10',
  },
  GATHER: {
    title: 'GATHER',
    desc: 'Merkez V-Kolu Yörünge Toplanma',
    colorClass: 'text-amber-300 border-amber-500/40 bg-amber-500/10',
  },
  RTL: {
    title: 'RTL',
    desc: 'Üsse Otonom İniş Prosedürü',
    colorClass: 'text-emerald-300 border-emerald-500/40 bg-emerald-500/10',
  },
  HOLD: {
    title: 'HOLD',
    desc: 'İrtifa ve Konum Sabitleme',
    colorClass: 'text-sky-300 border-sky-500/40 bg-sky-500/10',
  },
  AI_AUTONOMY_OVERRIDE: {
    title: 'AI OTONOMİ',
    desc: 'Yüksek İrtifa Güvenli Savunma Çemberi',
    colorClass: 'text-red-200 border-red-500/60 bg-red-950/70',
  },
}

const LOG_LEVEL_STYLE = {
  CRITICAL: 'text-red-400 border-red-500/40 bg-red-950/30',
  WARNING: 'text-amber-400 border-amber-500/40 bg-amber-950/20',
  COMMAND: 'text-cyan-300 border-cyan-500/30 bg-cyan-950/20',
  SUCCESS: 'text-emerald-400 border-emerald-500/30 bg-emerald-950/20',
  INFO: 'text-slate-300 border-slate-700/60 bg-slate-900/40',
}

export default function TelemetryPanel({
  cognitiveLoad = 22.0,
  swarmCommand = 'HOLD',
  bciCommand = 'HOLD',
  confidence = 0.94,
  commandProbs = {},
  aiOverride = false,
  bciLocked = false,
  modelInfo = {},
  energyMetrics = {},
  droneBridge = {},
  mavlinkFrames = [],
  missionLogs = [],
}) {
  const [activeLogTab, setActiveLogTab] = useState('MAVLINK') // 'MAVLINK' | 'MISSION'
  const logEndRef = useRef(null)

  useEffect(() => {
    if (logEndRef.current) {
      logEndRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' })
    }
  }, [missionLogs.length, mavlinkFrames.length, activeLogTab])

  const loadNum = Number(cognitiveLoad || 0)
  const isCaution = loadNum >= 60 && loadNum <= 80
  const isOverload = loadNum > 80 || aiOverride

  const formation = FORMATION_META[swarmCommand] || FORMATION_META.HOLD
  const sops = Number(energyMetrics?.sops || 0)
  const macs = Number(energyMetrics?.macs || 26496)
  const snnNj = Number(energyMetrics?.snn_energy_nj || 0)
  const annNj = Number(energyMetrics?.ann_energy_nj || 121.88)
  const savingPct = Number(energyMetrics?.energy_saving_pct || 95.0)
  const sparsityPct = Number(energyMetrics?.sparsity_pct || 82.0)
  const sopsRatioPct = Math.min(100, Math.max(2, (sops / Math.max(macs, 1)) * 100))

  const txRate = Number(droneBridge?.tx_pkt_per_sec || 300)
  const bridgeMode = droneBridge?.bridge_mode || 'DRY_RUN'
  const weightsLoaded = Boolean(modelInfo?.weights_loaded)
  const valAcc = modelInfo?.val_accuracy_pct

  return (
    <aside
      aria-label="Bilişsel Yük, Sürü Telemetrisi, Enerji ve MAVLink TX Akışı"
      className="h-full flex flex-col gap-2 min-h-0"
    >
      {/* 1. Cognitive Workload & Overload Threshold Gauge */}
      <div className="tactical-panel p-2.5 flex flex-col gap-1.5">
        <div className="flex items-center justify-between border-b border-[#1b2432] pb-1">
          <div className="flex items-center gap-1.5">
            <BrainCircuit
              className={`w-3.5 h-3.5 ${
                isOverload
                  ? 'text-red-400'
                  : isCaution
                  ? 'text-amber-400'
                  : 'text-cyan-400'
              }`}
            />
            <span className="text-[11px] font-mono font-semibold tracking-wider text-slate-200">
              OPERATÖR BİLİŞSEL YÜKÜ
            </span>
          </div>
          <span
            className={`px-1.5 py-0.5 text-[9px] font-mono font-semibold border ${
              isOverload
                ? 'text-red-300 border-red-500/60 bg-red-950/70'
                : isCaution
                ? 'text-amber-300 border-amber-500/40 bg-amber-950/40'
                : 'text-emerald-300 border-emerald-500/30 bg-emerald-950/30'
            }`}
          >
            {isOverload ? 'AŞIRI YÜK (>%80)' : isCaution ? 'YÜKSEK DİKKAT' : 'NOMİNAL'}
          </span>
        </div>

        <div className="flex items-baseline justify-between font-mono">
          <div className="flex items-baseline gap-1.5">
            <span
              className={`text-xl font-bold tracking-tight ${
                isOverload
                  ? 'text-red-400'
                  : isCaution
                  ? 'text-amber-400'
                  : 'text-slate-100'
              }`}
            >
              %{loadNum.toFixed(1)}
            </span>
            <span className="text-[9px] text-slate-500">Fp1·Fp2·F3·F4·Pz</span>
          </div>
          <span className="text-[10px] text-slate-400">
            EŞİK: <strong className="text-red-400">%80.0</strong>
          </span>
        </div>

        <div className="relative w-full h-2.5 bg-[#080c12] border border-[#1d2736] overflow-hidden">
          <div
            className={`h-full transition-all duration-150 ${
              isOverload
                ? 'bg-red-500'
                : isCaution
                ? 'bg-amber-400'
                : 'bg-cyan-500'
            }`}
            style={{ width: `${Math.min(100, Math.max(0, loadNum))}%` }}
          />
          <div
            className="absolute top-0 bottom-0 w-[2px] bg-red-400"
            style={{ left: '80%' }}
            title="%80 Otonomi Devir Eşiği"
          />
        </div>
      </div>

      {/* 2. Active Swarm Formation & PhysioNet SNN Confidence */}
      <div className="tactical-panel p-2.5 flex flex-col gap-1.5">
        <div className="flex items-center justify-between border-b border-[#1b2432] pb-1">
          <div className="flex items-center gap-1.5">
            <Navigation className="w-3.5 h-3.5 text-cyan-400" />
            <span className="text-[11px] font-mono font-semibold tracking-wider text-slate-200">
              AKTİF SÜRÜ KOMUTASI
            </span>
          </div>
          <span
            className={`inline-flex items-center gap-1 text-[9px] font-mono px-1.5 py-0.5 border ${
              bciLocked
                ? 'text-red-300 border-red-500/50 bg-red-950/50'
                : 'text-cyan-300 border-cyan-500/30 bg-cyan-950/30'
            }`}
          >
            {bciLocked ? (
              <>
                <Lock className="w-2.5 h-2.5" /> BCI KİLİTLİ
              </>
            ) : (
              <>
                <Unlock className="w-2.5 h-2.5" /> BCI AKTİF
              </>
            )}
          </span>
        </div>

        <div className={`border px-2.5 py-1.5 flex items-center justify-between ${formation.colorClass}`}>
          <div>
            <div className="text-sm font-mono font-bold tracking-wider">
              {formation.title}
            </div>
            <div className="text-[10px] opacity-85">{formation.desc}</div>
          </div>
          <div className="text-right font-mono">
            <div className="text-[9px] uppercase opacity-75">SNN GÜVEN</div>
            <div className="text-base font-bold">
              %{(Number(confidence) * 100).toFixed(0)}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between text-[9px] font-mono text-slate-400 px-0.5">
          <span>MODEL AĞIRLIĞI:</span>
          <span className="text-emerald-400 font-semibold">
            {weightsLoaded
              ? `PHYSIONET EEGBCI (${valAcc ? `%${valAcc}` : 'AKTİF'})`
              : 'ANALİTİK LIF'}
          </span>
        </div>

        <div className="grid grid-cols-4 gap-1">
          {['SEARCH', 'GATHER', 'RTL', 'HOLD'].map((cmd) => {
            const p = Number(
              commandProbs?.[cmd] ?? (cmd === bciCommand ? confidence : 0.04)
            )
            const isDecoded = cmd === bciCommand
            return (
              <div
                key={cmd}
                className={`bg-[#090d14] border px-1.5 py-1 font-mono ${
                  isDecoded && !aiOverride
                    ? 'border-cyan-500/50 text-cyan-300'
                    : 'border-[#1a2332] text-slate-400'
                }`}
              >
                <div className="flex items-center justify-between text-[9px]">
                  <span>{cmd}</span>
                  <span>{Math.round(p * 100)}%</span>
                </div>
                <div className="mt-0.5 h-1 bg-[#131b28] overflow-hidden">
                  <div
                    className={`h-full transition-all duration-150 ${
                      isDecoded && !aiOverride ? 'bg-cyan-400' : 'bg-slate-600'
                    }`}
                    style={{ width: `${Math.min(100, Math.round(p * 100))}%` }}
                  />
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* 3. Neuromorphic Energy Efficiency Card (SOPs vs. MACs) */}
      <div className="tactical-panel p-2.5 flex flex-col gap-1.5">
        <div className="flex items-center justify-between border-b border-[#1b2432] pb-1">
          <div className="flex items-center gap-1.5">
            <BatteryCharging className="w-3.5 h-3.5 text-emerald-400" />
            <span className="text-[11px] font-mono font-semibold tracking-wider text-slate-200">
              SNN vs. ANN ENERJİ
            </span>
          </div>
          <span className="px-1.5 py-0.5 text-[9px] font-mono font-bold text-emerald-300 bg-emerald-500/12 border border-emerald-500/40">
            -%{savingPct.toFixed(1)} TASARRUF
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5 font-mono">
          <div className="bg-[#090d14] border border-[#1a2332] px-2 py-1.5">
            <div className="text-[9px] text-cyan-400">SNN (SOPs)</div>
            <div className="text-xs font-bold text-slate-100 mt-0.5">
              {sops.toLocaleString('tr-TR')} SOP · {snnNj.toFixed(1)} nJ
            </div>
          </div>
          <div className="bg-[#090d14] border border-[#1a2332] px-2 py-1.5">
            <div className="text-[9px] text-slate-400">Klasik ANN (MACs)</div>
            <div className="text-xs font-bold text-slate-300 mt-0.5">
              {macs.toLocaleString('tr-TR')} MAC · {annNj.toFixed(0)} nJ
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between text-[9px] font-mono text-slate-400">
          <span>AKTİF OPERASYON ORANI</span>
          <span className="text-cyan-300">SEYREKLİK: %{sparsityPct.toFixed(1)}</span>
        </div>
        <div className="w-full h-1 bg-[#151e2c] overflow-hidden border border-[#1e293b]">
          <div
            className="h-full bg-emerald-400 transition-all duration-200"
            style={{ width: `${sopsRatioPct.toFixed(1)}%` }}
          />
        </div>
      </div>

      {/* 4. Tabbed Console: Live MAVLink v2 / ESP-NOW TX Stream & Mission Events */}
      <div className="tactical-panel p-2.5 flex-1 min-h-[135px] flex flex-col gap-1.5 overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#1b2432] pb-1.5 shrink-0 gap-1">
          <div className="flex items-center gap-1 font-mono text-[10px]">
            <button
              id="tab-mavlink-tx"
              type="button"
              onClick={() => setActiveLogTab('MAVLINK')}
              className={`px-2 py-0.5 border cursor-pointer flex items-center gap-1 transition-colors ${
                activeLogTab === 'MAVLINK'
                  ? 'bg-cyan-500/15 border-cyan-500/50 text-cyan-200 font-semibold'
                  : 'bg-[#0c111b] border-[#1d2736] text-slate-400 hover:text-slate-200'
              }`}
            >
              <Radio className="w-3 h-3 text-cyan-400" />
              MAVLink TX Stream
            </button>
            <button
              id="tab-mission-logs"
              type="button"
              onClick={() => setActiveLogTab('MISSION')}
              className={`px-2 py-0.5 border cursor-pointer flex items-center gap-1 transition-colors ${
                activeLogTab === 'MISSION'
                  ? 'bg-cyan-500/15 border-cyan-500/50 text-cyan-200 font-semibold'
                  : 'bg-[#0c111b] border-[#1d2736] text-slate-400 hover:text-slate-200'
              }`}
            >
              <Terminal className="w-3 h-3 text-slate-400" />
              GÖREV ({missionLogs.length})
            </button>
          </div>

          <span className="text-[9px] font-mono text-emerald-400">
            {activeLogTab === 'MAVLINK' ? `${bridgeMode} · ${txRate}/s` : 'CANLI'}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto pr-1 flex flex-col gap-1 font-mono text-[9.5px]">
          {activeLogTab === 'MAVLINK' ? (
            mavlinkFrames.length === 0 ? (
              <div className="text-slate-500 py-3 text-center">
                MAVLink v2 / ESP-NOW paket akışı başlatılıyor...
              </div>
            ) : (
              mavlinkFrames.map((frm) => {
                const isCmdLong = frm.msg_type?.includes('COMMAND_LONG')
                return (
                  <div
                    key={frm.seq}
                    className={`border px-2 py-1 leading-tight ${
                      isCmdLong
                        ? 'border-amber-500/45 bg-amber-950/20 text-amber-200'
                        : 'border-[#192334] bg-[#080c13] text-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[9px]">
                      <span className="text-cyan-400 font-semibold">
                        {frm.target} · {frm.msg_type}
                      </span>
                      <span className="text-slate-500">#{frm.seq}</span>
                    </div>
                    <div className="text-slate-200 mt-0.5">{frm.summary}</div>
                    <div className="text-[8.5px] text-emerald-400/90 truncate mt-0.5">
                      HEX: {frm.hex}
                    </div>
                  </div>
                )
              })
            )
          ) : missionLogs.length === 0 ? (
            <div className="text-slate-500 py-3 text-center">
              Telemetri akışı bekleniyor...
            </div>
          ) : (
            missionLogs.map((entry) => {
              const badgeClass =
                LOG_LEVEL_STYLE[entry.level] || LOG_LEVEL_STYLE.INFO
              return (
                <div
                  key={entry.id}
                  className={`border px-2 py-1 leading-snug flex items-start gap-1.5 ${badgeClass}`}
                >
                  <span className="text-[9px] text-slate-500 shrink-0 mt-0.5">
                    [{entry.time}]
                  </span>
                  {entry.level === 'CRITICAL' && (
                    <AlertTriangle className="w-3 h-3 text-red-400 shrink-0 mt-0.5" />
                  )}
                  <span className="break-words">{entry.message}</span>
                </div>
              )
            })
          )}
          <div ref={logEndRef} />
        </div>
      </div>
    </aside>
  )
}
