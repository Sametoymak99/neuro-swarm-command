import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import {
  Compass,
  Eye,
  Layers,
  Network,
  Radio,
  ShieldAlert,
  Target,
  X,
} from 'lucide-react'

const DRONE_COUNT = 15
const TRAIL_LENGTH = 24
const TERRAIN_SIZE = 140
const TERRAIN_SEGMENTS = 88
const MAX_MESH_LINES = 36
const MESH_RANGE = 34.0

function getTerrainHeight(x, z) {
  const distFromCenter = Math.hypot(x, z)
  const plateauMask = THREE.MathUtils.smoothstep(distFromCenter, 10.0, 23.0)

  const h1 = Math.sin(x * 0.062) * Math.cos(z * 0.062) * 5.4
  const h2 = Math.sin(x * 0.125 + 1.4) * Math.sin(z * 0.11 - 0.8) * 2.5
  const ridge = Math.abs(Math.cos((x * 0.044 + z * 0.036) * 1.3)) * 2.9 - 1.2
  const rim = Math.pow(Math.min(distFromCenter / 70.0, 1.25), 2.1) * 4.4

  return (h1 + h2 + ridge + rim) * plateauMask - 1.5
}

const MODE_PALETTE = {
  SEARCH: {
    hex: '#06b6d4',
    meshHex: '#22d3ee',
    coneOpacity: 0.14,
    label: 'SEARCH // GENİŞ SAHA KEŞİF & MESH TARAMA',
  },
  GATHER: {
    hex: '#f59e0b',
    meshHex: '#fbbf24',
    coneOpacity: 0.16,
    label: 'GATHER // SIKI V-EKİP & YÜKSEK BANT MESH',
  },
  RTL: {
    hex: '#10b981',
    meshHex: '#34d399',
    coneOpacity: 0.15,
    label: 'RTL // OTONOM ÜS İNİŞ & DİZİLİM',
  },
  HOLD: {
    hex: '#38bdf8',
    meshHex: '#7dd3fc',
    coneOpacity: 0.12,
    label: 'HOLD // HAVA SAHASI KORUMA & RÖLE MODU',
  },
  AI_AUTONOMY_OVERRIDE: {
    hex: '#ef4444',
    meshHex: '#f87171',
    coneOpacity: 0.22,
    label: 'AI OVERRIDE // DAĞITIK KONSENSÜS KORUMA ÇEMBERİ',
  },
}

function ProceduralTerrain({ showWireframe }) {
  const { surfaceGeo, wireGeo } = useMemo(() => {
    const geo = new THREE.PlaneGeometry(
      TERRAIN_SIZE,
      TERRAIN_SIZE,
      TERRAIN_SEGMENTS,
      TERRAIN_SEGMENTS
    )
    geo.rotateX(-Math.PI / 2)

    const pos = geo.attributes.position
    const colors = new Float32Array(pos.count * 3)
    const lowColor = new THREE.Color('#080d15')
    const midColor = new THREE.Color('#101a28')
    const highColor = new THREE.Color('#1d2d44')
    const tmp = new THREE.Color()

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = pos.getZ(i)
      const y = getTerrainHeight(x, z)
      pos.setY(i, y)

      const t = THREE.MathUtils.clamp((y + 3.0) / 12.0, 0, 1)
      if (t < 0.5) tmp.lerpColors(lowColor, midColor, t * 2.0)
      else tmp.lerpColors(midColor, highColor, (t - 0.5) * 2.0)

      colors[i * 3] = tmp.r
      colors[i * 3 + 1] = tmp.g
      colors[i * 3 + 2] = tmp.b
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    geo.computeVertexNormals()
    return { surfaceGeo: geo, wireGeo: geo.clone() }
  }, [])

  return (
    <group>
      <mesh geometry={surfaceGeo} receiveShadow>
        <meshStandardMaterial
          vertexColors
          roughness={0.91}
          metalness={0.09}
          flatShading
        />
      </mesh>
      {showWireframe && (
        <mesh geometry={wireGeo} position={[0, 0.035, 0]}>
          <meshBasicMaterial
            color="#26405c"
            wireframe
            transparent
            opacity={0.34}
          />
        </mesh>
      )}
    </group>
  )
}

/**
 * Tactical Command Base Pad + Ground Mesh Gateway Tower
 */
function BasePad({ activeMode }) {
  const baseY = useMemo(() => getTerrainHeight(0, 0) + 0.06, [])
  const accent = (MODE_PALETTE[activeMode] || MODE_PALETTE.HOLD).hex

  return (
    <group position={[0, baseY, 0]}>
      <mesh position={[0, 0.14, 0]} receiveShadow>
        <cylinderGeometry args={[9.5, 10.6, 0.28, 8]} />
        <meshStandardMaterial color="#0f1724" roughness={0.75} metalness={0.4} />
      </mesh>

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.29, 0]}>
        <ringGeometry args={[8.6, 8.95, 48]} />
        <meshBasicMaterial color={accent} transparent opacity={0.65} />
      </mesh>

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.295, 0]}>
        <ringGeometry args={[4.4, 4.58, 36]} />
        <meshBasicMaterial color="#475569" transparent opacity={0.65} />
      </mesh>

      {/* GCS Ground Telemetry & ESP-NOW Gateway Mast on Pad Rim */}
      <group position={[0, 0.28, -8.2]}>
        <mesh position={[0, 1.4, 0]}>
          <cylinderGeometry args={[0.08, 0.14, 2.8, 8]} />
          <meshStandardMaterial color="#64748b" metalness={0.7} roughness={0.3} />
        </mesh>
        <mesh position={[0, 2.9, 0]}>
          <octahedronGeometry args={[0.32, 0]} />
          <meshBasicMaterial color="#22d3ee" />
        </mesh>
      </group>

      {Array.from({ length: 8 }).map((_, idx) => {
        const ang = (idx / 8) * Math.PI * 2 + Math.PI / 8
        const r = 9.15
        return (
          <mesh
            key={idx}
            position={[Math.cos(ang) * r, 0.36, Math.sin(ang) * r]}
          >
            <boxGeometry args={[0.34, 0.16, 0.34]} />
            <meshBasicMaterial color={accent} />
          </mesh>
        )
      })}
    </group>
  )
}

function computeFormationTarget(index, count, mode, elapsed) {
  const baseGround = getTerrainHeight(0, 0)

  if (mode === 'AI_AUTONOMY_OVERRIDE') {
    const angle = (index / count) * Math.PI * 2 + elapsed * 0.52
    const radius = 25.0 + (index % 2 === 0 ? 1.5 : -1.5)
    const tx = Math.cos(angle) * radius
    const tz = Math.sin(angle) * radius
    const ty = Math.max(getTerrainHeight(tx, tz) + 16.0, 22.5)
    return new THREE.Vector3(tx, ty, tz)
  }

  if (mode === 'SEARCH') {
    const ring = index % 3
    const idxInRing = Math.floor(index / 3)
    const radii = [16.5, 30.5, 44.0]
    const speeds = [0.34, -0.24, 0.18]
    const baseAngle = (idxInRing / 5) * Math.PI * 2 + elapsed * speeds[ring]
    const radius = radii[ring] + Math.sin(elapsed * 0.7 + index) * 3.2
    const tx = Math.cos(baseAngle) * radius
    const tz = Math.sin(baseAngle) * radius
    const ty = getTerrainHeight(tx, tz) + 9.5 + ring * 1.4
    return new THREE.Vector3(tx, ty, tz)
  }

  if (mode === 'GATHER') {
    const headingAngle = elapsed * 0.38
    const centerRadius = 11.0
    const leadX = Math.cos(headingAngle) * centerRadius
    const leadZ = Math.sin(headingAngle) * centerRadius
    const forwardX = -Math.sin(headingAngle)
    const forwardZ = Math.cos(headingAngle)
    const rightX = Math.cos(headingAngle)
    const rightZ = Math.sin(headingAngle)

    const rank = Math.ceil(index / 2)
    const side = index === 0 ? 0 : index % 2 === 1 ? 1 : -1
    const backOffset = -rank * 2.65
    const lateralOffset = side * rank * 2.45

    const tx = leadX + forwardX * backOffset + rightX * lateralOffset
    const tz = leadZ + forwardZ * backOffset + rightZ * lateralOffset
    const ty = Math.max(getTerrainHeight(tx, tz) + 8.5, 13.5 + rank * 0.22)
    return new THREE.Vector3(tx, ty, tz)
  }

  if (mode === 'RTL') {
    if (index === 0) return new THREE.Vector3(0, baseGround + 1.05, 0)
    const innerRing = index <= 6
    const slotCount = innerRing ? 6 : 8
    const slotIdx = innerRing ? index - 1 : index - 7
    const radius = innerRing ? 3.5 : 6.7
    const angle = (slotIdx / slotCount) * Math.PI * 2
    return new THREE.Vector3(
      Math.cos(angle) * radius,
      baseGround + 0.95,
      Math.sin(angle) * radius
    )
  }

  const angle = (index / count) * Math.PI * 2 + elapsed * 0.16
  const radius = 17.5 + (index % 3) * 2.2
  const tx = Math.cos(angle) * radius
  const tz = Math.sin(angle) * radius
  const ty = Math.max(getTerrainHeight(tx, tz) + 9.0, 12.0)
  return new THREE.Vector3(tx, ty, tz)
}

function createInitialBoids() {
  const boids = []
  for (let i = 0; i < DRONE_COUNT; i++) {
    const ang = (i / DRONE_COUNT) * Math.PI * 2
    const r = 16 + (i % 3) * 3
    const x = Math.cos(ang) * r
    const z = Math.sin(ang) * r
    const y = Math.max(getTerrainHeight(x, z) + 10, 12)

    const trailPositions = new Float32Array(TRAIL_LENGTH * 3)
    for (let k = 0; k < TRAIL_LENGTH; k++) {
      trailPositions[k * 3] = x
      trailPositions[k * 3 + 1] = y
      trailPositions[k * 3 + 2] = z
    }
    const trailGeo = new THREE.BufferGeometry()
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3))
    const trailMat = new THREE.LineBasicMaterial({
      color: new THREE.Color('#22d3ee'),
      transparent: true,
      opacity: 0.35,
    })
    const trailLine = new THREE.Line(trailGeo, trailMat)
    trailLine.frustumCulled = false

    boids.push({
      id: i,
      pos: new THREE.Vector3(x, y, z),
      vel: new THREE.Vector3(-Math.sin(ang) * 4, 0, Math.cos(ang) * 4),
      acc: new THREE.Vector3(),
      trailPositions,
      trailGeo,
      trailMat,
      trailLine,
      trailTick: 0,
      peers: [],
    })
  }
  return boids
}

const DRONE_INDICES = Array.from({ length: DRONE_COUNT }, (_, i) => i)
const PACKET_INDICES = Array.from({ length: 18 }, (_, i) => i)
const ARM_OFFSETS = [
  { x: 0.85, z: 0.85, navColor: '#10b981', angle: Math.PI / 4 },   // Front-Right (Green)
  { x: -0.85, z: 0.85, navColor: '#ef4444', angle: -Math.PI / 4 }, // Front-Left (Red)
  { x: 0.85, z: -0.85, navColor: '#38bdf8', angle: -Math.PI / 4 }, // Rear-Right
  { x: -0.85, z: -0.85, navColor: '#38bdf8', angle: Math.PI / 4 }, // Rear-Left
]

/**
 * Detailed Tactical Quadcopter Mesh + Dynamic Inter-Drone Mesh Network & Animated Packets
 */
function BoidsSwarmAndMesh({
  activeMode,
  showMesh,
  selectedDroneIdx,
  onSelectDrone,
  onSelectedTelemetry,
}) {
  const palette = MODE_PALETTE[activeMode] || MODE_PALETTE.HOLD
  const droneRefs = useRef([])
  const bladeRefs = useRef(Array.from({ length: DRONE_COUNT }, () => []))
  const packetRefs = useRef([])
  const trailsGroupRef = useRef(null)
  const meshLinesGroupRef = useRef(null)
  const boidsRef = useRef(null)
  const scratchRef = useRef(null)
  const meshGeoRef = useRef(null)

  if (boidsRef.current === null) {
    boidsRef.current = createInitialBoids()
  }
  if (scratchRef.current === null) {
    scratchRef.current = {
      sep: new THREE.Vector3(),
      ali: new THREE.Vector3(),
      coh: new THREE.Vector3(),
      diff: new THREE.Vector3(),
      seek: new THREE.Vector3(),
      quat: new THREE.Quaternion(),
      euler: new THREE.Euler(0, 0, 0, 'YXZ'),
      targetColor: new THREE.Color(),
      uiTick: 0,
    }
  }
  if (meshGeoRef.current === null) {
    // LineSegments buffer for up to MAX_MESH_LINES P2P links + 1 GCS->Leader uplink
    const positions = new Float32Array((MAX_MESH_LINES + 1) * 2 * 3)
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geo.setDrawRange(0, 0)
    const mat = new THREE.LineBasicMaterial({
      color: new THREE.Color('#22d3ee'),
      transparent: true,
      opacity: 0.48,
    })
    const segments = new THREE.LineSegments(geo, mat)
    segments.frustumCulled = false
    meshGeoRef.current = { positions, geo, mat, segments, activePairs: [] }
  }

  useEffect(() => {
    const tGrp = trailsGroupRef.current
    const mGrp = meshLinesGroupRef.current
    const boids = boidsRef.current
    const mObj = meshGeoRef.current
    if (tGrp && boids) boids.forEach((b) => tGrp.add(b.trailLine))
    if (mGrp && mObj) mGrp.add(mObj.segments)
    return () => {
      if (tGrp && boids) boids.forEach((b) => tGrp.remove(b.trailLine))
      if (mGrp && mObj) mGrp.remove(mObj.segments)
    }
  }, [])

  useFrame((state, rawDelta) => {
    const swarmData = boidsRef.current
    const scratch = scratchRef.current
    const meshObj = meshGeoRef.current
    if (!swarmData || !scratch || !meshObj) return

    const dt = Math.min(rawDelta, 0.05)
    const elapsed = state.clock.getElapsedTime()
    const isRTL = activeMode === 'RTL'
    const isOverride = activeMode === 'AI_AUTONOMY_OVERRIDE'

    const separationDist = isRTL ? 2.6 : 5.2
    const neighborDist = 15.0
    const maxSpeed = isOverride ? 18.5 : activeMode === 'SEARCH' ? 15.5 : 13.0
    const maxForce = 24.0

    scratch.targetColor.set(palette.meshHex)

    // 1. Update Boids Physics & Detailed Quadcopter Transforms
    for (let i = 0; i < DRONE_COUNT; i++) {
      const b = swarmData[i]
      b.acc.set(0, 0, 0)

      scratch.sep.set(0, 0, 0)
      scratch.ali.set(0, 0, 0)
      scratch.coh.set(0, 0, 0)
      let sepCount = 0
      let neighborCount = 0

      for (let j = 0; j < DRONE_COUNT; j++) {
        if (i === j) continue
        const other = swarmData[j]
        const d = b.pos.distanceTo(other.pos)
        if (d > 0.001 && d < separationDist) {
          scratch.diff.subVectors(b.pos, other.pos).normalize().divideScalar(d)
          scratch.sep.add(scratch.diff)
          sepCount++
        }
        if (d < neighborDist) {
          scratch.ali.add(other.vel)
          scratch.coh.add(other.pos)
          neighborCount++
        }
      }

      if (sepCount > 0) {
        scratch.sep.divideScalar(sepCount).multiplyScalar(28.0)
        b.acc.add(scratch.sep)
      }
      if (neighborCount > 0 && !isRTL) {
        scratch.ali.divideScalar(neighborCount).sub(b.vel).multiplyScalar(0.55)
        scratch.coh
          .divideScalar(neighborCount)
          .sub(b.pos)
          .multiplyScalar(activeMode === 'GATHER' ? 0.45 : 0.16)
        b.acc.add(scratch.ali)
        b.acc.add(scratch.coh)
      }

      const target = computeFormationTarget(i, DRONE_COUNT, activeMode, elapsed)
      scratch.seek.subVectors(target, b.pos)
      const distToTarget = scratch.seek.length()
      if (distToTarget > 0.02) {
        const desiredSpeed =
          distToTarget < 6.0 ? maxSpeed * (distToTarget / 6.0) : maxSpeed
        scratch.seek
          .normalize()
          .multiplyScalar(desiredSpeed)
          .sub(b.vel)
          .multiplyScalar(2.35)
        if (scratch.seek.length() > maxForce) {
          scratch.seek.normalize().multiplyScalar(maxForce)
        }
        b.acc.add(scratch.seek)
      }

      const groundNow = getTerrainHeight(b.pos.x, b.pos.z)
      const groundAhead = getTerrainHeight(
        b.pos.x + b.vel.x * 0.65,
        b.pos.z + b.vel.z * 0.65
      )
      const clearance = isRTL && distToTarget < 3.5 ? 0.92 : 4.9
      const safeFloor = Math.max(groundNow, groundAhead) + clearance
      if (b.pos.y < safeFloor) {
        b.acc.y += (safeFloor - b.pos.y) * 26.0
        if (b.vel.y < 0) b.vel.y *= 0.65
      }

      b.vel.addScaledVector(b.acc, dt)
      const speed = b.vel.length()
      if (speed > maxSpeed) b.vel.multiplyScalar(maxSpeed / speed)
      if (isRTL && distToTarget < 0.45) b.vel.multiplyScalar(0.84)
      b.pos.addScaledVector(b.vel, dt)

      const hardFloor = getTerrainHeight(b.pos.x, b.pos.z) + 0.82
      if (b.pos.y < hardFloor) b.pos.y = hardFloor

      const meshGroup = droneRefs.current[i]
      if (meshGroup) {
        meshGroup.position.copy(b.pos)
        const horizSpeed = Math.hypot(b.vel.x, b.vel.z)
        const yaw =
          horizSpeed > 0.35
            ? Math.atan2(b.vel.x, b.vel.z)
            : meshGroup.rotation.y
        const pitch = THREE.MathUtils.clamp(horizSpeed * 0.024, -0.26, 0.28)
        const roll = THREE.MathUtils.clamp(-b.acc.x * 0.018, -0.35, 0.35)
        scratch.euler.set(pitch, yaw, roll)
        scratch.quat.setFromEuler(scratch.euler)
        meshGroup.quaternion.slerp(scratch.quat, 0.16)
      }

      const blades = bladeRefs.current[i]
      if (blades) {
        for (let r = 0; r < blades.length; r++) {
          if (blades[r]) blades[r].rotation.y += dt * (r % 2 === 0 ? 42 : -42)
        }
      }

      b.trailTick++
      b.trailMat.color.lerp(scratch.targetColor, 0.08)
      const arr = b.trailPositions
      if (b.trailTick % 2 === 0) {
        for (let k = 0; k < (TRAIL_LENGTH - 1) * 3; k++) {
          arr[k] = arr[k + 3]
        }
      }
      const last = (TRAIL_LENGTH - 1) * 3
      arr[last] = b.pos.x
      arr[last + 1] = b.pos.y
      arr[last + 2] = b.pos.z
      b.trailGeo.attributes.position.needsUpdate = true
    }

    // 2. Build Real-Time P2P Inter-Drone Mesh Graph + Animated Data Packets
    const linePos = meshObj.positions
    let segCount = 0
    const pairs = []
    for (let i = 0; i < DRONE_COUNT; i++) swarmData[i].peers = []

    if (showMesh) {
      // Uplink 0: GCS Antenna Tower (0, baseY+3.1, -8.2) -> Leader Drone ALPHA-01 (index 0)
      const gcsY = getTerrainHeight(0, 0) + 3.2
      linePos[0] = 0
      linePos[1] = gcsY
      linePos[2] = -8.2
      linePos[3] = swarmData[0].pos.x
      linePos[4] = swarmData[0].pos.y
      linePos[5] = swarmData[0].pos.z
      segCount = 1
      pairs.push({
        ax: 0,
        ay: gcsY,
        az: -8.2,
        bx: swarmData[0].pos.x,
        by: swarmData[0].pos.y,
        bz: swarmData[0].pos.z,
      })

      const seen = new Set()
      for (let i = 0; i < DRONE_COUNT; i++) {
        const cands = []
        for (let j = 0; j < DRONE_COUNT; j++) {
          if (i === j) continue
          cands.push({ j, d: swarmData[i].pos.distanceTo(swarmData[j].pos) })
        }
        cands.sort((a, b) => a.d - b.d)

        for (let k = 0; k < 2; k++) {
          const { j, d } = cands[k]
          if (k > 0 && d > MESH_RANGE) continue
          const key = i < j ? `${i}-${j}` : `${j}-${i}`
          if (seen.has(key) || segCount >= MAX_MESH_LINES) continue
          seen.add(key)

          swarmData[i].peers.push(j + 1)
          swarmData[j].peers.push(i + 1)

          const base = segCount * 6
          const pA = swarmData[i].pos
          const pB = swarmData[j].pos
          linePos[base] = pA.x
          linePos[base + 1] = pA.y
          linePos[base + 2] = pA.z
          linePos[base + 3] = pB.x
          linePos[base + 4] = pB.y
          linePos[base + 5] = pB.z
          segCount++
          pairs.push({
            ax: pA.x,
            ay: pA.y,
            az: pA.z,
            bx: pB.x,
            by: pB.y,
            bz: pB.z,
          })
        }
      }
    }

    meshObj.mat.color.lerp(scratch.targetColor, 0.12)
    meshObj.geo.setDrawRange(0, segCount * 2)
    meshObj.geo.attributes.position.needsUpdate = true

    // Animate Data Packet Pulses traveling along Mesh Links
    for (let pIdx = 0; pIdx < PACKET_INDICES.length; pIdx++) {
      const pktMesh = packetRefs.current[pIdx]
      if (!pktMesh) continue
      if (!showMesh || pairs.length === 0 || pIdx >= pairs.length) {
        pktMesh.visible = false
        continue
      }
      pktMesh.visible = true
      const link = pairs[pIdx % pairs.length]
      const t = (elapsed * (1.4 + (pIdx % 4) * 0.25) + pIdx * 0.19) % 1.0
      const dir = pIdx % 2 === 0 ? t : 1.0 - t
      pktMesh.position.set(
        link.ax + (link.bx - link.ax) * dir,
        link.ay + (link.by - link.ay) * dir,
        link.az + (link.bz - link.az) * dir
      )
    }

    // Report selected drone live telemetry at ~10 Hz
    scratch.uiTick++
    if (
      selectedDroneIdx !== null &&
      onSelectedTelemetry &&
      scratch.uiTick % 6 === 0
    ) {
      const sel = swarmData[selectedDroneIdx]
      if (sel) {
        onSelectedTelemetry({
          id: selectedDroneIdx + 1,
          callsign:
            selectedDroneIdx === 0
              ? 'ALPHA-01 (LİDER)'
              : selectedDroneIdx <= 3
              ? `RELAY-0${selectedDroneIdx + 1}`
              : `SWARM-${String(selectedDroneIdx + 1).padStart(2, '0')}`,
          role:
            selectedDroneIdx === 0
              ? 'Sürü Lideri & Yer İstasyonu Ağ Geçidi'
              : selectedDroneIdx <= 3
              ? 'Birincil ESP-NOW Mesh Rölesi'
              : 'Otonom Görev & Sensör Dronu',
          altitude_m: Math.max(
            0,
            sel.pos.y - getTerrainHeight(sel.pos.x, sel.pos.z)
          ).toFixed(1),
          speed_ms: sel.vel.length().toFixed(1),
          peers: sel.peers,
          battery_v: (16.4 - (selectedDroneIdx % 5) * 0.12).toFixed(2),
        })
      }
    }
  })

  return (
    <group>
      <group ref={trailsGroupRef} />
      <group ref={meshLinesGroupRef} />

      {/* Animated ESP-NOW / MAVLink Data Packets traveling between drones */}
      {PACKET_INDICES.map((pIdx) => (
        <mesh
          key={`pkt-${pIdx}`}
          ref={(el) => {
            packetRefs.current[pIdx] = el
          }}
        >
          <sphereGeometry args={[0.24, 8, 8]} />
          <meshBasicMaterial color={pIdx === 0 ? '#fde047' : palette.meshHex} />
        </mesh>
      ))}

      {/* 15 High-Detail Tactical Quadcopter UAVs */}
      {DRONE_INDICES.map((idx) => {
        const isLeader = idx === 0
        const isSelected = selectedDroneIdx === idx

        return (
          <group
            key={`uav-${idx}`}
            scale={isLeader ? 1.22 : 1.02}
            ref={(el) => {
              droneRefs.current[idx] = el
            }}
            onClick={(e) => {
              e.stopPropagation()
              if (onSelectDrone) onSelectDrone(idx)
            }}
          >
            {/* Carbon-Fiber Sculpted Fuselage Core */}
            <mesh castShadow>
              <boxGeometry args={[0.68, 0.24, 1.25]} />
              <meshStandardMaterial
                color={isLeader ? '#1e293b' : '#151e2c'}
                roughness={0.35}
                metalness={0.75}
              />
            </mesh>

            {/* Upper Avionics Canopy + Flight Controller Shield */}
            <mesh position={[0, 0.17, -0.05]}>
              <boxGeometry args={[0.46, 0.14, 0.72]} />
              <meshStandardMaterial
                color="#0f172a"
                roughness={0.3}
                metalness={0.8}
              />
            </mesh>

            {/* Status / Mode LED Strip on Canopy */}
            <mesh position={[0, 0.25, -0.05]}>
              <boxGeometry args={[0.28, 0.05, 0.42]} />
              <meshBasicMaterial color={isLeader ? '#fde047' : palette.hex} />
            </mesh>

            {/* Nose EO/IR Optical & Thermal Gimbal Turret */}
            <mesh position={[0, -0.08, 0.62]}>
              <sphereGeometry args={[0.19, 12, 12]} />
              <meshStandardMaterial
                color="#090d16"
                roughness={0.15}
                metalness={0.9}
              />
            </mesh>
            <mesh position={[0, -0.08, 0.78]}>
              <sphereGeometry args={[0.07, 8, 8]} />
              <meshBasicMaterial color="#38bdf8" />
            </mesh>

            {/* GPS M10 Mast & ESP-NOW Omni Antenna */}
            <mesh position={[0, 0.34, -0.28]}>
              <cylinderGeometry args={[0.14, 0.14, 0.06, 12]} />
              <meshStandardMaterial color="#334155" metalness={0.6} roughness={0.4} />
            </mesh>
            <mesh position={[0.16, 0.38, -0.36]}>
              <cylinderGeometry args={[0.02, 0.02, 0.38, 6]} />
              <meshBasicMaterial color="#94a3b8" />
            </mesh>

            {/* 4 Carbon Arms + Brushless Motor Bells + Spinning Dual-Blade Props + Nav LEDs */}
            {ARM_OFFSETS.map((arm, aIdx) => (
              <group key={aIdx}>
                {/* Carbon Tube Arm */}
                <mesh
                  position={[arm.x * 0.5, 0.02, arm.z * 0.5]}
                  rotation={[0, arm.angle, 0]}
                >
                  <boxGeometry args={[0.11, 0.07, 1.22]} />
                  <meshStandardMaterial
                    color="#334155"
                    metalness={0.65}
                    roughness={0.4}
                  />
                </mesh>

                {/* Brushless Motor Stator Bell */}
                <mesh position={[arm.x, 0.09, arm.z]}>
                  <cylinderGeometry args={[0.15, 0.15, 0.14, 12]} />
                  <meshStandardMaterial
                    color={isLeader ? '#eab308' : '#64748b'}
                    metalness={0.85}
                    roughness={0.25}
                  />
                </mesh>

                {/* Navigation Strobe LED under Motor Pod */}
                <mesh position={[arm.x, -0.03, arm.z]}>
                  <sphereGeometry args={[0.065, 8, 8]} />
                  <meshBasicMaterial color={arm.navColor} />
                </mesh>

                {/* Translucent Rotor Disc Blur + Spinning Carbon Propeller Blade */}
                <mesh
                  position={[arm.x, 0.17, arm.z]}
                  rotation={[-Math.PI / 2, 0, 0]}
                >
                  <ringGeometry args={[0.12, 0.56, 20]} />
                  <meshBasicMaterial
                    color={palette.meshHex}
                    transparent
                    opacity={0.26}
                    side={THREE.DoubleSide}
                  />
                </mesh>
                <group
                  position={[arm.x, 0.175, arm.z]}
                  ref={(el) => {
                    bladeRefs.current[idx][aIdx] = el
                  }}
                >
                  <mesh>
                    <boxGeometry args={[1.08, 0.015, 0.085]} />
                    <meshBasicMaterial color="#cbd5e1" />
                  </mesh>
                </group>
              </group>
            ))}

            {/* Leader Halo or Selected Target Reticle Ring */}
            {(isLeader || isSelected) && (
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
                <ringGeometry
                  args={[isSelected ? 1.65 : 1.45, isSelected ? 1.82 : 1.56, 32]}
                />
                <meshBasicMaterial
                  color={isSelected ? '#22d3ee' : '#fde047'}
                  transparent
                  opacity={0.85}
                  side={THREE.DoubleSide}
                />
              </mesh>
            )}

            {/* Volumetric Ground Sensor Scan Cone */}
            <mesh position={[0, -3.6, 0]}>
              <coneGeometry args={[2.5, 7.0, 20, 1, true]} />
              <meshBasicMaterial
                color={palette.hex}
                transparent
                opacity={palette.coneOpacity}
                side={THREE.DoubleSide}
                depthWrite={false}
              />
            </mesh>
          </group>
        )
      })}
    </group>
  )
}

function CameraPresetController({ preset, controlsRef }) {
  const { camera } = useThree()

  useEffect(() => {
    if (!preset) return
    if (preset.mode === 'PERSPECTIVE') camera.position.set(0, 36, 58)
    else if (preset.mode === 'TOPDOWN') camera.position.set(0, 84, 0.1)
    else if (preset.mode === 'BASE') camera.position.set(20, 14, 22)
    if (controlsRef.current) {
      controlsRef.current.target.set(0, 5, 0)
      controlsRef.current.update()
    }
  }, [preset, camera, controlsRef])

  return null
}

export default function SwarmScene({
  swarmCommand = 'HOLD',
  aiOverride = false,
  droneCount = 15,
  meshSummary = {},
}) {
  const effectiveMode = aiOverride ? 'AI_AUTONOMY_OVERRIDE' : swarmCommand
  const palette = MODE_PALETTE[effectiveMode] || MODE_PALETTE.HOLD
  const controlsRef = useRef(null)

  const [cameraPreset, setCameraPreset] = useState({ mode: 'PERSPECTIVE', seq: 0 })
  const [showWireframe, setShowWireframe] = useState(true)
  const [showMesh, setShowMesh] = useState(true)
  const [selectedDroneIdx, setSelectedDroneIdx] = useState(0)
  const [selectedUavInfo, setSelectedUavInfo] = useState({
    id: 1,
    callsign: 'ALPHA-01 (LİDER)',
    role: 'Sürü Lideri & Yer İstasyonu Ağ Geçidi',
    altitude_m: '12.4',
    speed_ms: '8.2',
    peers: [2, 3, 6],
    battery_v: '16.40',
  })

  const activeLinks = meshSummary?.active_links ?? 19
  const avgRssi = meshSummary?.avg_rssi_dbm ?? -58.4
  const meshLatency = meshSummary?.mesh_latency_ms ?? 3.4

  return (
    <div className="relative w-full h-full bg-[#06090f] overflow-hidden select-none">
      <Canvas
        camera={{ position: [0, 36, 58], fov: 45, near: 0.5, far: 340 }}
        dpr={[1, 1.75]}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        onPointerMissed={() => setSelectedDroneIdx(null)}
      >
        <color attach="background" args={['#06090f']} />
        <fog attach="fog" args={['#06090f', 68, 160]} />

        <ambientLight intensity={0.72} />
        <directionalLight position={[35, 68, 30]} intensity={1.25} color="#e0f2fe" />
        <directionalLight position={[-42, 32, -28]} intensity={0.42} color="#38bdf8" />

        <ProceduralTerrain showWireframe={showWireframe} />
        <BasePad activeMode={effectiveMode} />
        <BoidsSwarmAndMesh
          activeMode={effectiveMode}
          showMesh={showMesh}
          selectedDroneIdx={selectedDroneIdx}
          onSelectDrone={setSelectedDroneIdx}
          onSelectedTelemetry={setSelectedUavInfo}
        />

        <OrbitControls
          ref={controlsRef}
          target={[0, 5, 0]}
          maxPolarAngle={Math.PI / 2 - 0.05}
          minDistance={14}
          maxDistance={120}
          enableDamping
          dampingFactor={0.07}
        />
        <CameraPresetController preset={cameraPreset} controlsRef={controlsRef} />
      </Canvas>

      {/* Top-Center Floating Swarm & Mesh Network Status Pill */}
      <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 flex flex-wrap items-center justify-center gap-2 px-3 py-1.5 bg-[#090e17]/85 backdrop-blur-md border border-[#1e2c42] font-mono text-[11px]">
        <span
          className="inline-flex items-center gap-1.5 font-bold"
          style={{ color: palette.hex }}
        >
          <span
            className="w-2 h-2 rounded-full"
            style={{ backgroundColor: palette.hex }}
          />
          {palette.label}
        </span>
        <span className="text-slate-600">|</span>
        <span className="text-cyan-300 inline-flex items-center gap-1">
          <Network className="w-3.5 h-3.5" />
          ESP-NOW MESH: <strong>{activeLinks} AKTİF BAĞ</strong> ({avgRssi} dBm ·{' '}
          {meshLatency} ms)
        </span>
        <span className="text-slate-600 hidden sm:inline">|</span>
        <span className="text-slate-300 hidden sm:inline">
          SÜRÜ: <strong>{droneCount}/15 İHA</strong>
        </span>
        {aiOverride && (
          <span className="bg-red-950/90 border border-red-500/60 text-red-200 px-2 py-0.5 inline-flex items-center gap-1 font-semibold">
            <ShieldAlert className="w-3 h-3 text-red-400" />
            OTONOM KORUMA
          </span>
        )}
      </div>

      {/* Bottom-Right Selected Drone Mesh & Hardware Inspector Card */}
      {selectedDroneIdx !== null && selectedUavInfo && (
        <div className="absolute bottom-16 right-3 w-72 bg-[#090e17]/90 backdrop-blur-md border border-cyan-500/40 p-3 font-mono text-xs shadow-2xl">
          <div className="flex items-center justify-between border-b border-[#1b283b] pb-1.5">
            <div className="flex items-center gap-1.5 text-cyan-300 font-bold">
              <Target className="w-3.5 h-3.5" />
              <span>{selectedUavInfo.callsign}</span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedDroneIdx(null)}
              className="text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="text-[10px] text-slate-400 mt-1">
            {selectedUavInfo.role}
          </div>
          <div className="grid grid-cols-3 gap-1.5 mt-2 text-[10px]">
            <div className="bg-[#0d1422] border border-[#1d2a3f] p-1.5">
              <div className="text-slate-500">İRTİFA</div>
              <div className="text-slate-100 font-bold">{selectedUavInfo.altitude_m} m</div>
            </div>
            <div className="bg-[#0d1422] border border-[#1d2a3f] p-1.5">
              <div className="text-slate-500">HIZ</div>
              <div className="text-slate-100 font-bold">{selectedUavInfo.speed_ms} m/s</div>
            </div>
            <div className="bg-[#0d1422] border border-[#1d2a3f] p-1.5">
              <div className="text-slate-500">4S LiPo</div>
              <div className="text-emerald-400 font-bold">{selectedUavInfo.battery_v}V</div>
            </div>
          </div>
          <div className="mt-2 pt-1.5 border-t border-[#1b283b] flex items-center justify-between text-[10px]">
            <span className="text-slate-400 inline-flex items-center gap-1">
              <Radio className="w-3 h-3 text-cyan-400" /> P2P MESH KOMŞULARI:
            </span>
            <span className="text-cyan-300 font-semibold">
              {selectedUavInfo.peers?.length
                ? selectedUavInfo.peers.map((p) => `U${String(p).padStart(2, '0')}`).join(', ')
                : 'TARANIYOR'}
            </span>
          </div>
        </div>
      )}

      {/* Top-Right Camera, Mesh Network & Topography Controls */}
      <div className="absolute top-14 right-3 flex flex-col gap-1 bg-[#090e17]/88 border border-[#1d2736] p-1 backdrop-blur-md">
        <button
          id="toggle-mesh-btn"
          type="button"
          onClick={() => setShowMesh((v) => !v)}
          className={`px-2.5 py-1 text-[10px] font-mono tracking-wide transition-colors cursor-pointer flex items-center gap-1.5 ${
            showMesh
              ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/50 font-semibold'
              : 'text-slate-400 hover:text-slate-200 border border-transparent'
          }`}
          title="Dronlar Arası P2P ESP-NOW Mesh İletişim Ağını Göster/Gizle"
        >
          <Network className="w-3 h-3" />
          MESH AĞI
        </button>
        <button
          id="cam-perspective-btn"
          type="button"
          onClick={() =>
            setCameraPreset((p) => ({ mode: 'PERSPECTIVE', seq: p.seq + 1 }))
          }
          className={`px-2.5 py-1 text-[10px] font-mono tracking-wide transition-colors cursor-pointer flex items-center gap-1.5 ${
            cameraPreset.mode === 'PERSPECTIVE'
              ? 'bg-slate-800 text-cyan-300 border border-cyan-500/40'
              : 'text-slate-400 hover:text-slate-200 border border-transparent'
          }`}
        >
          <Eye className="w-3 h-3" />
          3D AÇI
        </button>
        <button
          id="cam-topdown-btn"
          type="button"
          onClick={() =>
            setCameraPreset((p) => ({ mode: 'TOPDOWN', seq: p.seq + 1 }))
          }
          className={`px-2.5 py-1 text-[10px] font-mono tracking-wide transition-colors cursor-pointer flex items-center gap-1.5 ${
            cameraPreset.mode === 'TOPDOWN'
              ? 'bg-slate-800 text-cyan-300 border border-cyan-500/40'
              : 'text-slate-400 hover:text-slate-200 border border-transparent'
          }`}
        >
          <Compass className="w-3 h-3" />
          KUŞBAKIŞI
        </button>
        <button
          id="toggle-wireframe-btn"
          type="button"
          onClick={() => setShowWireframe((v) => !v)}
          className={`px-2.5 py-1 text-[10px] font-mono tracking-wide transition-colors cursor-pointer flex items-center gap-1.5 ${
            showWireframe
              ? 'bg-slate-800 text-slate-200 border border-slate-600/60'
              : 'text-slate-500 hover:text-slate-300 border border-transparent'
          }`}
        >
          <Layers className="w-3 h-3" />
          TOPOGRAFYA
        </button>
      </div>
    </div>
  )
}
