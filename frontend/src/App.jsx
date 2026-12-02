import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  Activity,
  Database,
  Eye,
  EyeOff,
  GitBranch,
  Globe,
  LayoutDashboard,
  ShieldAlert,
  Wifi,
  WifiOff,
  Wrench,
} from 'lucide-react'
import SwarmScene from './components/SwarmScene'
import ElectrodeCapHUD from './components/ElectrodeCapHUD'
import BrainHUD from './components/BrainHUD'
import TelemetryPanel from './components/TelemetryPanel'
import DemoControls from './components/DemoControls'
import PipelineVisualizer from './components/PipelineVisualizer'
import DroneLab from './components/DroneLab'
import PlatformWebsite from './components/PlatformWebsite'

function buildCandidateWsUrls() {
  if (import.meta.env.VITE_WS_URL) {
    return [import.meta.env.VITE_WS_URL]
  }
  const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  const sameOriginUrl = `${wsProto}//${window.location.host}/ws`
  const directLocalUrl = 'ws://localhost:8000/ws'
  return [sameOriginUrl, directLocalUrl]
}

export default function App() {
  const wsRef = useRef(null)
  const reconnectTimerRef = useRef(null)
  const urlIndexRef = useRef(0)

  const [wsConnected, setWsConnected] = useState(false)
  const [activeView, setActiveView] = useState('WEBSITE') // 'WEBSITE' | 'COCKPIT' | 'DRONE_LAB' | 'PIPELINE'
  const [hudExpanded, setHudExpanded] = useState(true)
  const [packetSeq, setPacketSeq] = useState(0)
  const [packetRate, setPacketRate] = useState(0)

  const [telemetry, setTelemetry] = useState({
    board_mode: 'SYNTHETIC',
    board_label: 'BRAINFLOW: SYNTHETIC_BOARD',
    serial_port: 'COM3',
    sampling_rate: 250,
    eeg_filtered: null,
    channel_rms_uv: [14, 14, 14, 10, 10, 10, 10, 10],
    contact_quality: {
      C3: 'GOOD',
      Cz: 'GOOD',
      C4: 'GOOD',
      Fp1: 'GOOD',
      Fp2: 'GOOD',
      F3: 'GOOD',
      F4: 'GOOD',
      Pz: 'GOOD',
    },
    calibration: {
      is_calibrating: false,
      is_calibrated: false,
      elapsed_sec: 0,
      total_sec: 30,
      progress_pct: 0,
    },
    spike_raster: null,
    bci_command: 'HOLD',
    swarm_command: 'HOLD',
    ai_autonomy_override: false,
    confidence: 0.95,
    command_probs: { SEARCH: 0.04, GATHER: 0.04, RTL: 0.04, HOLD: 0.88 },
    cognitive_load: 20.0,
    active_scenario: 'AUTO',
    effective_intent: 'HOLD',
    model_info: {
      weights_source: 'PHYSIONET_EEGBCI',
      weights_loaded: true,
      val_accuracy_pct: 94.3,
      firing_rate_hz: 3.6,
    },
    energy_metrics: {
      sops: 2420,
      macs: 26496,
      snn_energy_nj: 2.18,
      ann_energy_nj: 121.88,
      sparsity_pct: 84.5,
      energy_saving_pct: 98.2,
      firing_rate_hz: 3.6,
    },
    drone_bridge: {
      bridge_mode: 'DRY_RUN',
      tx_pkt_per_sec: 300,
      lead_target_ned: [12.0, -6.5, -12.5],
      mesh_summary: {
        active_links: 19,
        avg_rssi_dbm: -58.2,
        mesh_latency_ms: 3.4,
      },
    },
    swarm_status: {
      drone_count: 15,
      formation: 'HOLD',
      bci_locked: false,
    },
  })

  const [missionLogs, setMissionLogs] = useState([])
  const [mavlinkFrames, setMavlinkFrames] = useState([])
  const packetCountWindowRef = useRef(0)

  useEffect(() => {
    const timer = window.setInterval(() => {
      setPacketRate(packetCountWindowRef.current)
      packetCountWindowRef.current = 0
    }, 1000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    let unmounted = false
    const urls = buildCandidateWsUrls()

    const connect = () => {
      if (unmounted) return
      const targetUrl = urls[urlIndexRef.current % urls.length]

      try {
        const ws = new WebSocket(targetUrl)
        wsRef.current = ws

        ws.onopen = () => {
          if (unmounted) return
          setWsConnected(true)
        }

        ws.onmessage = (evt) => {
          if (unmounted) return
          try {
            const data = JSON.parse(evt.data)

            if (data.type === 'INIT_LOGS') {
              if (Array.isArray(data.events)) {
                setMissionLogs(data.events.slice(-40))
              }
              if (Array.isArray(data.mavlink_frames)) {
                setMavlinkFrames(data.mavlink_frames.slice(-24))
              }
              return
            }

            if (data.type === 'EVENT_BATCH' && Array.isArray(data.events)) {
              setMissionLogs((prev) => {
                const existingIds = new Set(prev.map((e) => e.id))
                const fresh = data.events.filter((e) => !existingIds.has(e.id))
                return [...prev, ...fresh].slice(-45)
              })
              return
            }

            if (data.swarm_command) {
              packetCountWindowRef.current += 1
              setTelemetry((prev) => ({ ...prev, ...data }))
              setPacketSeq((s) => s + 1)

              if (Array.isArray(data.events) && data.events.length > 0) {
                setMissionLogs((prev) => {
                  const existingIds = new Set(prev.map((e) => e.id))
                  const fresh = data.events.filter((e) => !existingIds.has(e.id))
                  return [...prev, ...fresh].slice(-45)
                })
              }

              const newTx = data.drone_bridge?.new_tx_frames
              if (Array.isArray(newTx) && newTx.length > 0) {
                setMavlinkFrames((prev) => {
                  const seen = new Set(prev.map((f) => f.seq))
                  const fresh = newTx.filter((f) => !seen.has(f.seq))
                  return [...prev, ...fresh].slice(-28)
                })
              }
            }
          } catch {
            // Ignore malformed frame
          }
        }

        ws.onerror = () => ws.close()

        ws.onclose = () => {
          if (unmounted) return
          setWsConnected(false)
          urlIndexRef.current = (urlIndexRef.current + 1) % urls.length
          reconnectTimerRef.current = window.setTimeout(connect, 1400)
        }
      } catch {
        urlIndexRef.current = (urlIndexRef.current + 1) % urls.length
        reconnectTimerRef.current = window.setTimeout(connect, 1600)
      }
    }

    connect()

    return () => {
      unmounted = true
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current)
      if (wsRef.current) wsRef.current.close()
    }
  }, [])

  const sendWsPayload = useCallback((payload) => {
    const ws = wsRef.current
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload))
    }
  }, [])

  const handleStartCalibration = useCallback(() => {
    sendWsPayload({ action: 'START_CALIBRATION' })
  }, [sendWsPayload])

  const handleSelectScenario = useCallback(
    (scenario) => {
      sendWsPayload({ action: 'SET_SCENARIO', scenario })
    },
    [sendWsPayload]
  )

  const handleToggleElectrodeFault = useCallback(
    (channel) => {
      sendWsPayload({ action: 'TOGGLE_ELECTRODE_FAULT', channel })
    },
    [sendWsPayload]
  )

  const handleSwitchBoardMode = useCallback(
    (boardMode) => {
      sendWsPayload({ action: 'SET_BOARD_MODE', board_mode: boardMode })
    },
    [sendWsPayload]
  )

  const isOverride =
    Boolean(telemetry.ai_autonomy_override) ||
    Number(telemetry.cognitive_load) > 80

  const isReplay = telemetry.board_mode === 'DATASET_REPLAY'

  return (
    <div className="h-screen w-screen bg-[#06090f] text-slate-200 flex flex-col overflow-hidden">
      {/* Top Spatial Studio Navigation Bar */}
      <header className="h-11 shrink-0 bg-[#080c14]/95 border-b border-[#192436] px-3 sm:px-4 flex items-center justify-between gap-2 z-30">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-2 shrink-0">
            <span className="w-2.5 h-2.5 bg-cyan-400 inline-block" />
            <h1 className="text-xs sm:text-sm font-mono font-bold tracking-wider text-slate-100">
              NEURO-SWARM STUDIO
            </h1>
          </div>

          <nav className="flex items-center gap-1 font-mono text-[10px] border-l border-[#1e293b] pl-3">
            <button
              id="nav-website-btn"
              type="button"
              onClick={() => setActiveView('WEBSITE')}
              className={`px-2.5 py-1 border cursor-pointer flex items-center gap-1.5 transition-colors ${
                activeView === 'WEBSITE'
                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200 font-semibold'
                  : 'bg-[#0d131f] border-[#202d42] text-slate-400 hover:text-slate-200'
              }`}
            >
              <Globe className="w-3 h-3" />
              <span>ANA WEB PLATFORMU</span>
            </button>
            <button
              id="nav-cockpit-btn"
              type="button"
              onClick={() => setActiveView('COCKPIT')}
              className={`px-2.5 py-1 border cursor-pointer flex items-center gap-1.5 transition-colors ${
                activeView === 'COCKPIT'
                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200 font-semibold'
                  : 'bg-[#0d131f] border-[#202d42] text-slate-400 hover:text-slate-200'
              }`}
            >
              <LayoutDashboard className="w-3 h-3" />
              <span>3D SÜRÜ STÜDYOSU</span>
            </button>
            <button
              id="nav-dronelab-btn"
              type="button"
              onClick={() => setActiveView('DRONE_LAB')}
              className={`px-2.5 py-1 border cursor-pointer flex items-center gap-1.5 transition-colors ${
                activeView === 'DRONE_LAB'
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 font-semibold'
                  : 'bg-[#0d131f] border-[#202d42] text-slate-400 hover:text-slate-200'
              }`}
            >
              <Wrench className="w-3 h-3" />
              <span>DRONE İNŞA &amp; CAD LAB</span>
            </button>
            <button
              id="nav-pipeline-btn"
              type="button"
              onClick={() => setActiveView('PIPELINE')}
              className={`px-2.5 py-1 border cursor-pointer flex items-center gap-1.5 transition-colors ${
                activeView === 'PIPELINE'
                  ? 'bg-amber-500/20 border-amber-400 text-amber-200 font-semibold'
                  : 'bg-[#0d131f] border-[#202d42] text-slate-400 hover:text-slate-200'
              }`}
            >
              <GitBranch className="w-3 h-3" />
              <span>SİNYAL MİMARİSİ</span>
            </button>
          </nav>
        </div>

        <div className="flex items-center gap-2 font-mono text-[10px]">
          {activeView === 'COCKPIT' && (
            <button
              type="button"
              onClick={() => setHudExpanded((v) => !v)}
              className="px-2 py-1 bg-[#0e1522] hover:bg-[#152033] border border-[#243247] text-cyan-300 flex items-center gap-1 cursor-pointer"
              title="Yan HUD Panellerini Gizle / Sinematik Tam Ekran"
            >
              {hudExpanded ? (
                <>
                  <EyeOff className="w-3 h-3" />
                  <span className="hidden md:inline">SİNEMATİK TAM EKRAN</span>
                </>
              ) : (
                <>
                  <Eye className="w-3 h-3" />
                  <span className="hidden md:inline">HUD PANELLERİ AÇ</span>
                </>
              )}
            </button>
          )}

          {telemetry.board_mode !== 'CYTON' && (
            <button
              id="header-toggle-replay-btn"
              type="button"
              onClick={() =>
                handleSwitchBoardMode(isReplay ? 'SYNTHETIC' : 'DATASET_REPLAY')
              }
              className={`hidden xl:flex items-center gap-1.5 px-2.5 py-1 border cursor-pointer transition-colors ${
                isReplay
                  ? 'bg-emerald-950/50 border-emerald-400/60 text-emerald-200 font-semibold'
                  : 'bg-[#101724] hover:bg-[#162032] border-[#243247] text-slate-300'
              }`}
            >
              <Database className="w-3 h-3 text-emerald-400" />
              <span>
                {isReplay ? 'PHYSIONET İNSAN EEG' : 'CANLI SİNYAL'}
              </span>
            </button>
          )}

          <div className="hidden sm:flex items-center gap-1.5 px-2 py-1 bg-[#0e141f] border border-[#1d2736] text-slate-300">
            <Activity className="w-3 h-3 text-cyan-400" />
            <span>{wsConnected ? `${packetRate} Hz` : '0 Hz'}</span>
          </div>

          <div
            className={`px-2 py-1 border flex items-center gap-1 font-semibold ${
              wsConnected
                ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
                : 'bg-amber-950/50 border-amber-500/40 text-amber-300'
            }`}
          >
            {wsConnected ? (
              <>
                <Wifi className="w-3 h-3 text-emerald-400" />
                <span>ONLINE</span>
              </>
            ) : (
              <>
                <WifiOff className="w-3 h-3 text-amber-400" />
                <span>SYNC</span>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Critical Safety Autonomy Override Alert Banner */}
      {isOverride && (
        <div
          role="alert"
          className="override-banner-pulse shrink-0 border-b border-red-400/70 px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-white font-mono z-30"
        >
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-red-200 shrink-0" />
            <span className="text-xs sm:text-sm font-bold tracking-wider">
              BİLİŞSEL AŞIRI YÜKLENME — AI OTONOMİ VE SÜRÜ KONSENSÜSÜ DEVRALDI
            </span>
          </div>
          <div className="text-[10px] sm:text-xs text-red-100">
            YÜK: <strong>%{Number(telemetry.cognitive_load).toFixed(1)}</strong> (&gt;%80) · ESP-NOW ACİL KORUMA ÇEMBERİ AKTİF
          </div>
        </div>
      )}

      {/* Workspace Views */}
      {activeView === 'WEBSITE' ? (
        <main className="flex-1 min-h-0 overflow-hidden">
          <PlatformWebsite
            telemetry={telemetry}
            onOpenStudio={() => setActiveView('COCKPIT')}
            onOpenDroneLab={() => setActiveView('DRONE_LAB')}
            onSelectScenario={handleSelectScenario}
          />
        </main>
      ) : activeView === 'DRONE_LAB' ? (
        <main className="flex-1 min-h-0 p-3 overflow-hidden">
          <DroneLab />
        </main>
      ) : activeView === 'PIPELINE' ? (
        <main className="flex-1 min-h-0 p-3 flex flex-col gap-2.5 overflow-hidden">
          <div className="flex-1 min-h-0">
            <PipelineVisualizer
              telemetry={telemetry}
              onStartCalibration={handleStartCalibration}
              onSelectScenario={handleSelectScenario}
              onSwitchBoardMode={handleSwitchBoardMode}
            />
          </div>
          <DemoControls
            activeScenario={telemetry.active_scenario}
            effectiveIntent={telemetry.effective_intent}
            boardMode={telemetry.board_mode}
            isCalibrating={Boolean(telemetry.calibration?.is_calibrating)}
            onSelectScenario={handleSelectScenario}
          />
        </main>
      ) : (
        /* Spatial Full-Viewport 3D Swarm Canvas with Floating Translucent HUD Overlays */
        <main className="relative flex-1 min-h-0 w-full overflow-hidden">
          {/* Full-Bleed 3D World */}
          <div className="absolute inset-0">
            <SwarmScene
              swarmCommand={telemetry.swarm_command}
              aiOverride={isOverride}
              droneCount={telemetry.swarm_status?.drone_count || 15}
              meshSummary={telemetry.drone_bridge?.mesh_summary}
            />
          </div>

          {/* Floating Left Neuro-Hardware & Oscilloscope HUD */}
          {hudExpanded && (
            <div className="hidden lg:flex absolute top-3 left-3 bottom-16 w-[350px] flex-col gap-2 pointer-events-auto z-20">
              <ElectrodeCapHUD
                boardMode={telemetry.board_mode}
                boardLabel={telemetry.board_label}
                samplingRate={telemetry.sampling_rate}
                contactQuality={telemetry.contact_quality}
                channelRms={telemetry.channel_rms_uv}
                cognitiveLoad={telemetry.cognitive_load}
                calibration={telemetry.calibration}
                onStartCalibration={handleStartCalibration}
                onToggleElectrodeFault={handleToggleElectrodeFault}
              />
              <BrainHUD
                packetSeq={packetSeq}
                eegChunk={telemetry.eeg_filtered}
                spikeRaster={telemetry.spike_raster}
                aiOverride={isOverride}
                sparsityPct={telemetry.energy_metrics?.sparsity_pct}
              />
            </div>
          )}

          {/* Floating Right Cognitive & Mesh Telemetry HUD */}
          {hudExpanded && (
            <div className="hidden xl:flex absolute top-14 right-16 bottom-16 w-[335px] flex-col pointer-events-auto z-20">
              <TelemetryPanel
                cognitiveLoad={telemetry.cognitive_load}
                swarmCommand={telemetry.swarm_command}
                bciCommand={telemetry.bci_command}
                confidence={telemetry.confidence}
                commandProbs={telemetry.command_probs}
                aiOverride={isOverride}
                bciLocked={Boolean(telemetry.swarm_status?.bci_locked)}
                modelInfo={telemetry.model_info}
                energyMetrics={telemetry.energy_metrics}
                droneBridge={telemetry.drone_bridge}
                mavlinkFrames={mavlinkFrames}
                missionLogs={missionLogs}
              />
            </div>
          )}

          {/* Bottom Floating Scenario Bar */}
          <div className="absolute bottom-2.5 left-3 right-3 flex justify-center pointer-events-auto z-20">
            <div className="max-w-4xl w-full shadow-2xl">
              <DemoControls
                activeScenario={telemetry.active_scenario}
                effectiveIntent={telemetry.effective_intent}
                boardMode={telemetry.board_mode}
                isCalibrating={Boolean(telemetry.calibration?.is_calibrating)}
                onSelectScenario={handleSelectScenario}
              />
            </div>
          </div>
        </main>
      )}
    </div>
  )
}
