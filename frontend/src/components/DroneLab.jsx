import React, { useEffect, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import {
  Battery,
  Box,
  Camera,
  Cpu,
  FileCode2,
  Gauge,
  Layers,
  ShieldCheck,
  Wrench,
  Zap,
} from 'lucide-react'

const DRONE_PRESETS = {
  INDOOR_35: {
    id: 'INDOOR_35',
    name: '3.5" Kapalı Alan Sürü Dronu',
    wheelbaseMm: 160,
    propMm: 89,
    weightG: 295,
    maxThrustG: 1420,
    flightMin: 14,
    hoverThrottlePct: 26,
    estCostUsd: '~$165 / İHA',
    scale: 0.86,
  },
  TACTICAL_50: {
    id: 'TACTICAL_50',
    name: '5.0" Taktik Saha Quadcopter (DRONE-X4-001)',
    wheelbaseMm: 225,
    propMm: 127,
    weightG: 615,
    maxThrustG: 2680,
    flightMin: 19,
    hoverThrottlePct: 23,
    estCostUsd: '~$195 / İHA',
    scale: 1.04,
  },
  LEADER_70: {
    id: 'LEADER_70',
    name: '7.0" Uzun Menzil Lider İHA (ALPHA-01)',
    wheelbaseMm: 295,
    propMm: 178,
    weightG: 980,
    maxThrustG: 3920,
    flightMin: 31,
    hoverThrottlePct: 25,
    estCostUsd: '~$310 / Lider',
    scale: 1.2,
  },
}

const HARDWARE_PARTS = [
  {
    id: 'GPS_ANT',
    title: 'u-blox M10 GPS + Pusula & Çift SMA Anten',
    tag: 'KONUM & RF ANTEN',
    color: '#38bdf8',
    spec: 'UART1 (115200 baud) + I2C QMC5883L Pusula · Çift 2.4GHz SMA V-Anten',
    detail:
      'Açık arazide 15 İHA\'nın birbirine göre metre-altı konumunu ve pusula açısını kilitler. Arka karbon kulede altın SMA konnektörlü çift dipol anten ile 360° kesintisiz kapsama sağlar.',
  },
  {
    id: 'ESP32_MESH',
    title: 'ESP32-S3 Sürü Mesh & Telemetri Köprüsü',
    tag: 'DRONLAR ARASI MESH',
    color: '#22d3ee',
    spec: 'ESP-NOW 2.4GHz P2P (<3ms gecikme) · TELEM2 921600 baud MAVLink v2',
    detail:
      'Wi-Fi modeme veya baz istasyonuna ihtiyaç duymadan dronların havada doğrudan birbirleriyle konuşmasını sağlar. Lider İHA düşerse otonom lider seçimini (Self-Healing) yürütür.',
  },
  {
    id: 'FC_H7',
    title: 'STM32H743 / F405 Uçuş Kontrolcüsü (30.5×30.5)',
    tag: 'OTOPİLOT ÇEKİRDEĞİ',
    color: '#10b981',
    spec: 'ArduPilot / PX4 · Çift ICM-42688P Jiroskop · M3 Pirinç Standoff Montaj',
    detail:
      'Gelen MAVLink LOCAL_NED hedef koordinatlarını 400 Hz PID döngüsüyle motor açısal hızlarına dönüştürür; bilişsel aşırı yükte güvenli irtifa çemberini otonom icra eder.',
  },
  {
    id: 'ESC_4IN1',
    title: '45A 4-in-1 Fırçasız ESC + XT60 Güç Hattı',
    tag: 'GÜÇ & MOTOR SÜRÜCÜ',
    color: '#f59e0b',
    spec: 'DSHOT600 · Low-ESR 1000µF Kapasitör · 14AWG Silikon XT60 Kablo',
    detail:
      'Bataryadan gelen yüksek akımı 4 fırçasız motora dağıtır; çift yönlü RPM telemetrisi ile gövde rezonansını filtreler ve kontrol kartları için temiz 5V/3A üretir.',
  },
  {
    id: 'FRAME_MOTORS',
    title: '3K T700 Karbon X-Şasi & 4x 2207 Fırçasız Motor',
    tag: 'MEKANİK CAD & İTKİ',
    color: '#94a3b8',
    spec: '5mm Karbon Kollar · Alüminyum 6061 Kamera Kafesi · 3-Palli 5" Pervane',
    detail:
      '±0.1mm CNC toleranslı 3K karbon fiber X-gövde, bakır sargılı 2207 motorlar ve burun EO/IR kamera kafesi ile zorlu rüzgarda sarsıntısız uçuş sunar.',
  },
  {
    id: 'OPTICAL_BATT',
    title: 'MTF-01 Optical Flow + ToF Lazer & LiPo Batarya',
    tag: 'KAPALI ALAN & ENERJİ',
    color: '#14b8a6',
    spec: 'UART3 Optik Akış + 8m Lazer İrtifa · Alt Gövde Kayış Yuvası',
    detail:
      'GPS olmayan kapalı salon veya enkaz içi testlerde yeri optik olarak tarayarak dronun santimetre hassasiyetinde sabit kalmasını sağlar.',
  },
]

function CadCameraPreset({ viewPreset, controlsRef }) {
  const { camera } = useThree()
  useEffect(() => {
    if (viewPreset === 'ISO') camera.position.set(3.5, 2.5, 3.8)
    else if (viewPreset === 'TOP') camera.position.set(0, 6.2, 0.01)
    else if (viewPreset === 'SIDE') camera.position.set(5.8, 0.3, 0)
    if (controlsRef.current) {
      controlsRef.current.target.set(0, 0, 0)
      controlsRef.current.update()
    }
  }, [viewPreset, camera, controlsRef])
  return null
}

function ParametricCadQuadcopter({
  explodeFactor,
  wireframeMode,
  selectedPart,
  onSelectPart,
  presetScale,
}) {
  const propRefs = useRef([])

  useFrame((_, dt) => {
    for (let i = 0; i < 4; i++) {
      if (propRefs.current[i]) {
        propRefs.current[i].rotation.y += dt * (i % 2 === 0 ? 8 : -8)
      }
    }
  })

  const e = explodeFactor * 1.35
  const armCoords = [
    [1.38, 1.38, Math.PI / 4],
    [-1.38, 1.38, -Math.PI / 4],
    [1.38, -1.38, -Math.PI / 4],
    [-1.38, -1.38, Math.PI / 4],
  ]

  const matProps = (id, baseHex) => ({
    color: selectedPart === id ? '#38bdf8' : baseHex,
    wireframe: wireframeMode,
    metalness: wireframeMode ? 0.1 : 0.68,
    roughness: wireframeMode ? 0.5 : 0.32,
  })

  return (
    <group scale={presetScale}>
      {/* M3 Brass Hex Standoffs */}
      {[
        [0.42, 0.42],
        [-0.42, 0.42],
        [0.42, -0.42],
        [-0.42, -0.42],
      ].map(([sx, sz], idx) => (
        <mesh key={idx} position={[sx, 0.18 * e, sz]}>
          <cylinderGeometry args={[0.032, 0.032, 0.95 + e * 2.8, 6]} />
          <meshStandardMaterial color="#eab308" wireframe={wireframeMode} metalness={0.85} roughness={0.2} />
        </mesh>
      ))}

      {/* Top Carbon Truss Plate + GPS & Twin V-Antennas */}
      <group
        position={[0, 0.55 + e * 1.65, 0]}
        onClick={(ev) => {
          ev.stopPropagation()
          onSelectPart('GPS_ANT')
        }}
      >
        <mesh>
          <boxGeometry args={[0.92, 0.045, 1.78]} />
          <meshStandardMaterial {...matProps('GPS_ANT', '#1e293b')} />
        </mesh>
        {/* Rear GPS Ceramic Puck */}
        <mesh position={[0, 0.09, -0.58]}>
          <boxGeometry args={[0.42, 0.11, 0.42]} />
          <meshStandardMaterial {...matProps('GPS_ANT', '#0ea5e9')} />
        </mesh>
        {/* Twin Gold SMA + Whip V-Antennas */}
        <mesh position={[0.18, 0.42, -0.82]} rotation={[-0.25, 0, -0.34]}>
          <cylinderGeometry args={[0.028, 0.032, 0.82, 10]} />
          <meshStandardMaterial color="#cbd5e1" wireframe={wireframeMode} />
        </mesh>
        <mesh position={[-0.18, 0.42, -0.82]} rotation={[-0.25, 0, 0.34]}>
          <cylinderGeometry args={[0.028, 0.032, 0.82, 10]} />
          <meshStandardMaterial color="#cbd5e1" wireframe={wireframeMode} />
        </mesh>
      </group>

      {/* ESP32-S3 Mesh Companion PCB */}
      <group
        position={[0, 0.34 + e * 1.0, 0]}
        onClick={(ev) => {
          ev.stopPropagation()
          onSelectPart('ESP32_MESH')
        }}
      >
        <mesh>
          <boxGeometry args={[0.84, 0.05, 0.86]} />
          <meshStandardMaterial {...matProps('ESP32_MESH', '#0891b2')} />
        </mesh>
        <mesh position={[0, 0.05, 0.08]}>
          <boxGeometry args={[0.42, 0.05, 0.42]} />
          <meshStandardMaterial color="#e2e8f0" wireframe={wireframeMode} metalness={0.9} roughness={0.15} />
        </mesh>
      </group>

      {/* Red Anodized STM32H743 Flight Controller PCB (matching real prototype photo!) */}
      <group
        position={[0, 0.16 + e * 0.4, 0]}
        onClick={(ev) => {
          ev.stopPropagation()
          onSelectPart('FC_H7')
        }}
      >
        <mesh>
          <boxGeometry args={[0.92, 0.055, 0.92]} />
          <meshStandardMaterial {...matProps('FC_H7', '#b91c1c')} />
        </mesh>
        <mesh position={[0, 0.045, 0]} rotation={[0, Math.PI / 4, 0]}>
          <boxGeometry args={[0.28, 0.035, 0.28]} />
          <meshStandardMaterial color="#0f172a" wireframe={wireframeMode} />
        </mesh>
      </group>

      {/* 45A 4-in-1 ESC + Electrolytic Capacitor + Yellow XT60 Plug */}
      <group
        position={[0, -0.02 - e * 0.2, 0]}
        onClick={(ev) => {
          ev.stopPropagation()
          onSelectPart('ESC_4IN1')
        }}
      >
        <mesh>
          <boxGeometry args={[1.02, 0.07, 1.04]} />
          <meshStandardMaterial {...matProps('ESC_4IN1', '#1e293b')} />
        </mesh>
        <mesh position={[0.18, 0.08, 0.56]}>
          <cylinderGeometry args={[0.09, 0.09, 0.24, 14]} />
          <meshStandardMaterial color="#0f172a" wireframe={wireframeMode} metalness={0.7} />
        </mesh>
        {/* Yellow XT60 Connector */}
        <mesh position={[-0.68, 0.18, -0.15]} rotation={[0, 0.4, 0.45]}>
          <boxGeometry args={[0.32, 0.18, 0.22]} />
          <meshStandardMaterial color="#eab308" wireframe={wireframeMode} roughness={0.4} />
        </mesh>
      </group>

      {/* 3K Carbon X-Frame + Front Camera Cage + 4 CNC Brushless Motors */}
      <group
        position={[0, -0.22 - e * 0.72, 0]}
        onClick={(ev) => {
          ev.stopPropagation()
          onSelectPart('FRAME_MOTORS')
        }}
      >
        <mesh>
          <boxGeometry args={[1.08, 0.075, 1.88]} />
          <meshStandardMaterial {...matProps('FRAME_MOTORS', '#0f172a')} />
        </mesh>

        {/* Front Micro Camera & Carbon Side Plates */}
        <mesh position={[0, 0.2, 0.84]}>
          <boxGeometry args={[0.42, 0.36, 0.36]} />
          <meshStandardMaterial color="#1e293b" wireframe={wireframeMode} metalness={0.8} />
        </mesh>
        <mesh position={[0, 0.2, 1.04]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.14, 0.14, 0.1, 18]} />
          <meshStandardMaterial color="#38bdf8" wireframe={wireframeMode} metalness={0.9} roughness={0.1} />
        </mesh>

        {armCoords.map(([ax, az, rot], idx) => (
          <group key={idx}>
            <mesh position={[ax * 0.5, 0, az * 0.5]} rotation={[0, rot, 0]}>
              <boxGeometry args={[0.21, 0.085, 1.98]} />
              <meshStandardMaterial {...matProps('FRAME_MOTORS', '#1e293b')} />
            </mesh>
            {/* Motor Base, Copper Stator Windings, CNC Bell & M5 Locknut */}
            <mesh position={[ax, 0.13, az]}>
              <cylinderGeometry args={[0.25, 0.25, 0.18, 20]} />
              <meshStandardMaterial color="#1e293b" wireframe={wireframeMode} metalness={0.88} roughness={0.2} />
            </mesh>
            <mesh position={[ax, 0.11, az]}>
              <cylinderGeometry args={[0.22, 0.22, 0.09, 16]} />
              <meshStandardMaterial color="#d97706" wireframe={wireframeMode} metalness={0.92} roughness={0.18} />
            </mesh>
            <mesh position={[ax, 0.26, az]}>
              <cylinderGeometry args={[0.055, 0.075, 0.1, 12]} />
              <meshStandardMaterial color="#e2e8f0" wireframe={wireframeMode} metalness={0.9} />
            </mesh>
            {/* Rotor Sweep CAD Circle */}
            <mesh position={[ax, 0.24, az]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.88, 0.9, 40]} />
              <meshBasicMaterial color="#22d3ee" transparent opacity={0.45} side={2} />
            </mesh>
            {/* Tri-Blade Polycarbonate Propeller */}
            <group
              position={[ax, 0.24, az]}
              ref={(el) => {
                propRefs.current[idx] = el
              }}
            >
              {[0, (Math.PI * 2) / 3, (Math.PI * 4) / 3].map((ang, bIdx) => (
                <mesh
                  key={bIdx}
                  rotation={[0.14, ang, 0]}
                  position={[Math.cos(ang) * 0.44, 0, -Math.sin(ang) * 0.44]}
                >
                  <boxGeometry args={[0.84, 0.016, 0.125]} />
                  <meshStandardMaterial
                    color="#94a3b8"
                    wireframe={wireframeMode}
                    transparent
                    opacity={0.78}
                  />
                </mesh>
              ))}
            </group>
          </group>
        ))}
      </group>

      {/* Bottom LiPo + MTF-01 Optical Flow & ToF Laser */}
      <group
        position={[0, -0.52 - e * 1.4, 0]}
        onClick={(ev) => {
          ev.stopPropagation()
          onSelectPart('OPTICAL_BATT')
        }}
      >
        <mesh position={[0, 0, -0.1]}>
          <boxGeometry args={[0.76, 0.36, 1.32]} />
          <meshStandardMaterial {...matProps('OPTICAL_BATT', '#0f766e')} />
        </mesh>
        <mesh position={[0, -0.15, 0.72]}>
          <boxGeometry args={[0.34, 0.12, 0.34]} />
          <meshStandardMaterial color="#0f172a" wireframe={wireframeMode} />
        </mesh>
      </group>
    </group>
  )
}

export default function DroneLab() {
  const [labTab, setLabTab] = useState('CAD_3D') // 'CAD_3D' | 'BLUEPRINT_2D' | 'REAL_PHOTO'
  const [presetKey, setPresetKey] = useState('TACTICAL_50')
  const [explodeFactor, setExplodeFactor] = useState(0.45)
  const [wireframeMode, setWireframeMode] = useState(false)
  const [viewPreset, setViewPreset] = useState('ISO')
  const [selectedPartId, setSelectedPartId] = useState('ESP32_MESH')
  const controlsRef = useRef(null)

  const preset = DRONE_PRESETS[presetKey]
  const activePart =
    HARDWARE_PARTS.find((p) => p.id === selectedPartId) || HARDWARE_PARTS[1]
  const twRatio = (preset.maxThrustG / preset.weightG).toFixed(1)

  return (
    <div className="h-full w-full grid grid-cols-1 xl:grid-cols-[1.42fr_1fr] gap-3.5 overflow-y-auto pr-0.5">
      {/* Left Column: 3D Parametric CAD / 2D Orthographic Blueprint / Real Lab Photo */}
      <div className="tactical-panel flex flex-col min-h-[520px] overflow-hidden">
        {/* Top Mode & Airframe Bar */}
        <div className="p-3 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-2 bg-[#080d16]">
          <div className="flex items-center gap-1.5 font-mono text-[11px]">
            <button
              type="button"
              onClick={() => setLabTab('CAD_3D')}
              className={`px-3 py-1.5 rounded-lg border cursor-pointer flex items-center gap-1.5 transition-all ${
                labTab === 'CAD_3D'
                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200 font-bold'
                  : 'bg-[#0d1422] border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Box className="w-3.5 h-3.5" />
              3D PARAMETRİK CAD
            </button>
            <button
              type="button"
              onClick={() => setLabTab('BLUEPRINT_2D')}
              className={`px-3 py-1.5 rounded-lg border cursor-pointer flex items-center gap-1.5 transition-all ${
                labTab === 'BLUEPRINT_2D'
                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200 font-bold'
                  : 'bg-[#0d1422] border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              <FileCode2 className="w-3.5 h-3.5" />
              TEKNİK RESİM PAFTASI (2D CAD)
            </button>
            <button
              type="button"
              onClick={() => setLabTab('REAL_PHOTO')}
              className={`px-3 py-1.5 rounded-lg border cursor-pointer flex items-center gap-1.5 transition-all ${
                labTab === 'REAL_PHOTO'
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 font-bold'
                  : 'bg-[#0d1422] border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              GERÇEK PROTOTİP FOTOĞRAFI
            </button>
          </div>

          <div className="flex items-center gap-1 font-mono text-[10px]">
            {Object.values(DRONE_PRESETS).map((pr) => (
              <button
                key={pr.id}
                type="button"
                onClick={() => setPresetKey(pr.id)}
                className={`px-2.5 py-1 rounded-md border cursor-pointer transition-colors ${
                  presetKey === pr.id
                    ? 'bg-slate-800 border-cyan-400/70 text-cyan-200 font-semibold'
                    : 'bg-[#0c121e] border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                {pr.id === 'INDOOR_35' ? '3.5"' : pr.id === 'TACTICAL_50' ? '5.0"' : '7.0"'}
              </button>
            ))}
          </div>
        </div>

        {/* Main Viewport */}
        <div className="flex-1 relative min-h-[380px] bg-[#050911] flex items-center justify-center overflow-hidden">
          {labTab === 'CAD_3D' ? (
            <>
              <Canvas camera={{ position: [3.5, 2.5, 3.8], fov: 40 }} dpr={[1, 1.75]}>
                <color attach="background" args={['#050911']} />
                <ambientLight intensity={0.9} />
                <directionalLight position={[6, 10, 6]} intensity={1.4} color="#e0f2fe" />
                <directionalLight position={[-6, 4, -5]} intensity={0.55} color="#38bdf8" />
                <gridHelper args={[10, 24, '#1e3a5f', '#0c1626']} position={[0, -2.1, 0]} />

                <ParametricCadQuadcopter
                  explodeFactor={explodeFactor}
                  wireframeMode={wireframeMode}
                  selectedPart={selectedPartId}
                  onSelectPart={setSelectedPartId}
                  presetScale={preset.scale}
                />
                <OrbitControls
                  ref={controlsRef}
                  enableDamping
                  dampingFactor={0.08}
                  minDistance={2.6}
                  maxDistance={9.5}
                />
                <CadCameraPreset viewPreset={viewPreset} controlsRef={controlsRef} />
              </Canvas>

              {/* Top-Right Orthographic & Wireframe CAD Toolbar */}
              <div className="absolute top-3 right-3 flex items-center gap-1 bg-[#080d16]/90 backdrop-blur-md border border-slate-700/60 rounded-lg p-1 font-mono text-[10px]">
                {[
                  ['ISO', 'İZOMETRİK'],
                  ['TOP', 'ÜST PLAN'],
                  ['SIDE', 'YAN KESİT'],
                ].map(([vId, vLbl]) => (
                  <button
                    key={vId}
                    type="button"
                    onClick={() => setViewPreset(vId)}
                    className={`px-2 py-1 rounded cursor-pointer ${
                      viewPreset === vId
                        ? 'bg-cyan-500/20 text-cyan-200 font-bold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {vLbl}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setWireframeMode((w) => !w)}
                  className={`px-2 py-1 rounded border cursor-pointer ${
                    wireframeMode
                      ? 'bg-amber-500/20 border-amber-400/60 text-amber-200 font-bold'
                      : 'border-slate-700 text-slate-300'
                  }`}
                >
                  TEL KAFES (CAD)
                </button>
              </div>

              {/* Bottom-Left Exploded Assembly Slider */}
              <div className="absolute bottom-3 left-3 right-3 sm:right-auto sm:w-80 bg-[#080d16]/90 backdrop-blur-md border border-slate-700/60 rounded-xl px-3.5 py-2.5 font-mono text-xs flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-cyan-300 font-semibold">
                    <Layers className="w-3.5 h-3.5" />
                    PATLATILMIŞ MONTAJ EKSENİ
                  </span>
                  <span className="text-slate-200 font-bold">
                    %{Math.round(explodeFactor * 100)}
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.02"
                  value={explodeFactor}
                  onChange={(e) => setExplodeFactor(Number(e.target.value))}
                  className="w-full accent-cyan-400"
                />
              </div>
            </>
          ) : labTab === 'BLUEPRINT_2D' ? (
            <div className="w-full h-full p-3 flex flex-col items-center justify-center bg-[#070d17]">
              <img
                src="/assets/drone_cad_blueprint.jpg"
                alt="DRONE-X4-001 SolidWorks / AutoCAD Ortografik ve İzometrik Teknik Resim Paftası"
                className="max-h-[430px] w-auto object-contain rounded-lg border border-cyan-500/30 shadow-2xl"
              />
            </div>
          ) : (
            <div className="w-full h-full p-3 flex flex-col items-center justify-center bg-[#070a10]">
              <img
                src="/assets/custom_drone.jpg"
                alt="Gerçek 5-inç 3K Karbon Sürü Quadcopter Laboratuvar Prototipi"
                className="max-h-[430px] w-auto object-contain rounded-lg border border-slate-700/60 shadow-2xl"
              />
            </div>
          )}
        </div>

        {/* Bottom Engineering Dimensions & Propulsion Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3 bg-[#080d16] border-t border-slate-800/80 font-mono text-xs">
          <div className="tactical-card p-2.5">
            <div className="text-[10px] text-slate-400 flex items-center gap-1">
              <Wrench className="w-3 h-3 text-cyan-400" /> DİNGİL / PERVANE
            </div>
            <div className="text-sm font-bold text-slate-100 mt-0.5">
              {preset.wheelbaseMm}mm · Ø{preset.propMm}mm
            </div>
          </div>
          <div className="tactical-card p-2.5">
            <div className="text-[10px] text-slate-400 flex items-center gap-1">
              <Gauge className="w-3 h-3 text-emerald-400" /> İTKİ / AĞIRLIK
            </div>
            <div className="text-sm font-bold text-emerald-300 mt-0.5">
              {twRatio} : 1 ({preset.weightG}g)
            </div>
          </div>
          <div className="tactical-card p-2.5">
            <div className="text-[10px] text-slate-400 flex items-center gap-1">
              <Battery className="w-3 h-3 text-amber-400" /> UÇUŞ SÜRESİ
            </div>
            <div className="text-sm font-bold text-amber-300 mt-0.5">
              ~{preset.flightMin} Dakika
            </div>
          </div>
          <div className="tactical-card p-2.5">
            <div className="text-[10px] text-slate-400 flex items-center gap-1">
              <ShieldCheck className="w-3 h-3 text-sky-400" /> BİRİM MALİYET
            </div>
            <div className="text-sm font-bold text-slate-100 mt-0.5">
              {preset.estCostUsd}
            </div>
          </div>
        </div>
      </div>

      {/* Right Column: Hardware Stack & Pin-to-Pin Lehim Schematic */}
      <div className="flex flex-col gap-3.5">
        <div className="tactical-panel p-3.5 flex flex-col gap-2.5">
          <div className="text-xs font-mono font-bold text-slate-100 border-b border-slate-800 pb-2 flex items-center justify-between">
            <span>DONANIM BOM &amp; ALT SİSTEM KATMANLARI</span>
            <span className="text-[10px] text-cyan-400">DWG: DRONE-X4-001</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono text-xs">
            {HARDWARE_PARTS.map((part) => {
              const isSel = part.id === selectedPartId
              return (
                <button
                  key={part.id}
                  type="button"
                  onClick={() => setSelectedPartId(part.id)}
                  className={`p-2.5 rounded-lg border text-left cursor-pointer transition-all ${
                    isSel
                      ? 'bg-cyan-950/40 border-cyan-400 text-slate-100 shadow-md'
                      : 'bg-[#0b111d] hover:bg-[#10192b] border-slate-800 text-slate-300'
                  }`}
                >
                  <div className="text-[10px] font-bold" style={{ color: part.color }}>
                    {part.tag}
                  </div>
                  <div className="text-[11px] font-semibold truncate mt-0.5">
                    {part.title}
                  </div>
                </button>
              )
            })}
          </div>

          <div className="tactical-card p-3.5 font-mono text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-cyan-300">{activePart.title}</span>
              <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            </div>
            <div className="text-[11px] text-amber-300 mt-1">{activePart.spec}</div>
            <p className="text-xs text-slate-300 font-sans leading-relaxed mt-1.5">
              {activePart.detail}
            </p>
          </div>
        </div>

        {/* Onboard Lehim & UART Bus Diagram */}
        <div className="tactical-panel p-3.5 flex-1 flex flex-col gap-2">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2 font-mono text-xs">
            <span className="font-bold text-slate-100 flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5 text-emerald-400" />
              ELEKTRONİK LEHİM &amp; UART VERİ YOLU ŞEMASI
            </span>
            <span className="text-[10px] text-emerald-400">30.5×30.5mm M3 STACK</span>
          </div>

          <div className="bg-[#060a12] rounded-lg border border-slate-800/80 p-2 flex-1 flex items-center justify-center">
            <svg viewBox="0 0 460 185" className="w-full h-[170px] select-none">
              <rect x="12" y="20" width="112" height="56" rx="6" fill="#111a2b" stroke="#f59e0b" strokeWidth="1.5" />
              <text x="68" y="42" textAnchor="middle" fill="#fbbf24" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">45A 4-in-1 ESC</text>
              <text x="68" y="58" textAnchor="middle" fill="#cbd5e1" fontSize="8" fontFamily="JetBrains Mono, monospace">XT60 + DSHOT600</text>

              <rect x="12" y="110" width="112" height="56" rx="6" fill="#111a2b" stroke="#14b8a6" strokeWidth="1.5" />
              <text x="68" y="132" textAnchor="middle" fill="#2dd4bf" fontSize="9" fontFamily="JetBrains Mono, monospace" fontWeight="700">MTF-01 OPTİK+ToF</text>
              <text x="68" y="148" textAnchor="middle" fill="#cbd5e1" fontSize="8" fontFamily="JetBrains Mono, monospace">UART3 · 5V · GND</text>

              <rect x="172" y="38" width="122" height="110" rx="8" fill="#181218" stroke="#ef4444" strokeWidth="1.8" />
              <text x="233" y="62" textAnchor="middle" fill="#fca5a5" fontSize="10" fontFamily="JetBrains Mono, monospace" fontWeight="700">STM32H743 FC</text>
              <text x="233" y="78" textAnchor="middle" fill="#e2e8f0" fontSize="8" fontFamily="JetBrains Mono, monospace">ArduPilot / PX4</text>
              <text x="233" y="98" textAnchor="middle" fill="#38bdf8" fontSize="7.8" fontFamily="JetBrains Mono, monospace">UART1: M10 GPS</text>
              <text x="233" y="114" textAnchor="middle" fill="#22d3ee" fontSize="7.8" fontFamily="JetBrains Mono, monospace" fontWeight="700">UART2: ESP32 MESH</text>
              <text x="233" y="130" textAnchor="middle" fill="#2dd4bf" fontSize="7.8" fontFamily="JetBrains Mono, monospace">UART3: Optik Akış</text>

              <rect x="338" y="20" width="110" height="58" rx="6" fill="#0c192c" stroke="#22d3ee" strokeWidth="1.7" />
              <text x="393" y="42" textAnchor="middle" fill="#22d3ee" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">ESP32-S3 MESH</text>
              <text x="393" y="58" textAnchor="middle" fill="#34d399" fontSize="8" fontFamily="JetBrains Mono, monospace">ESP-NOW 2.4GHz</text>

              <rect x="338" y="110" width="110" height="56" rx="6" fill="#111a2b" stroke="#38bdf8" strokeWidth="1.5" />
              <text x="393" y="132" textAnchor="middle" fill="#38bdf8" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">u-blox M10 GPS</text>
              <text x="393" y="148" textAnchor="middle" fill="#cbd5e1" fontSize="8" fontFamily="JetBrains Mono, monospace">TX/RX + Pusula</text>

              <line x1="124" y1="48" x2="172" y2="68" stroke="#f59e0b" strokeWidth="2" />
              <line x1="124" y1="138" x2="172" y2="122" stroke="#14b8a6" strokeWidth="1.8" />
              <line x1="294" y1="82" x2="338" y2="49" stroke="#22d3ee" strokeWidth="2.2" />
              <line x1="294" y1="118" x2="338" y2="138" stroke="#38bdf8" strokeWidth="1.8" />
            </svg>
          </div>
        </div>
      </div>
    </div>
  )
}
