import React, { useEffect, useRef } from 'react'
import { Activity, Zap } from 'lucide-react'

const CHANNELS = ['C3', 'Cz', 'C4', 'Fp1', 'Fp2', 'F3', 'F4', 'Pz']
const OSC_BUFFER_LEN = 260
const RASTER_COLS = 132
const RASTER_ROWS = 16

export default function BrainHUD({
  packetSeq = 0,
  eegChunk = null,
  spikeRaster = null,
  aiOverride = false,
  sparsityPct = 82.0,
}) {
  const eegCanvasRef = useRef(null)
  const rasterCanvasRef = useRef(null)

  // Persistent ring buffers & smooth 60 FPS interpolation queues
  const stateRef = useRef({
    oscRing: Array.from({ length: 8 }, () => new Float32Array(OSC_BUFFER_LEN)),
    oscQueue: Array.from({ length: 8 }, () => []),
    rasterGrid: Array.from({ length: RASTER_ROWS }, () =>
      new Uint8Array(RASTER_COLS)
    ),
    rasterQueue: [], // each item is column array of length 16
    aiOverride: false,
  })

  useEffect(() => {
    stateRef.current.aiOverride = aiOverride
  }, [aiOverride])

  // Enqueue newly arrived 20Hz packet chunks for 60 FPS smooth consumption
  useEffect(() => {
    const st = stateRef.current
    if (Array.isArray(eegChunk) && eegChunk.length === 8) {
      for (let ch = 0; ch < 8; ch++) {
        const samples = eegChunk[ch]
        if (Array.isArray(samples)) {
          for (let i = 0; i < samples.length; i++) {
            st.oscQueue[ch].push(samples[i])
          }
          // Cap queue backlog if tab was backgrounded
          if (st.oscQueue[ch].length > 64) {
            st.oscQueue[ch].splice(0, st.oscQueue[ch].length - 36)
          }
        }
      }
    }

    if (Array.isArray(spikeRaster) && spikeRaster.length >= 8) {
      // Push 3 subsampled columns from the 24-bin inference window per 50ms packet (~60 cols/sec)
      const totalBins = spikeRaster[0]?.length || 24
      const picks = [
        Math.floor(totalBins * 0.25),
        Math.floor(totalBins * 0.6),
        totalBins - 1,
      ]
      for (const bIdx of picks) {
        const col = new Uint8Array(RASTER_ROWS)
        for (let r = 0; r < RASTER_ROWS; r++) {
          const rowArr = spikeRaster[r]
          if (rowArr && bIdx < rowArr.length) {
            col[r] = rowArr[bIdx] > 0 ? 1 : 0
          }
        }
        st.rasterQueue.push(col)
      }
      if (st.rasterQueue.length > 48) {
        st.rasterQueue.splice(0, st.rasterQueue.length - 24)
      }
    }
  }, [packetSeq, eegChunk, spikeRaster])

  // 60 FPS Canvas Rendering Loop
  useEffect(() => {
    let rafId = null

    const syncCanvasSize = (canvas) => {
      if (!canvas) return null
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const rect = canvas.getBoundingClientRect()
      const w = Math.max(10, Math.floor(rect.width * dpr))
      const h = Math.max(10, Math.floor(rect.height * dpr))
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
      }
      const ctx = canvas.getContext('2d')
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      return { ctx, width: rect.width, height: rect.height }
    }

    const renderFrame = () => {
      const st = stateRef.current

      // 1. Advance EEG Ring Buffer (~4 samples per 16.6ms frame)
      for (let ch = 0; ch < 8; ch++) {
        const q = st.oscQueue[ch]
        const ring = st.oscRing[ch]
        const stepCount = q.length > 18 ? 6 : q.length >= 4 ? 4 : q.length
        if (stepCount > 0) {
          ring.copyWithin(0, stepCount)
          for (let s = 0; s < stepCount; s++) {
            ring[OSC_BUFFER_LEN - stepCount + s] = q.shift()
          }
        }
      }

      // 2. Advance Spike Raster Columns (1 column per 16.6ms frame)
      if (st.rasterQueue.length > 0) {
        const drain = st.rasterQueue.length > 12 ? 2 : 1
        for (let d = 0; d < drain; d++) {
          const nextCol = st.rasterQueue.shift()
          if (!nextCol) break
          for (let r = 0; r < RASTER_ROWS; r++) {
            const row = st.rasterGrid[r]
            row.copyWithin(0, 1)
            row[RASTER_COLS - 1] = nextCol[r]
          }
        }
      }

      // 3. Draw 8-Channel EEG Oscilloscope
      const eegSurface = syncCanvasSize(eegCanvasRef.current)
      if (eegSurface) {
        const { ctx, width, height } = eegSurface
        ctx.fillStyle = '#070a10'
        ctx.fillRect(0, 0, width, height)

        const labelPad = 30
        const plotW = Math.max(10, width - labelPad - 6)
        const laneH = height / 8

        // Vertical time graticules
        ctx.strokeStyle = '#121a26'
        ctx.lineWidth = 1
        for (let gx = labelPad; gx < width; gx += plotW / 6) {
          ctx.beginPath()
          ctx.moveTo(gx, 0)
          ctx.lineTo(gx, height)
          ctx.stroke()
        }

        ctx.font = '600 9px "JetBrains Mono", monospace'
        ctx.textBaseline = 'middle'

        for (let ch = 0; ch < 8; ch++) {
          const centerY = laneH * (ch + 0.5)
          const isMotor = ch < 3

          // Horizontal lane baseline
          ctx.strokeStyle = '#111824'
          ctx.beginPath()
          ctx.moveTo(labelPad, centerY)
          ctx.lineTo(width - 4, centerY)
          ctx.stroke()

          // Channel label
          ctx.fillStyle = isMotor ? '#22d3ee' : '#94a3b8'
          ctx.fillText(CHANNELS[ch], 5, centerY)

          // Waveform trace (8-30 Hz filtered uV)
          const ring = st.oscRing[ch]
          ctx.strokeStyle = isMotor
            ? '#06b6d4'
            : st.aiOverride
            ? '#f87171'
            : '#f59e0b'
          ctx.lineWidth = 1.2
          ctx.beginPath()

          const scaleY = (laneH * 0.42) / 36.0
          for (let i = 0; i < OSC_BUFFER_LEN; i++) {
            const x = labelPad + (i / (OSC_BUFFER_LEN - 1)) * plotW
            const clampedUv = Math.max(-44, Math.min(44, ring[i]))
            const y = centerY - clampedUv * scaleY
            if (i === 0) ctx.moveTo(x, y)
            else ctx.lineTo(x, y)
          }
          ctx.stroke()
        }

        // Right-edge live playhead hairline
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.35)'
        ctx.beginPath()
        ctx.moveTo(width - 5, 0)
        ctx.lineTo(width - 5, height)
        ctx.stroke()
      }

      // 4. Draw 16-Row SNN Spike Raster Plot (8 Cortical + 8 LIF Hidden)
      const rasterSurface = syncCanvasSize(rasterCanvasRef.current)
      if (rasterSurface) {
        const { ctx, width, height } = rasterSurface
        ctx.fillStyle = '#070a10'
        ctx.fillRect(0, 0, width, height)

        const labelPad = 30
        const plotW = Math.max(10, width - labelPad - 6)
        const rowH = height / RASTER_ROWS
        const colW = plotW / RASTER_COLS

        // Separator line between Cortical Encoders (0..7) and LIF Hidden Layer (8..15)
        ctx.strokeStyle = '#1d283a'
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(0, rowH * 8)
        ctx.lineTo(width, rowH * 8)
        ctx.stroke()

        // Group labels on left margin
        ctx.font = '600 8px "JetBrains Mono", monospace'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = '#38bdf8'
        ctx.fillText('IN', 6, rowH * 2.2)
        ctx.fillStyle = '#fbbf24'
        ctx.fillText('COG', 4, rowH * 5.6)
        ctx.fillStyle = '#34d399'
        ctx.fillText('LIF', 5, rowH * 12.0)

        // Draw active spikes as crisp vertical raster ticks
        for (let r = 0; r < RASTER_ROWS; r++) {
          const row = st.rasterGrid[r]
          const yTop = r * rowH + 1.2
          const tickH = Math.max(2.2, rowH - 2.2)

          if (r < 3) {
            ctx.fillStyle = '#22d3ee' // Motor spike trains
          } else if (r < 8) {
            ctx.fillStyle = st.aiOverride ? '#ef4444' : '#f59e0b' // Frontal/parietal spikes
          } else if (r < 12) {
            ctx.fillStyle = '#34d399' // Motor LIF neurons
          } else {
            ctx.fillStyle = st.aiOverride ? '#f87171' : '#94a3b8' // Cognitive LIF neurons
          }

          for (let c = 0; c < RASTER_COLS; c++) {
            if (row[c] === 1) {
              const x = labelPad + c * colW
              ctx.fillRect(x, yTop, Math.max(1.5, colW * 0.65), tickH)
            }
          }
        }
      }

      rafId = window.requestAnimationFrame(renderFrame)
    }

    rafId = window.requestAnimationFrame(renderFrame)
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
    }
  }, [])

  return (
    <section
      aria-label="8 Kanallı EEG Osiloskop ve SNN Spike Raster Analizi"
      className="tactical-panel flex-1 min-h-0 flex flex-col p-3 gap-2"
    >
      {/* Top Subpanel: 8-Channel Filtered EEG Oscilloscope */}
      <div className="flex items-center justify-between border-b border-[#1b2432] pb-1.5">
        <div className="flex items-center gap-1.5">
          <Activity className="w-3.5 h-3.5 text-cyan-400" />
          <span className="text-[11px] font-mono font-semibold tracking-wider text-slate-200">
            CANLI EEG OSİLOSKOP (8–30 Hz)
          </span>
        </div>
        <span className="text-[9px] font-mono text-slate-400">
          50Hz NOTCH · 60 FPS
        </span>
      </div>

      <div className="relative flex-[1.25] min-h-[135px] border border-[#17202e] bg-[#070a10]">
        <canvas
          ref={eegCanvasRef}
          className="w-full h-full block"
          aria-label="8 Kanallı Gerçek Zamanlı EEG Osiloskop"
        />
      </div>

      {/* Bottom Subpanel: SNN LIF Spike Raster Plot */}
      <div className="flex items-center justify-between pt-0.5">
        <div className="flex items-center gap-1.5">
          <Zap className="w-3.5 h-3.5 text-amber-400" />
          <span className="text-[11px] font-mono font-semibold tracking-wider text-slate-200">
            SNN SPIKE RASTER (snn.Leaky)
          </span>
        </div>
        <span className="text-[9px] font-mono text-emerald-400">
          SEYREKLİK: %{Number(sparsityPct).toFixed(1)}
        </span>
      </div>

      <div className="relative flex-1 min-h-[95px] border border-[#17202e] bg-[#070a10]">
        <canvas
          ref={rasterCanvasRef}
          className="w-full h-full block"
          aria-label="SNN Nöron Ateşleme Spike Raster Grafiği"
        />
      </div>
    </section>
  )
}
