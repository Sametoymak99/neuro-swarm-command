import React, { useState } from 'react'
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Clock,
  Flame,
  Globe,
  HeartHandshake,
  Network,
  Play,
  ShieldCheck,
  Sliders,
  Target,
  Users,
  Wrench,
} from 'lucide-react'

const MASTER_VISUAL_STEPS = [
  {
    step: '01',
    title: 'Beyin Sinyali & OpenBCI Başlık',
    hotspotX: '12%',
    hotspotY: '45%',
    tag: 'NÖRO-ALGILAMA',
    simpleDesc:
      'Operatör, kafa derisine temas eden 8 adet güvenli sensöre sahip başlığı takar. Sistem düşünceleri okumaz; yalnızca el/ayak hareketi hayal edildiğinde oluşan doğal elektriksel ritim değişimlerini ve yorgunluk/stres seviyesini ölçer.',
    techDesc:
      'OpenBCI Cyton (TI ADS1299 24-bit ADC, 250 Hz) üzerinden C3, Cz, C4 motor korteks ve Fp1, Fp2, F3, F4, Pz prefrontal/parietal kanallarından mikrovolt (µV) çözünürlüğünde ham EEG akışı alınır; empedans ve kopma Watchdog ile denetlenir.',
  },
  {
    step: '02',
    title: 'Gürültü Temizleme & Kişisel Kalibrasyon',
    hotspotX: '27%',
    hotspotY: '46%',
    tag: 'SİNYAL İŞLEME & SNN',
    simpleDesc:
      'Her insanın beyin ritmi parmak izi gibi farklıdır. 30 saniyelik hızlı kalibrasyonla sistem operatörü tanır, ortam parazitlerini temizler ve sinyali biyolojik beynin çalışma mantığına benzeyen Spiking Neural Network (SNN) yapay zekasına iletir.',
    techDesc:
      'Sıfır-fazlı 50 Hz Notch ve 8–30 Hz Mu/Beta + 4–8 Hz Theta Bandpass filtreleri uygulanır. Hibrit Rate/Delta kodlayıcı sinyali 0/1 spike trenlerine çevirir; PhysioNet verisiyle eğitilmiş (%94.3) snnTorch LIF katmanları klasik ağlara göre %95+ daha az enerji harcar.',
  },
  {
    step: '03',
    title: 'Bilişsel Güvenlik Kapısı (>%80 Koruması)',
    hotspotX: '27%',
    hotspotY: '62%',
    tag: 'İNSAN-AI GÜVENLİĞİ',
    simpleDesc:
      'Saha operasyonlarında panik, aşırı yorgunluk veya dikkat dağılması kazalara yol açabilir. Operatörün zihinsel yükü %80 sınırını aştığı anda sistem hatalı komutları kilitler ve sürüyü otomatik olarak güvenli yapay zeka korumasına alır.',
    techDesc:
      'Prefrontal Theta/Yüksek-Beta oranını izleyen LIF bilişsel yük kafası L_cog > %80 tespit ettiğinde deterministik güvenlik anahtarı BCI_LOCKED bayrağını kaldırır ve otopilotlara MAV_CMD_AI_SHIELD_OVERRIDE yayınlar.',
  },
  {
    step: '04',
    title: 'Yer İstasyonu Telemetri Kulesi',
    hotspotX: '33%',
    hotspotY: '28%',
    tag: 'RF UPLINK',
    simpleDesc:
      'Onaylanan tek bir üst seviye görev komutu ("Bölgeyi Tara", "Merkezde Toplan", "Üsse Dön"), yerdeki kompakt anten kulesinden gökyüzündeki Lider İHA\'ya milisaniyeler içinde kablosuz olarak iletilir.',
    techDesc:
      '15 drona ayrı ayrı yerden paket göndermek yerine bant genişliğini koruyan "Tek Uplink -> Sürü Dağıtım" mimarisi kullanılır. Standart ikili MAVLink v2 (0xFD + CRC16) çerçeveleri UDP / 915MHz SiK / ESP-NOW köprüsüyle iletilir.',
  },
  {
    step: '05',
    title: 'Lider İHA & Dronlar Arası P2P Mesh Ağ',
    hotspotX: '54%',
    hotspotY: '32%',
    tag: 'SELF-HEALING MESH',
    simpleDesc:
      'Gökyüzündeki dronlar internet veya baz istasyonuna ihtiyaç duymaz; havada kendi aralarında kablosuz bir örgü (Mesh) ağ kurarak birbirleriyle konuşur. Lider dron arızalanırsa en yakın yedek dron saniyeler içinde yeni lider seçilir.',
    techDesc:
      'Her İHA üzerindeki ESP32-S3 modülü 2.4 GHz ESP-NOW P2P protokolü (<3 ms gecikme) ile yerel NED konum ve hız vektörlerini komşularıyla paylaşır. Heartbeat kaybında batarya ve merkezilik skoruna göre otonom lider seçimi (Leader Election) yapılır.',
  },
  {
    step: '06',
    title: '15 Otonom İHA Saha Taraması & Görev İcrası',
    hotspotX: '78%',
    hotspotY: '48%',
    tag: 'BOIDS SÜRÜ ZEKA',
    simpleDesc:
      'Operatör tek tek joystick kullanmak zorunda kalmaz; kuş sürüsü gibi davranan 15 otonom İHA dağlık araziye ve birbirine çarpmadan geniş vadileri tarar, hedefi bulduğunda etrafında kenetlenir.',
    techDesc:
      'Dağıtık Reynolds Boids kuvvetleri (Ayrılma, Hizalanma, Birleşme + Arazi Yüksekliği Kaçınma) 3D hedef vektörlerini üretir; her İHA üzerindeki STM32H743 otopilot 400 Hz PID ve DSHOT600 ile fırçasız motorları sürer.',
  },
]

const SECTOR_USE_CASES = [
  {
    id: 'RESCUE',
    icon: HeartHandshake,
    badge: 'AFET & SİVİL SAVUNMA',
    title: 'Deprem, Çığ ve Arama-Kurtarma Operasyonları',
    problem:
      'Afet anında baz istasyonları çöker; kurtarma ekiplerinin elleri ekipmanla doludur ve yoğun stres altında tek tek drone uçurmak imkansızdır.',
    solution:
      'Tek bir arama-kurtarma uzmanı ellerini kullanmadan 15 termal/optik İHA\'yı enkaz veya dağ vadisine yayar (SEARCH). Operatör yorulduğunda sürü kendi kendini korur ve baz istasyonu olmadan ESP-NOW mesh ile görüntü/konum aktarır.',
    demoScenario: 'SEARCH',
    impactMetric: '15x Daha Hızlı Alan Taraması',
  },
  {
    id: 'WILDFIRE',
    icon: Flame,
    badge: 'ÇEVRE & İKLİM KORUMA',
    title: 'Orman Yangını Erken Tespit ve Sıcak Nokta Çemberi',
    problem:
      'Yoğun duman altında tekil İHA\'lar rüzgar koridorlarını ve gizli sıçrama noktalarını aynı anda takip edemez.',
    solution:
      'Sürü geniş orman hattını otonom tarar; termal sensör bir kıvılcım yakaladığında GATHER komutuyla V-yörüngesinde odaklanarak yangın yayılım sınırını anlık haritalar.',
    demoScenario: 'GATHER',
    impactMetric: '< 4 Dakika Sıcak Nokta Tespiti',
  },
  {
    id: 'INFRASTRUCTURE',
    icon: Globe,
    badge: 'ENERJİ & AKILLI TARIM',
    title: 'Yüksek Gerilim Hatları, Rüzgar Türbini ve Tarım Denetimi',
    problem:
      'Yüzlerce kilometrelik enerji hatları ve geniş tarım arazilerinin manuel denetimi haftalar sürer ve yüksek maliyetlidir.',
    solution:
      'Özel üretim uzun menzilli T700 karbon İHA sürüsü, otonom çarpışma önleme ile hat boyunca paralel koridor uçuşu yapar ve görev sonunda tek komutla (RTL) şarj üssüne iner.',
    demoScenario: 'RTL',
    impactMetric: '%72 Operasyon Maliyeti Düşüşü',
  },
  {
    id: 'ACCESSIBILITY',
    icon: Users,
    badge: 'ERİŞİLEBİLİRLİK & BİLİM',
    title: 'Engelsiz Nöro-Robotik Kontrol ve Akademik Ar-Ge',
    problem:
      'Motor hareket kısıtlılığı bulunan bireyler için geleneksel kumanda ve klavye tabanlı robotik arayüzler erişilebilir değildir.',
    solution:
      '30 saniyelik kişiye özel kalibrasyon ve düşük enerjili SNN mimarisi sayesinde fiziksel kas hareketine gerek kalmadan karmaşık 3D fiziksel sistemlerin doğrudan beyin ritimleriyle yönetilmesini sağlar.',
    demoScenario: 'HOLD',
    impactMetric: '%94.3 PhysioNet Doğrulama Skoru',
  },
]

const PROJECT_STAGES = [
  {
    phase: 'AŞAMA 01',
    status: 'TAMAMLANDI',
    statusTone: 'done',
    timeline: 'Faz 1 · Çekirdek Altyapı',
    title: 'SNN-BCI Motoru, DSP Filtreleme & 3D Boids Simülasyonu',
    deliverables: [
      'BrainFlow 8-kanal 250 Hz veri akışı ve 50 Hz Notch + 8–30 Hz Bandpass DSP hattı',
      '30 saniyelik kişiye özel Resting-State kalibrasyon algoritması',
      '15 otonom İHA çarpışma ve arazi kaçınmalı 3D Boids uçuş fiziği',
    ],
  },
  {
    phase: 'AŞAMA 02',
    status: 'TAMAMLANDI',
    statusTone: 'done',
    timeline: 'Faz 2 · Gerçek Veri & Köprü',
    title: 'PhysioNet İnsan EEG Eğitimi (%94.3) & MAVLink / ESP-NOW Köprüsü',
    deliverables: [
      'PhysioNet EEGBCI insan kayıtlarıyla snnTorch LIF BPTT eğitimi (snn_weights.pth)',
      '%80 Bilişsel Aşırı Yüklenme güvenlik kapısı ve otomatik AI Otonomi devri',
      'pymavlink ikili MAVLink v2 paketleyici ve dronlar arası P2P Mesh topolojisi',
    ],
  },
  {
    phase: 'AŞAMA 03',
    status: 'AKTİF İNŞA FAZI',
    statusTone: 'active',
    timeline: 'Faz 3 · İlk Fiziksel İHA',
    title: 'Özel 3.5" / 5" Karbon Sürü Dronu Üretimi & Kapalı Alan Testi',
    deliverables: [
      'T700 karbon şasi, STM32H743 otopilot, 45A 4-in-1 ESC ve fırçasız motor montajı',
      'ESP32-S3 P2P Mesh kartının TELEM2 (921600 baud) üzerinden otopilota entegrasyonu',
      'MTF-01 Optical Flow + ToF lazer sensörü ile GPS\'siz kapalı salonda otonom sabitleme',
    ],
  },
  {
    phase: 'AŞAMA 04',
    status: 'SIRADAKİ ADIM',
    statusTone: 'upcoming',
    timeline: 'Faz 4 · Nöro-Donanım Testi',
    title: 'OpenBCI Cyton + Ultracortex Başlık ile Canlı Operatör Uçuşu',
    deliverables: [
      '8 kuru taraklı elektrodun C3, Cz, C4, Fp1, Fp2, F3, F4, Pz noktalarına yerleşimi',
      'config.py üzerinde tek satırlık BOARD_MODE = "CYTON" geçişi ve Watchdog saha testi',
      'Hibrit BCI yükseltmesi: Çene sıkma (EMG) Acil Durdurma ve SSVEP bakışla bölge seçimi',
    ],
  },
  {
    phase: 'AŞAMA 05',
    status: 'SAHA HEDEFİ',
    statusTone: 'upcoming',
    timeline: 'Faz 5 · Çoklu Sürü & Mesh',
    title: '5–15 Adet Fiziksel Sürü Uçuşu & Otonom Lider Seçimi (Self-Healing)',
    deliverables: [
      'Çoklu İHA üretim serisi ve açık arazide u-blox M10 GPS ile Boids formasyon uçuşu',
      'Lider İHA (ALPHA-01) devre dışı kaldığında RELAY-02\'nin havada otonom lider seçilmesi',
      'Gerçek stres/yorgunluk senaryosunda güvenli irtifa koruma çemberinin saha doğrulaması',
    ],
  },
  {
    phase: 'AŞAMA 06',
    status: 'ÜRÜNLEŞME VİZYONU',
    statusTone: 'upcoming',
    timeline: 'Faz 6 · Uçtan Uca Ürün',
    title: 'Gömülü Edge-AI Görüntü İşleme & Bilgisayarsız Giyilebilir SNN Kaskı',
    deliverables: [
      'Lider İHA üzerinde gömülü AI kamera ile otomatik kazazede/yangın tespiti ve hedef paylaşımı',
      'SNN modelinin doğrudan kask üzerindeki düşük güçlü çipe taşınarak dizüstü bilgisayarın kaldırılması',
      'Arama-kurtarma kurumları ve teknoloji fonları için saha sertifikasyonu ve seri üretim paketi',
    ],
  },
]

const FAQ_ITEMS = [
  {
    q: 'Sistem operatörün aklından geçen özel düşünceleri okuyor mu?',
    a: 'Hayır. EEG (Elektroensefalografi) düşünceleri veya kelimeleri okumaz; yalnızca sağ/sol el hareketi hayal edildiğinde motor kortekste oluşan doğal 8–30 Hz elektriksel ritim değişimlerini ve ön lobdaki zihinsel yorgunluk/odaklanma yoğunluğunu ölçer.',
  },
  {
    q: 'Operatörün dikkati dağılırsa, paniklerse veya başlık çıkarsa dronlar düşer mi?',
    a: 'Hayır, projenin en güçlü farkı çift katmanlı güvenliktir: (1) Bilişsel yük %80\'i aşarsa BCI komutları kilitlenir ve sürü yapay zeka otonomisiyle yüksek irtifa koruma çemberine geçer; (2) Kablosuz başlık koparsa Watchdog sürüyü anında güvenli havada bekleme (HOLD) moduna alır.',
  },
  {
    q: 'Afet bölgesinde internet veya baz istasyonu yoksa dronlar nasıl haberleşiyor?',
    a: 'Dronlar hücresel şebekeye veya Wi-Fi modeme ihtiyaç duymaz. Her dronun üzerindeki ESP32-S3 modülü, ESP-NOW 2.4 GHz Peer-to-Peer protokolüyle havada kendi örgü (Mesh) ağını kurar ve 3 milisaniyenin altında gecikmeyle birbirine konum aktarır.',
  },
  {
    q: 'Neden klasik Yapay Sinir Ağları (ANN) yerine Spiking Neural Network (SNN) kullanıldı?',
    a: 'Klasik ağlar her milisaniyede binlerce çarpma işlemi yaparak yüksek pil harcar. SNN ise insan beynindeki nöronlar gibi yalnızca anlamlı bir sinyal darbesi (spike) geldiğinde ateşlenir; bu sayede %90\'ın üzerinde enerji tasarrufu sağlar ve giyilebilir kask çiplerinde çalışabilir.',
  },
]

export default function PlatformWebsite({
  telemetry = {},
  onOpenStudio,
  onOpenDroneLab,
  onSelectScenario,
}) {
  const [selectedStepIdx, setSelectedStepIdx] = useState(0)
  const [explainMode, setExplainMode] = useState('SIMPLE') // 'SIMPLE' | 'TECH'
  const [activeSectorId, setActiveSectorId] = useState('RESCUE')
  const [swarmSize, setSwarmSize] = useState(15)
  const [openFaqIdx, setOpenFaqIdx] = useState(0)
  const [hwVisualTab, setHwVisualTab] = useState('REAL') // 'REAL' | 'CAD'
  const [heroShowcase, setHeroShowcase] = useState('ARCH') // 'ARCH' | 'DRONE' | 'CAD'

  const currentStep = MASTER_VISUAL_STEPS[selectedStepIdx]
  const activeSector =
    SECTOR_USE_CASES.find((s) => s.id === activeSectorId) || SECTOR_USE_CASES[0]

  // Dynamic Swarm Scale & Budget Calculator formulas
  const unitDroneUsd = 195
  const bciKitUsd = 650
  const totalBudgetUsd = swarmSize * unitDroneUsd + bciKitUsd
  const coverageKm2 = (swarmSize * 0.42).toFixed(1)
  const relayRangeKm = (0.35 + Math.ceil(swarmSize / 3) * 0.28).toFixed(1)

  const handleLaunchScenario = (scen) => {
    if (onSelectScenario) onSelectScenario(scen)
    if (onOpenStudio) onOpenStudio()
  }

  const heroMeta = {
    ARCH: {
      src: '/assets/system_architecture.jpg',
      alt: 'Neuro-Swarm Beyinden Gökyüzüne Uçtan Uca Sistem Mimarisi',
      label: 'Uçtan Uca Sistem Mimarisi · BrainFlow → SNN → ESP-NOW → 15 İHA',
    },
    DRONE: {
      src: '/assets/custom_drone.jpg',
      alt: 'T700 Karbon 4 Motorlu Özel Sürü İHA Prototipi',
      label: 'Gerçek 4 Motorlu Prototip · T700 Karbon + STM32H743 + ESP32-S3',
    },
    CAD: {
      src: '/assets/drone_cad_blueprint.jpg',
      alt: 'SolidWorks / AutoCAD Ortografik Teknik Mühendislik Paftası',
      label: 'Üretim CAD Paftası · ISO A3 Ölçülendirilmiş Gövde & Pervane Çizimi',
    },
  }[heroShowcase]

  return (
    <div className="h-full w-full overflow-y-auto bg-[#05080f] text-slate-200 scroll-smooth">
      {/* ================================================================= */}
      {/* 1. EDITORIAL AEROSPACE HERO & FULL-WIDTH INTERACTIVE SHOWCASE     */}
      {/* ================================================================= */}
      <section className="relative border-b border-white/[0.06] bg-[radial-gradient(ellipse_at_top,_rgba(14,165,233,0.11)_0%,_transparent_58%)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 pt-12 sm:pt-16 pb-14 text-center">
          <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-white/[0.04] border border-white/[0.09] text-[11px] font-medium text-cyan-300 tracking-wide">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            PhysioNet %94.3 · snnTorch Nöromorfik AI · ESP32-S3 P2P Mesh
          </div>

          <h2 className="mt-6 text-4xl sm:text-5xl lg:text-[56px] font-extrabold tracking-[-0.035em] text-white leading-[1.06] max-w-4xl mx-auto">
            Düşünce Hızında Sürü Komutası.{' '}
            <span className="bg-gradient-to-r from-cyan-300 via-sky-400 to-emerald-300 bg-clip-text text-transparent">
              Stres Anında Otonom Güvence.
            </span>
          </h2>

          <p className="mt-5 text-base sm:text-lg text-slate-400 leading-relaxed max-w-2xl mx-auto">
            Tek bir operatörün ellerini kullanmadan{' '}
            <strong className="text-slate-100 font-semibold">15 otonom İHA sürüsünü</strong>{' '}
            beyin sinyalleriyle yönetmesini sağlayan; dronların havada kendi aralarında{' '}
            <strong className="text-slate-100 font-semibold">P2P Mesh ağ</strong> kurduğu ve
            aşırı zihinsel yükte (<strong>&gt;%80</strong>) kontrolü otonom yapay zekaya
            devreden nöro-robotik platform.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onOpenStudio}
              className="px-6 py-3 rounded-full bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-sm font-bold tracking-tight transition-all shadow-[0_0_30px_rgba(34,211,238,0.28)] cursor-pointer inline-flex items-center gap-2"
            >
              <Play className="w-4 h-4 fill-current" />
              Canlı 3D Sürü Stüdyosunu Aç
            </button>
            <a
              href="#adim-adim-sistem"
              className="px-6 py-3 rounded-full bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.1] text-slate-100 text-sm font-medium transition-colors inline-flex items-center gap-2"
            >
              Adım Adım Mimari
              <ArrowRight className="w-4 h-4 text-cyan-400" />
            </a>
            <button
              type="button"
              onClick={onOpenDroneLab}
              className="px-5 py-3 rounded-full bg-transparent hover:bg-white/[0.04] border border-white/[0.08] text-slate-300 text-sm font-medium transition-colors cursor-pointer"
            >
              3D Drone CAD Lab
            </button>
          </div>

          {/* Full-Width Editorial Showcase Frame */}
          <div className="mt-11 rounded-2xl bg-[#090f1a]/90 border border-white/[0.08] p-2.5 sm:p-3 shadow-[0_24px_80px_rgba(0,0,0,0.65)] text-left">
            <div className="flex flex-wrap items-center justify-between gap-3 px-2 pb-2.5">
              <div className="inline-flex items-center gap-1 p-1 rounded-full bg-white/[0.04] border border-white/[0.07]">
                {[
                  { id: 'ARCH', label: 'Sistem Mimarisi' },
                  { id: 'DRONE', label: 'Gerçek Prototip' },
                  { id: 'CAD', label: 'Teknik CAD' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setHeroShowcase(tab.id)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer ${
                      heroShowcase === tab.id
                        ? 'bg-cyan-400 text-slate-950 font-semibold shadow-sm'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="hidden sm:flex items-center gap-4 text-xs font-mono text-slate-400">
                <span>
                  MOD:{' '}
                  <strong className="text-cyan-300">
                    {telemetry.swarm_command || 'SEARCH'}
                  </strong>
                </span>
                <span>
                  YÜK:{' '}
                  <strong className="text-emerald-300">
                    %{Number(telemetry.cognitive_load || 24).toFixed(1)}
                  </strong>
                </span>
                <span>
                  MESH:{' '}
                  <strong className="text-amber-300">
                    {telemetry.drone_bridge?.mesh_summary?.active_links || 19} Hat
                  </strong>
                </span>
              </div>
            </div>

            <div className="relative overflow-hidden rounded-xl border border-white/[0.06] bg-[#04070d]">
              <img
                src={heroMeta.src}
                alt={heroMeta.alt}
                className="w-full max-h-[500px] object-cover block"
              />
              <div className="absolute bottom-3 left-3 bg-[#05080f]/80 backdrop-blur-md border border-white/[0.1] rounded-full px-3.5 py-1 text-xs text-slate-200">
                {heroMeta.label}
              </div>
            </div>
          </div>

          {/* Clean Typographic KPI Strip (No Boxy Borders) */}
          <div className="mt-10 pt-8 border-t border-white/[0.07] grid grid-cols-2 sm:grid-cols-4 gap-6 text-left">
            <div>
              <div className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                %94.3
              </div>
              <div className="text-xs text-slate-400 mt-1">
                PhysioNet İnsan EEG Doğruluğu
              </div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-extrabold tracking-tight text-emerald-400">
                -%95.4
              </div>
              <div className="text-xs text-slate-400 mt-1">
                Nöromorfik SNN Enerji Tasarrufu
              </div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-extrabold tracking-tight text-cyan-300">
                &lt; 3 ms
              </div>
              <div className="text-xs text-slate-400 mt-1">
                ESP-NOW Dronlar Arası Mesh
              </div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-extrabold tracking-tight text-amber-300">
                15 İHA
              </div>
              <div className="text-xs text-slate-400 mt-1">
                Otonom Boids &amp; Lider Seçimi
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* 2. STEP-BY-STEP END-TO-END VISUAL ARCHITECTURE EXPLORER           */}
      {/* ================================================================= */}
      <section
        id="adim-adim-sistem"
        className="border-b border-[#182334] py-14 px-4 sm:px-8 max-w-7xl mx-auto"
      >
        <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
          <div>
            <div className="text-xs font-mono text-cyan-400 uppercase tracking-wider">
              BEYİNDEN GÖKYÜZÜNE 6 ADIMDA ÇALIŞMA MANTIĞI
            </div>
            <h3 className="text-2xl sm:text-3xl font-bold text-slate-50 mt-1">
              Adım Adım Sistemin Tamamı Nasıl Çalışır?
            </h3>
          </div>

          {/* Dual Audience Toggle: Plain Turkish vs Deep Engineering */}
          <div className="flex items-center gap-1 bg-[#0b111c] border border-[#1e2c42] p-1 font-mono text-xs">
            <button
              type="button"
              onClick={() => setExplainMode('SIMPLE')}
              className={`px-3 py-1.5 cursor-pointer transition-colors ${
                explainMode === 'SIMPLE'
                  ? 'bg-cyan-500/20 border border-cyan-400/60 text-cyan-200 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              HERKES İÇİN SADE ANLATIM
            </button>
            <button
              type="button"
              onClick={() => setExplainMode('TECH')}
              className={`px-3 py-1.5 cursor-pointer transition-colors ${
                explainMode === 'TECH'
                  ? 'bg-amber-500/20 border border-amber-400/60 text-amber-200 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              MÜHENDİSLİK &amp; MATEMATİK DETAYI
            </button>
          </div>
        </div>

        {/* Interactive Annotated Master System Illustration */}
        <div className="grid grid-cols-1 xl:grid-cols-[1.35fr_1fr] gap-6 items-start">
          <div className="relative bg-[#090e17] border border-[#1e2c42] p-2">
            <div className="relative w-full overflow-hidden">
              <img
                src="/assets/system_architecture.jpg"
                alt="Adım Adım Sistem Mimarisi — Operatör, OpenBCI, SNN, Yer Anteni ve 15 İHA Mesh Ağı"
                className="w-full h-auto block"
              />

              {/* 6 Interactive Numbered Hotspots directly on the Master Visual */}
              {MASTER_VISUAL_STEPS.map((st, idx) => {
                const isSel = idx === selectedStepIdx
                return (
                  <button
                    key={st.step}
                    type="button"
                    onClick={() => setSelectedStepIdx(idx)}
                    style={{ left: st.hotspotX, top: st.hotspotY }}
                    className={`-translate-x-1/2 -translate-y-1/2 absolute w-8 h-8 sm:w-9 sm:h-9 rounded-full font-mono text-xs font-bold flex items-center justify-center transition-transform cursor-pointer border-2 ${
                      isSel
                        ? 'scale-125 bg-cyan-400 text-slate-950 border-white shadow-lg'
                        : 'bg-[#080d16]/90 text-cyan-300 border-cyan-400/80 hover:scale-110'
                    }`}
                    title={st.title}
                  >
                    {st.step}
                  </button>
                )
              })}
            </div>
            <div className="px-2 pt-2 pb-1 flex items-center justify-between text-xs font-mono text-slate-400">
              <span>Görsel üzerindeki 01–06 numaralı noktalara tıklayarak akışı adım adım inceleyin.</span>
              <span className="text-cyan-300 font-semibold">ADIM {currentStep.step}/06</span>
            </div>
          </div>

          {/* Step Selector & Selected Step Deep Explanation Card */}
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono text-xs">
              {MASTER_VISUAL_STEPS.map((st, idx) => {
                const isSel = idx === selectedStepIdx
                return (
                  <button
                    key={st.step}
                    type="button"
                    onClick={() => setSelectedStepIdx(idx)}
                    className={`p-2.5 border text-left cursor-pointer transition-colors ${
                      isSel
                        ? 'bg-[#101c2e] border-cyan-400 text-slate-100'
                        : 'bg-[#0a101a] hover:bg-[#0f1726] border-[#1b273a] text-slate-400'
                    }`}
                  >
                    <div className="text-cyan-400 font-bold">ADIM {st.step}</div>
                    <div className="text-[11px] font-semibold truncate mt-0.5">
                      {st.title}
                    </div>
                  </button>
                )
              })}
            </div>

            <div className="bg-[#0b111c] border border-[#22324a] p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="px-2.5 py-0.5 bg-cyan-500/15 border border-cyan-400/40 font-mono text-xs text-cyan-300 font-semibold">
                  ADIM {currentStep.step} · {currentStep.tag}
                </span>
                <span className="text-xs font-mono text-slate-400">
                  {explainMode === 'SIMPLE' ? 'Genel İzleyici Modu' : 'Teknik Mimari Modu'}
                </span>
              </div>

              <h4 className="text-xl font-bold text-slate-100">
                {currentStep.title}
              </h4>

              <p className="text-sm text-slate-300 leading-relaxed">
                {explainMode === 'SIMPLE'
                  ? currentStep.simpleDesc
                  : currentStep.techDesc}
              </p>

              <div className="pt-3 border-t border-[#192538] flex items-center justify-between">
                <button
                  type="button"
                  onClick={() =>
                    setSelectedStepIdx(
                      (selectedStepIdx - 1 + MASTER_VISUAL_STEPS.length) %
                        MASTER_VISUAL_STEPS.length
                    )
                  }
                  className="px-3 py-1.5 bg-[#0f1726] border border-[#22324a] text-xs font-mono text-slate-300 cursor-pointer"
                >
                  ← ÖNCEKİ ADIM
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedStepIdx(
                      (selectedStepIdx + 1) % MASTER_VISUAL_STEPS.length
                    )
                  }
                  className="px-3 py-1.5 bg-cyan-500/20 border border-cyan-400/60 text-xs font-mono text-cyan-200 font-semibold cursor-pointer"
                >
                  SONRAKİ ADIM →
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* 3. MULTI-SECTOR REAL-WORLD IMPACT (APPEALING TO ALL AUDIENCES)    */}
      {/* ================================================================= */}
      <section
        id="kullanim-alanlari"
        className="border-b border-[#182334] bg-[#070b12] py-14 px-4 sm:px-8"
      >
        <div className="max-w-7xl mx-auto">
          <div className="max-w-2xl mb-8">
            <div className="text-xs font-mono text-emerald-400 uppercase tracking-wider">
              TOPLUMSAL FAYDA VE SEKTÖREL UYGULAMALAR
            </div>
            <h3 className="text-2xl sm:text-3xl font-bold text-slate-50 mt-1">
              Kimler İçin, Hangi Sorunları Çözüyor?
            </h3>
            <p className="text-sm text-slate-400 mt-2">
              Neuro-Swarm yalnızca bir laboratuvar deneyi değil; afet yönetiminden
              iklim korumaya, endüstriyel denetimden engelsiz erişilebilirliğe kadar
              dört kritik alanda doğrudan görev yapmak üzere tasarlandı.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-6">
            <div className="flex flex-col gap-2">
              {SECTOR_USE_CASES.map((sec) => {
                const Icon = sec.icon
                const isSel = sec.id === activeSectorId
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => setActiveSectorId(sec.id)}
                    className={`p-3.5 border text-left cursor-pointer transition-all flex items-start gap-3 ${
                      isSel
                        ? 'bg-[#101b2d] border-cyan-400 text-slate-100'
                        : 'bg-[#0b111c] hover:bg-[#0e1624] border-[#1b273a] text-slate-300'
                    }`}
                  >
                    <Icon
                      className={`w-5 h-5 shrink-0 mt-0.5 ${
                        isSel ? 'text-cyan-400' : 'text-slate-400'
                      }`}
                    />
                    <div>
                      <div className="text-[10px] font-mono text-cyan-400 font-semibold">
                        {sec.badge}
                      </div>
                      <div className="text-sm font-bold mt-0.5">{sec.title}</div>
                    </div>
                  </button>
                )
              })}
            </div>

            <div className="bg-[#0b111c] border border-[#1e2d44] p-6 flex flex-col justify-between gap-5">
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#19263a] pb-3">
                  <span className="font-mono text-xs text-cyan-300 font-bold">
                    {activeSector.badge}
                  </span>
                  <span className="px-2.5 py-1 bg-emerald-950/60 border border-emerald-500/40 font-mono text-xs text-emerald-300 font-semibold">
                    ETKİ: {activeSector.impactMetric}
                  </span>
                </div>

                <h4 className="text-xl sm:text-2xl font-bold text-slate-100">
                  {activeSector.title}
                </h4>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                  <div className="bg-[#080d16] border border-[#1a2638] p-4">
                    <div className="text-xs font-mono font-bold text-amber-300 mb-1.5">
                      SAHADAKİ MEVCUT SORUN
                    </div>
                    <p className="text-sm text-slate-300 leading-relaxed">
                      {activeSector.problem}
                    </p>
                  </div>
                  <div className="bg-[#080d16] border border-cyan-500/30 p-4">
                    <div className="text-xs font-mono font-bold text-cyan-300 mb-1.5">
                      NEURO-SWARM ÇÖZÜMÜ
                    </div>
                    <p className="text-sm text-slate-300 leading-relaxed">
                      {activeSector.solution}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#19263a]">
                <span className="text-xs text-slate-400 font-mono">
                  Bu senaryoyu 3D Sürü Stüdyosunda canlı olarak deneyimleyin:
                </span>
                <button
                  type="button"
                  onClick={() => handleLaunchScenario(activeSector.demoScenario)}
                  className="px-4 py-2 bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400 text-cyan-200 font-mono text-xs font-bold cursor-pointer inline-flex items-center gap-2"
                >
                  <Play className="w-3.5 h-3.5" />
                  BU SENARYOYU 3D SAHNEDE BAŞLAT ({activeSector.demoScenario})
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* 4. CUSTOM DRONE HARDWARE & INTERACTIVE DEPLOYMENT CALCULATOR      */}
      {/* ================================================================= */}
      <section
        id="donanim-ve-maliyet"
        className="border-b border-[#182334] py-14 px-4 sm:px-8 max-w-7xl mx-auto"
      >
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
          <div className="tactical-panel p-3.5 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2 font-mono text-xs">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setHwVisualTab('REAL')}
                  className={`px-3 py-1 rounded-md border cursor-pointer transition-colors ${
                    hwVisualTab === 'REAL'
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 font-bold'
                      : 'bg-[#0c1320] border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  GERÇEK PROTOTİP FOTOĞRAFI
                </button>
                <button
                  type="button"
                  onClick={() => setHwVisualTab('CAD')}
                  className={`px-3 py-1 rounded-md border cursor-pointer transition-colors ${
                    hwVisualTab === 'CAD'
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200 font-bold'
                      : 'bg-[#0c1320] border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  TEKNİK CAD PAFTASI (DRONE-X4-001)
                </button>
              </div>
            </div>

            <img
              src={
                hwVisualTab === 'REAL'
                  ? '/assets/custom_drone.jpg'
                  : '/assets/drone_cad_blueprint.jpg'
              }
              alt={
                hwVisualTab === 'REAL'
                  ? 'Gerçek 5-inç 3K Karbon Sürü İHA Prototipi'
                  : 'DRONE-X4-001 Ortografik ve İzometrik Mühendislik CAD Çizimi'
              }
              className="w-full h-auto block rounded-lg border border-[#19263a]"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs font-mono text-slate-400">
              <span>
                {hwVisualTab === 'REAL'
                  ? '3K Karbon X-Şasi · STM32 FC · XT60 · Çift SMA Anten'
                  : 'Üst Plan · Yan Kesit · 3D İzometrik Tel Kafes (±0.1mm)'}
              </span>
              <button
                type="button"
                onClick={onOpenDroneLab}
                className="text-cyan-300 hover:text-cyan-200 font-bold cursor-pointer inline-flex items-center gap-1"
              >
                <Wrench className="w-3.5 h-3.5" />
                ETKİLEŞİMLİ 3D CAD LAB&apos;DA AÇ →
              </button>
            </div>
          </div>

          {/* Interactive Swarm Deployment & Budget Estimator */}
          <div className="flex flex-col gap-4">
            <div className="text-xs font-mono text-amber-400 uppercase tracking-wider">
              YERLİ &amp; MODÜLER DONANIM EKOSİSTEMİ
            </div>
            <h3 className="text-2xl sm:text-3xl font-bold text-slate-50">
              Kendi Dronumuzu Üretiyoruz: Ölçeklenebilir Sürü Hesaplayıcısı
            </h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              Kapalı kutu ticari dronlar yerine, her parçası tarafımızdan
              tasarlanan açık mimarili <strong>T700 karbon sürü İHA</strong> ve{' '}
              <strong>OpenBCI 8-kanal başlık</strong> kullanıyoruz. İhtiyaca göre
              sürü büyüklüğünü kaydırarak saha kapasitesini ve prototip bütçesini
              hesaplayın:
            </p>

            <div className="bg-[#0b111c] border border-[#1e2d44] p-5 flex flex-col gap-4 font-mono">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 text-slate-200 font-bold">
                  <Sliders className="w-4 h-4 text-cyan-400" />
                  HEDEF SÜRÜ BÜYÜKLÜĞÜ (İHA SAYISI)
                </span>
                <span className="text-lg font-bold text-cyan-300">
                  {swarmSize} OTONOM İHA
                </span>
              </div>

              <input
                type="range"
                min="3"
                max="30"
                step="1"
                value={swarmSize}
                onChange={(e) => setSwarmSize(Number(e.target.value))}
                className="w-full accent-cyan-400 cursor-pointer"
              />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                <div className="bg-[#080d16] border border-[#1a2638] p-3">
                  <div className="text-[10px] text-slate-400">ANLIK TARAMA ALANI</div>
                  <div className="text-base font-bold text-emerald-300 mt-1">
                    {coverageKm2} km² / uçuş
                  </div>
                </div>
                <div className="bg-[#080d16] border border-[#1a2638] p-3">
                  <div className="text-[10px] text-slate-400">P2P MESH MENZİLİ</div>
                  <div className="text-base font-bold text-cyan-300 mt-1">
                    ~{relayRangeKm} km Röle Hattı
                  </div>
                </div>
                <div className="bg-[#080d16] border border-[#1a2638] p-3">
                  <div className="text-[10px] text-slate-400">TAHMİNİ DONANIM BOM</div>
                  <div className="text-base font-bold text-amber-300 mt-1">
                    ~${totalBudgetUsd.toLocaleString('en-US')}
                  </div>
                </div>
              </div>
              <div className="text-[11px] text-slate-400">
                * Hesaplamaya {swarmSize}x Özel Üretim İHA (~$195/birim: Karbon şasi,
                STM32 FC, 45A ESC, ESP32-S3 Mesh, M10 GPS, MTF-01) + 1x OpenBCI 8-Kanal
                EEG Kiti dahildir.
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* 5. 6-STAGE PROJECT ROADMAP ("PROJENİN AŞAMALARI")                 */}
      {/* ================================================================= */}
      <section
        id="proje-asamalari"
        className="border-b border-[#182334] bg-[#070b12] py-14 px-4 sm:px-8"
      >
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
            <div>
              <div className="text-xs font-mono text-cyan-400 uppercase tracking-wider">
                MÜHENDİSLİK VE ÜRETİM TAKVİMİ
              </div>
              <h3 className="text-2xl sm:text-3xl font-bold text-slate-50 mt-1">
                Projenin Aşamaları ve Geliştirme Yol Haritası
              </h3>
            </div>
            <div className="flex items-center gap-3 font-mono text-xs">
              <span className="inline-flex items-center gap-1.5 text-emerald-400">
                <CheckCircle2 className="w-4 h-4" /> 2 Aşama Tamamlandı
              </span>
              <span className="inline-flex items-center gap-1.5 text-cyan-300">
                <Clock className="w-4 h-4" /> Aşama 03 Aktif
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {PROJECT_STAGES.map((item) => {
              const isDone = item.statusTone === 'done'
              const isActive = item.statusTone === 'active'
              return (
                <div
                  key={item.phase}
                  className={`p-5 border flex flex-col justify-between gap-4 ${
                    isActive
                      ? 'bg-[#0e192b] border-cyan-400'
                      : isDone
                      ? 'bg-[#0b121e] border-emerald-500/40'
                      : 'bg-[#0a0f18] border-[#1b273a]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between font-mono text-xs">
                      <span className="font-bold text-slate-200">{item.phase}</span>
                      <span
                        className={`px-2 py-0.5 text-[10px] font-semibold border ${
                          isDone
                            ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-300'
                            : isActive
                            ? 'bg-cyan-950/70 border-cyan-400 text-cyan-200'
                            : 'bg-slate-900 border-slate-700 text-slate-400'
                        }`}
                      >
                        {item.status}
                      </span>
                    </div>

                    <div className="text-[11px] font-mono text-slate-400 mt-2">
                      {item.timeline}
                    </div>
                    <h4 className="text-base font-bold text-slate-100 mt-1">
                      {item.title}
                    </h4>

                    <ul className="mt-3 flex flex-col gap-2 text-xs text-slate-300">
                      {item.deliverables.map((d, dIdx) => (
                        <li key={dIdx} className="flex items-start gap-2 leading-relaxed">
                          <span
                            className={`w-1.5 h-1.5 rounded-full mt-1.5 shrink-0 ${
                              isDone
                                ? 'bg-emerald-400'
                                : isActive
                                ? 'bg-cyan-400'
                                : 'bg-slate-600'
                            }`}
                          />
                          <span>{d}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* 6. PROACTIVE EXTRA MODULES & FAQ FOR GENERAL VISITORS & JURIES    */}
      {/* ================================================================= */}
      <section className="py-14 px-4 sm:px-8 max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-10">
        {/* Next-Gen Innovations Added */}
        <div className="flex flex-col gap-4">
          <div className="text-xs font-mono text-cyan-400 uppercase tracking-wider">
            FARK YARATAN İLERİ TEKNOLOJİ MODÜLLERİ
          </div>
          <h3 className="text-2xl font-bold text-slate-50">
            Sistemi Üst Seviyeye Taşıyan Ekstra Yetenekler
          </h3>

          <div className="flex flex-col gap-3">
            <div className="bg-[#0b111c] border border-[#1d2b40] p-4 flex items-start gap-3">
              <Network className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-bold text-slate-100">
                  Self-Healing Otonom Lider Seçimi (Kendi Kendini Onaran Sürü)
                </div>
                <p className="text-xs text-slate-300 leading-relaxed mt-1">
                  Lider İHA (ALPHA-01) sinyal kaybeder veya bataryası biterse,
                  ESP-NOW mesh ağı içindeki en yüksek enerjili röle dronu (RELAY-02)
                  otomatik olarak liderliği devralır. (3D Stüdyoda canlı test edilebilir!)
                </p>
              </div>
            </div>

            <div className="bg-[#0b111c] border border-[#1d2b40] p-4 flex items-start gap-3">
              <Target className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-bold text-slate-100">
                  Hibrit SSVEP Bakış Hedefleme + Çene EMG Acil Freni
                </div>
                <p className="text-xs text-slate-300 leading-relaxed mt-1">
                  Motor hayaline ek olarak ekrandaki frekans etiketli bölgelere
                  bakarak noktasal hedef seçimi ve çift çene sıkma kası sinyaliyle
                  150 milisaniyede donanımsal Acil Durdurma (HOLD) kilidi.
                </p>
              </div>
            </div>

            <div className="bg-[#0b111c] border border-[#1d2b40] p-4 flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-bold text-slate-100">
                  UWB (Ultra-Wideband) Kapalı Alan Hassas Konumlandırma
                </div>
                <p className="text-xs text-slate-300 leading-relaxed mt-1">
                  GPS olmayan bina içi, tünel veya maden arama-kurtarma görevlerinde
                  DW3000 UWB modülleri ve MTF-01 optik akış füzyonu ile 10 cm
                  hassasiyette çarpışmasız sürü uçuşu.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Interactive FAQ Accordion */}
        <div className="flex flex-col gap-4">
          <div className="text-xs font-mono text-emerald-400 uppercase tracking-wider">
            GÜVENLİK, ETİK VE MERAK EDİLENLER
          </div>
          <h3 className="text-2xl font-bold text-slate-50">
            Sıkça Sorulan Sorular
          </h3>

          <div className="flex flex-col gap-2.5">
            {FAQ_ITEMS.map((f, idx) => {
              const isOpen = openFaqIdx === idx
              return (
                <div
                  key={idx}
                  className="bg-[#0b111c] border border-[#1d2b40] overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaqIdx(isOpen ? -1 : idx)}
                    className="w-full p-4 text-left flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <span className="text-sm font-semibold text-slate-100">
                      {f.q}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-cyan-400 shrink-0 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-4 pb-4 text-xs sm:text-sm text-slate-300 leading-relaxed border-t border-[#182436] pt-3">
                      {f.a}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* Footer CTA */}
      <footer className="border-t border-[#182334] bg-[#05080d] py-8 px-4 sm:px-8">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4 font-mono text-xs text-slate-400">
          <div>
            <strong className="text-slate-200">NEURO-SWARM COMMAND</strong> · Açık
            Mimarili Bilişsel SNN-BCI &amp; Otonom Sürü İHA Platformu
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onOpenStudio}
              className="px-3.5 py-1.5 bg-cyan-500/15 border border-cyan-400/60 text-cyan-200 font-semibold cursor-pointer"
            >
              3D STÜDYOYA GEÇ →
            </button>
          </div>
        </div>
      </footer>
    </div>
  )
}
