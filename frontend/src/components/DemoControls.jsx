import React from 'react'
import {
  Compass,
  Cpu,
  Flame,
  Home,
  Orbit,
  PauseCircle,
  Sparkles,
} from 'lucide-react'

const SCENARIO_BUTTONS = [
  {
    id: 'AUTO',
    label: 'AUTO DÖNGÜ',
    sub: 'Canlı EEG Akışı',
    icon: Sparkles,
    tone: 'cyan',
  },
  {
    id: 'SEARCH',
    label: 'SEARCH',
    sub: 'C3 ERD · Tarama',
    icon: Compass,
    tone: 'cyan',
  },
  {
    id: 'GATHER',
    label: 'GATHER',
    sub: 'C4 ERD · Toplanma',
    icon: Orbit,
    tone: 'amber',
  },
  {
    id: 'RTL',
    label: 'RTL (ÜS)',
    sub: 'Cz ERS · İniş',
    icon: Home,
    tone: 'emerald',
  },
  {
    id: 'HOLD',
    label: 'HOLD',
    sub: 'Dinlenme Dengesi',
    icon: PauseCircle,
    tone: 'slate',
  },
  {
    id: 'OVERLOAD',
    label: 'OVERLOAD (>%80)',
    sub: 'Stres -> AI Devri',
    icon: Flame,
    tone: 'red',
  },
]

export default function DemoControls({
  activeScenario = 'AUTO',
  effectiveIntent = 'HOLD',
  boardMode = 'SYNTHETIC',
  isCalibrating = false,
  onSelectScenario,
}) {
  const isCyton = boardMode === 'CYTON'

  return (
    <div
      aria-label="Jüri Sunumu Beyin Durumu Enjeksiyon Kontrol Çubuğu"
      className="tactical-panel px-3 py-2 flex flex-wrap items-center justify-between gap-2"
    >
      <div className="flex items-center gap-2">
        <Cpu className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
        <div className="font-mono">
          <div className="text-[10px] font-semibold tracking-wider text-slate-200 uppercase">
            JÜRİ DEMO & NÖRAL SENARYO ENJEKTÖRÜ
          </div>
          <div className="text-[9px] text-slate-400">
            {isCyton
              ? 'Gerçek OpenBCI Cyton aktif — sinyal doğrudan operatörden okunuyor'
              : isCalibrating
              ? '30sn Kalibrasyon aktif — dinlenme EEG kaydı alınıyor'
              : `Aktif Senaryo: ${activeScenario}${
                  activeScenario === 'AUTO' ? ` (${effectiveIntent})` : ''
                }`}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {SCENARIO_BUTTONS.map((btn) => {
          const Icon = btn.icon
          const isSelected = activeScenario === btn.id
          const isDanger = btn.tone === 'red'

          let btnClasses =
            'bg-[#0e141f] hover:bg-[#151e2e] text-slate-300 border-[#222f42]'
          if (isSelected && isDanger) {
            btnClasses =
              'bg-red-950/90 text-red-200 border-red-500 font-semibold'
          } else if (isSelected) {
            btnClasses =
              'bg-cyan-500/15 text-cyan-200 border-cyan-400/70 font-semibold'
          } else if (isDanger) {
            btnClasses =
              'bg-red-950/35 hover:bg-red-900/50 text-red-300 border-red-500/45'
          }

          return (
            <button
              key={btn.id}
              id={`scenario-btn-${btn.id.toLowerCase()}`}
              type="button"
              disabled={isCyton}
              onClick={() => onSelectScenario && onSelectScenario(btn.id)}
              className={`px-2.5 py-1.5 border transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed flex items-center gap-1.5 font-mono text-left ${btnClasses}`}
            >
              <Icon
                className={`w-3.5 h-3.5 shrink-0 ${
                  isDanger
                    ? 'text-red-400'
                    : isSelected
                    ? 'text-cyan-300'
                    : 'text-slate-400'
                }`}
              />
              <div>
                <div className="text-[10px] leading-none">{btn.label}</div>
                <div className="text-[8px] text-slate-400 leading-none mt-1">
                  {btn.sub}
                </div>
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}
