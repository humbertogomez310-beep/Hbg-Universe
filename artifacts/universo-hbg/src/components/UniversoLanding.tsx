import { lazy, Suspense, useState } from "react";
import { useHBGConnectivity } from "../hooks/useHBGConnectivity";
import { type ModuleId } from "../core/hbgCore";
import { hbgCore } from "../core/hbgCore";
import { getProfileLevel, readProfileProgress } from "../modules/profileState";

const LazyUniversoModule = lazy(() => import("../modules/universo").then((module) => ({ default: module.UniversoModule })));
const LazyInstallUnified = lazy(() => import("./InstallUnified").then((module) => ({ default: module.InstallUnified })));

interface UniversoLandingProps {
  onSelect: (module: ModuleId) => void;
  onVoiceToggle?: () => void;
  voiceControlsVisible?: boolean;
}

function WolfArtwork() {
  return <svg viewBox="0 0 240 190" role="img" aria-label="Retrato geométrico premium del Lobo Nocturno" className="hbg-wolf-art">
    <defs>
      <linearGradient id="wolf-main" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#e7edf8"/><stop offset=".28" stopColor="#aab8d1"/><stop offset=".62" stopColor="#52617d"/><stop offset="1" stopColor="#151d31"/></linearGradient>
      <linearGradient id="wolf-side" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#b5f4ff"/><stop offset=".45" stopColor="#647dba"/><stop offset="1" stopColor="#252c46"/></linearGradient>
      <linearGradient id="wolf-eye" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#f8ffff"/><stop offset=".45" stopColor="#78e8ff"/><stop offset="1" stopColor="#2b8dff"/></linearGradient>
      <filter id="wolf-bloom"><feGaussianBlur stdDeviation="9"/></filter>
    </defs>
    <ellipse cx="122" cy="151" rx="75" ry="13" fill="#48c9ff" opacity=".18" filter="url(#wolf-bloom)"/>
    <path d="M36 111 18 24 78 57 111 36 143 48 188 18 184 88 211 119 177 155 126 174 76 157 42 132Z" fill="#0a1223" stroke="#7b91b5" strokeWidth="1.6"/>
    <path d="M36 111 18 24 78 57 111 36 143 48 188 18 184 88 211 119 177 155 126 174 76 157 42 132Z" fill="url(#wolf-main)" opacity=".88"/>
    <path d="M18 24 78 57 60 103 36 111Z M188 18 143 48 159 91 184 88Z" fill="url(#wolf-side)" opacity=".82"/>
    <path d="M60 103 92 71 119 82 146 64 174 93 153 111 128 102 103 111 82 121Z" fill="#10182a" stroke="#8798b9" strokeWidth="1.2"/>
    <path d="M64 112 96 98 119 113 142 98 171 109 158 139 126 158 94 143Z" fill="#101827" stroke="#627b9f" strokeWidth="1.3"/>
    <path d="m77 108 30 4-22 10Z M162 107l-30 5 22 10Z" fill="url(#wolf-eye)"/>
    <path d="m112 140 14-7 13 7-13 11Z" fill="#d7e8f5"/>
    <path d="m95 146 31 15 31-15" fill="none" stroke="#7b9dbf" strokeWidth="1.5" opacity=".8"/>
    <path d="M46 82 31 45m145 44 12-42M79 58l40 24 25-34" fill="none" stroke="#d9e5f4" strokeWidth="1.2" opacity=".65"/>
  </svg>;
}

function EnergyCoreArtwork() {
  return <svg viewBox="0 0 320 210" role="img" aria-label="Identidad VIBRA: símbolo musical y ondas de audio" className="hbg-vibra-art">
    <defs>
      <linearGradient id="vibra-mark" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#eafaff"/><stop offset=".42" stopColor="#49ddff"/><stop offset=".78" stopColor="#9b75ff"/><stop offset="1" stopColor="#ed8cff"/></linearGradient>
      <linearGradient id="vibra-wave" x1="0" y1="0" x2="1" y2="0"><stop stopColor="#24cfff" stopOpacity=".12"/><stop offset=".48" stopColor="#6beaff"/><stop offset="1" stopColor="#c16bff" stopOpacity=".16"/></linearGradient>
      <filter id="vibra-halo"><feGaussianBlur stdDeviation="12"/></filter>
    </defs>
    <circle cx="160" cy="91" r="75" fill="none" stroke="#36cfff" strokeWidth="2" opacity=".2"/>
    <circle cx="160" cy="91" r="62" fill="none" stroke="#a76cff" strokeWidth="1.5" opacity=".35"/>
    <circle cx="160" cy="91" r="55" fill="#31cfff" opacity=".1" filter="url(#vibra-halo)"/>
    <path d="M35 111 Q75 110 93 82 T128 91 T160 70 T192 91 T227 82 T285 111" fill="none" stroke="url(#vibra-wave)" strokeWidth="3" strokeLinecap="round"/>
    <path d="M35 126 Q75 125 93 108 T128 114 T160 99 T192 114 T227 108 T285 126" fill="none" stroke="url(#vibra-wave)" strokeWidth="1.5" opacity=".65"/>
    <path d="M104 40 160 153 216 40" fill="none" stroke="#061226" strokeWidth="23" strokeLinejoin="round"/>
    <path d="M104 40 160 153 216 40" fill="none" stroke="url(#vibra-mark)" strokeWidth="14" strokeLinejoin="round"/>
    <path d="M160 18v25m0 97v20" stroke="#b9f7ff" strokeWidth="2" strokeLinecap="round" opacity=".7"/>
  </svg>;
}

function AutoDjArtwork() {
  return <svg viewBox="0 0 320 210" role="img" aria-label="AUTO DJ: audífonos y consola de mezcla" className="hbg-autodj-art">
    <defs>
      <linearGradient id="dj-metal" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#f4fbff"/><stop offset=".35" stopColor="#82dfff"/><stop offset=".72" stopColor="#6477c9"/><stop offset="1" stopColor="#e58bff"/></linearGradient>
      <linearGradient id="dj-deck" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#1c3157"/><stop offset="1" stopColor="#070d1d"/></linearGradient>
      <filter id="dj-glow"><feGaussianBlur stdDeviation="8"/></filter>
    </defs>
    <ellipse cx="160" cy="176" rx="126" ry="17" fill="#19cfff" opacity=".16" filter="url(#dj-glow)"/>
    <path d="M28 126 160 92 292 126 160 166Z" fill="url(#dj-deck)" stroke="#3bcfff" strokeWidth="2"/>
    <path d="M28 126v22l132 39v-21Zm264 0v22l-132 39v-21Z" fill="#091326" stroke="#324c79" strokeWidth="1.2"/>
    <ellipse cx="112" cy="126" rx="42" ry="15" fill="#0a1428" stroke="#75eaff" strokeWidth="2"/>
    <ellipse cx="112" cy="126" rx="27" ry="9" fill="none" stroke="#a978ff" strokeWidth="2"/>
    <circle cx="112" cy="126" r="5" fill="#dffaff"/>
    <g stroke="#7deaff" strokeWidth="3" strokeLinecap="round"><path d="M178 119v27m18-32v30m18-34v27"/></g>
    <g fill="#a8f1ff"><rect x="171" y="151" width="13" height="5" rx="2"/><rect x="190" y="147" width="13" height="5" rx="2"/><rect x="209" y="143" width="13" height="5" rx="2"/></g>
    <path d="M104 86V62a56 56 0 0 1 112 0v24" fill="none" stroke="url(#dj-metal)" strokeWidth="16" strokeLinecap="round"/>
    <rect x="89" y="70" width="31" height="61" rx="14" fill="#101a32" stroke="url(#dj-metal)" strokeWidth="4"/>
    <rect x="200" y="70" width="31" height="61" rx="14" fill="#101a32" stroke="url(#dj-metal)" strokeWidth="4"/>
    <path d="M96 91h17m-17 9h17m94-9h17m-17 9h17" stroke="#69eaff" strokeWidth="2" strokeLinecap="round"/>
    <path d="M145 52h30" stroke="#d8faff" strokeWidth="2" strokeLinecap="round" opacity=".8"/>
  </svg>;
}

function RocketArtwork()() {
  return <svg viewBox="0 0 240 190" role="img" aria-label="Cohete despegando entre nubes"><defs>
    <linearGradient id="rocket-shell" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#fff"/><stop offset=".55" stopColor="#9dbbe9"/><stop offset="1" stopColor="#405a91"/></linearGradient>
    <linearGradient id="rocket-fire" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#d9ffff"/><stop offset=".45" stopColor="#278cff"/><stop offset="1" stopColor="#9d3cff" stopOpacity="0"/></linearGradient>
    <filter id="rocket-glow"><feGaussianBlur stdDeviation="8"/></filter></defs>
    <path d="M20 138q18-29 44-9 20-37 52-5 31-32 57 1 29-18 48 13v30H20Z" fill="#18265a" opacity=".9"/>
    <path d="M91 116q-27 45-5 70l34-25 34 25q22-25-5-70Z" fill="url(#rocket-fire)" filter="url(#rocket-glow)"/>
    <path d="M120 17c-35 27-42 68-31 108l31 25 31-25c11-40 4-81-31-108Z" fill="url(#rocket-shell)" stroke="#e3fbff" strokeWidth="2"/>
    <circle cx="120" cy="75" r="17" fill="#10234d" stroke="#48dfff" strokeWidth="5"/>
    <path d="m91 105-31 38 34-8m55-30 31 38-34-8" fill="#596fa7" stroke="#9fdfff" strokeWidth="2"/>
    <path d="M110 145q-9 34 10 43 19-9 10-43" fill="#45dfff" opacity=".9"/>
    <path d="m49 42 6 15 15 6-15 6-6 15-6-15-15-6 15-6Z M188 28l4 11 11 4-11 4-4 11-4-11-11-4 11-4Z" fill="#d5faff"/>
  </svg>;
}

function CoreArtwork() {
  return <svg viewBox="0 0 240 190" role="img" aria-label="Núcleo HUD HBG"><defs>
    <radialGradient id="core-plasma"><stop stopColor="#fff"/><stop offset=".18" stopColor="#a5f7ff"/><stop offset=".48" stopColor="#21cfff"/><stop offset="1" stopColor="#4a28c9" stopOpacity="0"/></radialGradient>
    <filter id="core-glow"><feGaussianBlur stdDeviation="10"/></filter></defs>
    <circle cx="120" cy="91" r="73" fill="none" stroke="#278dff" strokeWidth="2" opacity=".35"/>
    <ellipse cx="120" cy="91" rx="99" ry="38" fill="none" stroke="#b65aff" strokeWidth="3" transform="rotate(-24 120 91)"/>
    <ellipse cx="120" cy="91" rx="99" ry="38" fill="none" stroke="#3ceaff" strokeWidth="2" transform="rotate(54 120 91)"/>
    <circle cx="120" cy="91" r="49" fill="#1acfff" opacity=".55" filter="url(#core-glow)"/>
    <circle cx="120" cy="91" r="39" fill="url(#core-plasma)"/><circle cx="120" cy="91" r="18" fill="#eaffff"/>
    <path d="M120 22v22m0 94v22M51 91h22m94 0h22" stroke="#a7edff" strokeWidth="3" strokeLinecap="round"/>
    <path d="m74 43 10 10m72 76 10 10m0-96-10 10M84 129l-10 10" stroke="#a77cff" strokeWidth="3"/>
  </svg>;
}

function QrRestaurantArtwork() {
 return <svg viewBox="0 0 240 190" role="img" aria-label="Símbolo QR Restaurant con cubiertos"><defs><linearGradient id="qr-home-glow" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#a5f3fc"/><stop offset=".55" stopColor="#22d3ee"/><stop offset="1" stopColor="#8b5cf6"/></linearGradient></defs><circle cx="120" cy="92" r="78" fill="url(#qr-home-glow)" opacity=".12"/><g fill="none" stroke="url(#qr-home-glow)" strokeWidth="8" strokeLinecap="round"><path d="M48 34h40v40H48zM58 44h20v20H58zM152 34h40v40h-40zM162 44h20v20h-20zM48 110h40v40H48zM58 120h20v20H58z"/><path d="M110 34h16v16h-16zM110 58h16v16h-16zM134 82h16v16h-16zM110 110h16v16h-16zM134 134h16v16h-16zM158 110h34v16h-34zM182 134h10v16h-10z"/></g><path d="M105 32v92m-9-82v28m18-28v28m-9 54v34m-9-34v34m18-34v34M218 30v118" stroke="#f8fafc" strokeWidth="5" strokeLinecap="round" opacity=".9"/></svg>;
}
export function DnaArtwork() {
  return <svg viewBox="0 0 90 160" role="img" aria-label="Hélice de ADN neón" className="hbg-dna"><defs><linearGradient id="dna-gradient" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#f34dff"/><stop offset=".5" stopColor="#9c65ff"/><stop offset="1" stopColor="#27dfff"/></linearGradient><filter id="dna-glow"><feGaussianBlur stdDeviation="4"/></filter></defs>
    <path d="M15 8C78 35 12 112 75 152M75 8C12 35 78 112 15 152" fill="none" stroke="#a44cff" strokeWidth="9" opacity=".55" filter="url(#dna-glow)"/>
    <path d="M15 8C78 35 12 112 75 152M75 8C12 35 78 112 15 152" fill="none" stroke="url(#dna-gradient)" strokeWidth="4" strokeLinecap="round"/>
    {Array.from({length:8},(_,i)=><path key={i} d={`M${18+i*1.8} ${17+i*18}L${72-i*1.8} ${17+i*18}`} stroke="#c7a4ff" strokeWidth="2.5" opacity=".9"/>)}
  </svg>;
}

export function UniversoLanding({ onSelect, onVoiceToggle, voiceControlsVisible = false }: UniversoLandingProps) {
  const connectivity = useHBGConnectivity();
  const [profileProgress] = useState(readProfileProgress);
  const profileLevel = getProfileLevel(profileProgress.xp);
  const [showCore, setShowCore] = useState(false);
  const [showHomeSettings, setShowHomeSettings] = useState(false);
  const [showUnifiedInstall, setShowUnifiedInstall] = useState(false);
  const [search, setSearch] = useState("");
  const connectionLabel = { offline: "SIN CONEXIÓN · FUNCIONES LOCALES", "local-only": "MODO LOCAL · DISPONIBLE", checking: "COMPROBANDO SERVICIOS", online: "SERVICIOS REMOTOS DISPONIBLES", degraded: "SERVICIO REMOTO NO DISPONIBLE" }[connectivity.status];

  if (showCore) return <section className="hbg-landing-core"><Suspense fallback={<div className="hbg-card" role="status">CARGANDO HBG CORE…</div>}><div className="hbg-app-experience-core"><LazyUniversoModule onBack={() => setShowCore(false)} /></div></Suspense></section>;

  const appCards = [
    { id: "instinto", title: "INSTINTO", description: "Descubre tu instinto y tu verdadera esencia.", action: "Explorar", art: <WolfArtwork />, onClick: () => onSelect("instinto" as ModuleId) },
    { id: "vibra", title: "VIBRA", description: "Siente la música, conecta tu energía.", action: "Escuchar", art: <EnergyCoreArtwork />, onClick: () => onSelect("vibra" as ModuleId) },
    { id: "music", title: "UNIVERSO MUSICAL", description: "Accede a tu experiencia musical desde VIBRA.", action: "Escuchar", art: <RocketArtwork />, onClick: () => { hbgCore.setContext("vibra.initialView", "library"); onSelect("vibra" as ModuleId); } },
    { id: "autodj", title: "AUTO DJ", description: "Mezcla y continuidad musical.", action: "Abrir cabina", art: <AutoDjArtwork />, onClick: () => onSelect("autodj") },
    { id: "core", title: "HBG CORE", description: "Tu guía inteligente en todo el universo.", action: "Hablar", art: <CoreArtwork />, onClick: () => setShowCore(true) },
    { id: "restaurant", title: "QR RESTAURANT", description: "Menú, mesas y pedidos locales.", action: "Abrir", art: <QrRestaurantArtwork />, onClick: () => onSelect("restaurant" as ModuleId) },
  ].filter((item) => `${item.title} ${item.description}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));

  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

  return <main className="hbg-universe-landing hbg-home-dashboard">
    <aside className="hbg-home-sidebar">
      <a className="hbg-home-brand" href="#hbg-home-top" aria-label="Universo HBG, inicio"><span className="hbg-home-brand-mark hbg-signature-metal"><svg viewBox="0 0 48 48" role="img" aria-label="Emblema abstracto de la marca HBG"><path d="M24 3 42 13v22L24 45 6 35V13Z" fill="none" stroke="currentColor" strokeWidth="2"/><path d="m24 9 12 7v16l-12 7-12-7V16Zm0 7 6 4v8l-6 4-6-4v-8Z" fill="none" stroke="currentColor" strokeWidth="1.5"/><circle cx="24" cy="24" r="3" fill="currentColor"/></svg></span><span><strong>HBG</strong><small>UNIVERSO HBG</small></span></a>
      <nav aria-label="Navegación principal">
        <button className="is-active" onClick={() => jump("hbg-home-top")}><span>⌂</span><span>Inicio</span></button>
        <button onClick={() => onSelect("instinto")}><span>♧</span><span>INSTINTO<small>Descubre quién eres</small></span></button>
        <button onClick={() => onSelect("vibra")}><span>♫</span><span>VIBRA<small>Tu música, tu energía</small></span></button>
        <button type="button" onClick={() => setShowCore(true)}><span>◉</span><span>HBG CORE<small>ADN digital inteligente</small></span></button>
        <button onClick={() => onSelect("profile")}><span>♙</span><span>Perfil HBG<small>Tu guía inteligente</small></span></button>
        
        
        <button onClick={() => jump("hbg-news")}><span>✧</span><span>Novedades</span></button>
        
        
      </nav>
      <div className="hbg-home-sidebar-bottom">
        <div className="hbg-home-socials" aria-label="Accesos rápidos">
          <button title="Instalar aplicación" onClick={() => setShowUnifiedInstall(true)}>⚙</button><button title="VIBRA" onClick={() => onSelect("vibra")}>♫</button><button title="Explorar módulos" onClick={() => jump("hbg-apps")}>▷</button><button title="Voz HBG" onClick={onVoiceToggle}>✉</button><button title="HBG CORE" onClick={() => setShowCore(true)}>◎</button>
        </div>
      </div>
    </aside>

    <section className="hbg-home-workspace" id="hbg-home-top">
      <header className="hbg-home-topbar">
        <div className="hbg-clean-brand" aria-label="Universo HBG"><strong>UNIVERSO HBG</strong></div>
        <label className="hbg-home-search"><span>⌕</span><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar módulos..." aria-label="Buscar en Universo HBG"/></label>
        <div className="hbg-home-top-actions"><button type="button" className="hbg-home-settings-trigger" aria-label="Ajustes de Universo HBG" aria-expanded={showHomeSettings} title="Ajustes" onClick={() => setShowHomeSettings((open) => !open)}>⚙</button><button aria-label="Abrir HBG CORE" title="Abrir HBG CORE" onClick={() => setShowCore(true)}>▤</button><div className="hbg-home-user"><span className="hbg-home-avatar"><WolfArtwork/></span><span><strong>Lobo Nocturno</strong><small>Explorador HBG</small></span></div></div>
      </header>
      {showHomeSettings && <div className="hbg-home-settings-menu" role="menu" aria-label="Ajustes rápidos de Universo HBG">
        <button type="button" role="menuitem" onClick={() => { setShowUnifiedInstall(true); setShowHomeSettings(false); }}>Instalar aplicación</button>
        <button type="button" role="menuitem" onClick={() => { onVoiceToggle?.(); setShowHomeSettings(false); }}>Controles de voz</button>
        <button type="button" role="menuitem" onClick={() => { setShowCore(true); setShowHomeSettings(false); }}>Abrir HBG CORE</button>
        <button type="button" role="menuitem" onClick={() => { onSelect("profile"); setShowHomeSettings(false); }}>Ver perfil</button>
      </div>}

      <div className="hbg-home-content">
        <div className="hbg-home-hero-row">
        <section className="hbg-home-hero" aria-label="Bienvenida a Universo HBG">
          <div className="hbg-home-hero-scene" aria-hidden="true"><span className="hbg-home-nebula"/><span className="hbg-home-moon"/><span className="hbg-home-mountains"/><span className="hbg-home-lake"/></div>
          <div className="hbg-home-hero-copy"><small>BIENVENIDO A</small><h1>UNIVERSO <strong>HBG</strong></h1><p>Explora. Conecta. Crea. Evoluciona.</p><span className="hbg-home-signature" aria-label="Monograma HBG"><b>HBG</b><i aria-hidden="true"/></span></div>
          
        </section>
        <section className="hbg-home-profile" id="hbg-profile" aria-label="Perfil HBG">
          <div className="hbg-home-profile-heading"><span>✦</span>TU PERFIL HBG</div>
          <div className="hbg-home-profile-main">
            <span className="hbg-home-profile-avatar"><WolfArtwork/></span>
            <span><strong>Lobo Nocturno</strong><small>Nivel {profileLevel.level} · Explorador</small><small>XP acumulados: {profileProgress.xp.toLocaleString("es-MX")} XP</small></span>
          </div>
          <div className="hbg-home-xp-label">
            <span>Experiencia</span>
            <strong>{profileLevel.currentXp.toLocaleString("es-MX")} / {profileLevel.xpForNextLevel.toLocaleString("es-MX")} XP</strong>
          </div>
          <div className="hbg-home-xp-track" role="progressbar" aria-label="Experiencia acumulada del perfil" aria-valuemin={0} aria-valuemax={profileProgress.xp + (profileLevel.xpForNextLevel - profileLevel.currentXp)} aria-valuenow={profileProgress.xp}>
            <i style={{ width: `${(profileProgress.xp / (profileProgress.xp + (profileLevel.xpForNextLevel - profileLevel.currentXp))) * 100}%` }} />
          </div>
          <button type="button" onClick={() => onSelect("profile")}>Ver mi perfil →</button>
        </section>
      </div>

        <section className="hbg-home-app-grid" id="hbg-apps" aria-label="Módulos principales">
          {appCards.map((item) => <button type="button" key={item.id} className={`hbg-home-app-card hbg-home-app-${item.id}`} onClick={item.onClick}><span className="hbg-home-app-copy"><strong>{item.title}</strong><small>{item.description}</small></span><span className="hbg-home-app-art">{item.art}</span><span className="hbg-home-app-cta">{item.action} <b>→</b></span></button>)}
          {appCards.length === 0 && <p role="status" className="hbg-home-empty-search">No encontramos módulos para «{search}».</p>}
        </section>

        <section className="hbg-home-info-grid">
          <article className="hbg-home-info-card hbg-home-adn" id="hbg-dna"><h2><span>✧</span> ADN HBG</h2><div className="hbg-home-adn-visual"><DnaArtwork /></div><div className="hbg-home-dna-rows"><p><i>◇</i><span><b>IDENTIDAD</b><small>Construye tu propio camino.</small></span></p><p><i>⌘</i><span><b>CREATIVIDAD</b><small>Convierte ideas en proyectos.</small></span></p><p><i>↗</i><span><b>EVOLUCIÓN</b><small>Aprende y avanza con cada paso.</small></span></p></div></article>
          <article className="hbg-home-info-card" id="hbg-achievements"><h2><span>✧</span> LOGROS RECIENTES</h2><p className="hbg-home-empty-state">Sin datos aún</p></article>
          <article className="hbg-home-info-card" id="hbg-news"><h2><span>◈</span> NOVEDADES</h2><p className="hbg-home-empty-state">Sin novedades aún</p></article>
          <article className="hbg-home-info-card" id="hbg-community"><h2><span>◉</span> ESTADÍSTICAS</h2><p className="hbg-home-empty-state">Sin datos aún</p></article>
        </section>

        <footer className="hbg-home-core-bar"><span className="hbg-home-core-pulse" aria-hidden="true">◎</span><strong>HBG CORE</strong><span>Hola, soy HBG CORE. ¿En qué puedo ayudarte hoy?</span><button type="button" onClick={() => setShowCore(true)} aria-label="Habla con HBG CORE" title="Habla con HBG CORE">◖)))　Habla con HBG CORE</button></footer>
      </div>
    </section>
    {showUnifiedInstall && <Suspense fallback={<div className="hbg-card" role="status">PREPARANDO INSTALADOR…</div>}><LazyInstallUnified onClose={() => setShowUnifiedInstall(false)}/></Suspense>}
  </main>;
}
