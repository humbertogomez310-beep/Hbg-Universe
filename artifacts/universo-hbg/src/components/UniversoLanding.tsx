import { lazy, Suspense, useState, useEffect, useRef } from "react";
import { useHBGConnectivity } from "../hooks/useHBGConnectivity";
import { type ModuleId } from "../core/hbgCore";
import { hbgCore } from "../core/hbgCore";
import { getProfileLevel, recordUniverseVisit, readProfileProgress } from "../modules/profileState";

function HomeAppArtwork({ id }: { id: string }) {
  const artworkPrefix = `hbg-${id}`;
  if (id === "vibra" || id === "music") {
    return <span className="hbg-home-app-art hbg-home-app-art-vibra" aria-hidden="true">
      <svg viewBox="0 0 240 140" focusable="false">
        <defs><linearGradient id={`${artworkPrefix}-glow`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#e879f9"/><stop offset=".55" stopColor="#8b5cf6"/><stop offset="1" stopColor="#22d3ee"/></linearGradient><radialGradient id={`${artworkPrefix}-vinyl-sheen`}><stop stopColor="#1b1740"/><stop offset=".68" stopColor="#080d20"/><stop offset="1" stopColor="#27345c"/></radialGradient></defs>
        <circle cx="151" cy="68" r="54" fill={`url(#${artworkPrefix}-vinyl-sheen)`} stroke="#49c8ef" strokeOpacity=".65" strokeWidth="2"/>
        {Array.from({length:8},(_,i)=><circle key={i} cx="151" cy="68" r={17+i*4.4} fill="none" stroke="#8b91d8" strokeOpacity=".24" strokeWidth="1"/>)}
        <circle cx="151" cy="68" r="8" fill="#d8b4fe"/><rect x="27" y="18" width="112" height="104" rx="13" fill="#11122f" stroke={`url(#${artworkPrefix}-glow)`} strokeWidth="2.5"/>
        <path d="M83 39v46a13 13 0 1 1-7-11V49l35-8v34a13 13 0 1 1-7-11V34Z" fill="none" stroke={`url(#${artworkPrefix}-glow)`} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round"/>
        <path d="M16 112 Q44 92 68 112 T120 112 T172 112 T224 112" fill="none" stroke="#22d3ee" strokeOpacity=".7" strokeWidth="2"/>
      </svg>
    </span>;
  }
  if (id === "autodj") {
    return <span className="hbg-home-app-art hbg-home-app-art-autodj" aria-hidden="true">
      <svg viewBox="0 0 240 140" focusable="false">
        <defs><linearGradient id="hbg-dj-metal" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#fde68a"/><stop offset=".45" stopColor="#f59e0b"/><stop offset="1" stopColor="#fb7185"/></linearGradient></defs>
        <path d="M20 108h200" stroke="#f59e0b" strokeOpacity=".45" strokeWidth="2"/>
        <g transform="translate(63 68)"><circle r="47" fill="#0b1023" stroke="url(#hbg-dj-metal)" strokeWidth="3"/><circle r="36" fill="none" stroke="#8c6b4c" strokeOpacity=".65"/><circle r="24" fill="none" stroke="#8c6b4c" strokeOpacity=".55"/><circle r="7" fill="#fbbf24"/><path d="M0-42v-5" stroke="#fff1b8" strokeWidth="2"/></g>
        <g transform="translate(177 68)"><circle r="47" fill="#0b1023" stroke="url(#hbg-dj-metal)" strokeWidth="3"/><circle r="36" fill="none" stroke="#8c6b4c" strokeOpacity=".65"/><circle r="24" fill="none" stroke="#8c6b4c" strokeOpacity=".55"/><circle r="7" fill="#fbbf24"/><path d="M0-42v-5" stroke="#fff1b8" strokeWidth="2"/></g>
        <rect x="104" y="40" width="32" height="56" rx="7" fill="#17152a" stroke="#fbbf24" strokeWidth="1.5"/><path d="M112 51h16M112 61h16M112 71h16M112 81h16" stroke="#fde68a" strokeWidth="2" strokeLinecap="round"/><path d="M120 24V13m-7 6 7-6 7 6" fill="none" stroke="#fb7185" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    </span>;
  }
  const imageName = id === "instinto" ? "instinto" : "hbg-core";
  return <span className="hbg-home-app-image-wrap" aria-hidden="true"><img className="hbg-home-app-image" src={`/images/hbg-apps/${imageName}-home.webp`} alt="" loading="lazy" decoding="async" /></span>;
}

const LazyInstallUnified = lazy(() => import("./InstallUnified").then((module) => ({ default: module.InstallUnified })));

interface UniversoLandingProps {
  onSelect: (module: ModuleId) => void;
  onCoreOpen: () => void;
}

export function UniversoLanding({ onSelect, onCoreOpen }: UniversoLandingProps) {
  const connectivity = useHBGConnectivity();
  const [profileProgress] = useState(() => {
    try { return recordUniverseVisit(); }
    catch { return readProfileProgress(); }
  });
  const profileLevel = getProfileLevel(profileProgress.xp);
  const [showHomeSettings, setShowHomeSettings] = useState(false);
  const homeSettingsMenuRef = useRef<HTMLDivElement | null>(null);
  const homeSettingsTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [showUnifiedInstall, setShowUnifiedInstall] = useState(false);
  const [search, setSearch] = useState("");
  const connectionLabel = { offline: "SIN CONEXIÓN · FUNCIONES LOCALES", "local-only": "MODO LOCAL · DISPONIBLE", checking: "COMPROBANDO SERVICIOS", online: "SERVICIOS REMOTOS DISPONIBLES", degraded: "SERVICIO REMOTO NO DISPONIBLE" }[connectivity.status];

  const appCards = [
    { id: "instinto", title: "INSTINTO", description: "Descubre tu instinto y tu verdadera esencia.", action: "Explorar", onClick: () => onSelect("instinto" as ModuleId) },
    { id: "vibra", title: "VIBRA PRO", description: "Tu reproductor musical, biblioteca y playlists.", action: "Escuchar", onClick: () => onSelect("vibra" as ModuleId) },
    { id: "music", title: "UNIVERSO MUSICAL", description: "Accede a tu experiencia musical desde VIBRA.", action: "Escuchar", onClick: () => { hbgCore.setContext("vibra.initialView", "library"); onSelect("vibra" as ModuleId); } },
    { id: "autodj", title: "AUTO DJ", description: "Cabina de mezcla, decks y transiciones inteligentes.", action: "Abrir cabina", onClick: () => onSelect("autodj") },
    { id: "core", title: "HBG CORE", description: "Tu guía inteligente en todo el universo.", action: "Hablar", onClick: onCoreOpen },
  ].filter((item) => `${item.title} ${item.description}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));

  useEffect(() => {
    if (!showHomeSettings) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (!homeSettingsMenuRef.current?.contains(target) && !homeSettingsTriggerRef.current?.contains(target)) {
        setShowHomeSettings(false);
      }
    };
    homeSettingsMenuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setShowHomeSettings(false);
        homeSettingsTriggerRef.current?.focus();
        return;
      }
      const items = Array.from(homeSettingsMenuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not([disabled])') ?? []);
      if (!items.length || !["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const current = items.indexOf(document.activeElement as HTMLButtonElement);
      const next = event.key === "Home" ? 0
        : event.key === "End" ? items.length - 1
        : event.key === "ArrowDown" ? (current < 0 ? 0 : (current + 1) % items.length)
        : event.key === "ArrowUp" ? (current < 0 ? items.length - 1 : (current - 1 + items.length) % items.length)
        : (current < 0 ? 0 : current);
      items[next]?.focus();
    };
    document.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [showHomeSettings]);

  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

  return <main className="hbg-universe-landing hbg-home-dashboard">
    <aside className="hbg-home-sidebar">
      <a className="hbg-home-brand" href="#hbg-home-top" aria-label="Universo HBG, inicio"><span className="hbg-home-brand-mark hbg-signature-metal"><svg viewBox="0 0 48 48" role="img" aria-label="Emblema abstracto de la marca HBG"><path d="M24 3 42 13v22L24 45 6 35V13Z" fill="none" stroke="currentColor" strokeWidth="2"/><path d="m24 9 12 7v16l-12 7-12-7V16Zm0 7 6 4v8l-6 4-6-4v-8Z" fill="none" stroke="currentColor" strokeWidth="1.5"/><circle cx="24" cy="24" r="3" fill="currentColor"/></svg></span><span><strong>HBG</strong><small>UNIVERSO HBG</small></span></a>
      <nav aria-label="Navegación principal">
        <button className="is-active" onClick={() => jump("hbg-home-top")}><span>⌂</span><span>Inicio</span></button>
        <button onClick={() => onSelect("instinto")}><span>♧</span><span>INSTINTO<small>Descubre quién eres</small></span></button>
        <button onClick={() => onSelect("vibra")}><span>♫</span><span>VIBRA<small>Tu música, tu energía</small></span></button>
        <button onClick={() => onSelect("profile")}><span>♙</span><span>Perfil HBG<small>Tu guía inteligente</small></span></button>
        
        
        <button onClick={() => jump("hbg-news")}><span>✧</span><span>Novedades</span></button>
        
        
      </nav>
      <div className="hbg-home-sidebar-bottom">
        <div className="hbg-home-socials" aria-label="Accesos rápidos">
          <button title="Instalar aplicación" onClick={() => setShowUnifiedInstall(true)}>⚙</button><button title="VIBRA" onClick={() => onSelect("vibra")}>♫</button><button title="Explorar módulos" onClick={() => jump("hbg-apps")}>▷</button>
        </div>
      </div>
    </aside>

    <section className="hbg-home-workspace" id="hbg-home-top">
      <header className="hbg-home-topbar">
        <div className="hbg-clean-brand" aria-label="Universo HBG"><strong>UNIVERSO HBG</strong></div>
        <label className="hbg-home-search"><span>⌕</span><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar módulos..." aria-label="Buscar en Universo HBG"/></label>
        <div className="hbg-home-top-actions"><button ref={homeSettingsTriggerRef} type="button" className="hbg-home-settings-trigger" aria-label="Ajustes de Universo HBG" aria-haspopup="menu" aria-expanded={showHomeSettings} aria-controls="hbg-home-settings-menu" title="Ajustes" onClick={() => setShowHomeSettings((open) => !open)}>⚙</button><div className="hbg-home-user"><span className="hbg-home-avatar" aria-hidden="true" /><span><strong>Lobo Nocturno</strong><small>Explorador HBG</small></span></div></div>
      </header>
      {showHomeSettings && <div ref={homeSettingsMenuRef} id="hbg-home-settings-menu" className="hbg-home-settings-menu" role="menu" aria-label="Ajustes rápidos de Universo HBG">
        <button type="button" role="menuitem" onClick={() => { setShowUnifiedInstall(true); setShowHomeSettings(false); }}>Instalar aplicación</button>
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
            <span className="hbg-home-profile-avatar" aria-hidden="true" />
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
          {appCards.map((item) => <button type="button" key={item.id} className={`hbg-home-app-card hbg-home-app-${item.id}`} onClick={item.onClick}><HomeAppArtwork id={item.id} /><span className="hbg-home-app-copy"><strong>{item.title}</strong><small>{item.description}</small></span><span className="hbg-home-app-cta">{item.action} <b>→</b></span></button>)}
          {appCards.length === 0 && <p role="status" className="hbg-home-empty-search">No encontramos módulos para «{search}».</p>}
        </section>

        <section className="hbg-home-info-grid">
          <article className="hbg-home-info-card hbg-home-adn" id="hbg-dna"><h2><span>✧</span> ADN HBG</h2><div className="hbg-home-dna-rows"><p><i>◇</i><span><b>IDENTIDAD</b><small>Construye tu propio camino.</small></span></p><p><i>⌘</i><span><b>CREATIVIDAD</b><small>Convierte ideas en proyectos.</small></span></p><p><i>↗</i><span><b>EVOLUCIÓN</b><small>Aprende y avanza con cada paso.</small></span></p></div><button type="button" className="hbg-home-adn-link" onClick={() => onSelect("dna")}>Ver ADN Digital →</button></article>
          <article className="hbg-home-info-card" id="hbg-achievements"><h2><span>✧</span> LOGROS RECIENTES</h2><p className="hbg-home-empty-state">Sin datos aún</p></article>
          <article className="hbg-home-info-card" id="hbg-news"><h2><span>◈</span> NOVEDADES</h2><p className="hbg-home-empty-state">Sin novedades aún</p></article>
          <article className="hbg-home-info-card" id="hbg-community"><h2><span>◉</span> ESTADÍSTICAS</h2><p className="hbg-home-empty-state">Sin datos aún</p></article>
        </section>

      </div>
    </section>
    {showUnifiedInstall && <Suspense fallback={<div className="hbg-card" role="status">PREPARANDO INSTALADOR…</div>}><LazyInstallUnified onClose={() => setShowUnifiedInstall(false)}/></Suspense>}
  </main>;
}
