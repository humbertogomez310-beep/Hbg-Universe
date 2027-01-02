import { lazy, Suspense, useState, useEffect, useRef } from "react";
import { useHBGConnectivity } from "../hooks/useHBGConnectivity";
import { type ModuleId } from "../core/hbgCore";
import { hbgCore } from "../core/hbgCore";
import { getProfileLevel, readProfileProgress } from "../modules/profileState";

const LazyInstallUnified = lazy(() => import("./InstallUnified").then((module) => ({ default: module.InstallUnified })));

interface UniversoLandingProps {
  onSelect: (module: ModuleId) => void;
  onCoreOpen: () => void;
}

export function UniversoLanding({ onSelect, onCoreOpen }: UniversoLandingProps) {
  const connectivity = useHBGConnectivity();
  const [profileProgress] = useState(readProfileProgress);
  const profileLevel = getProfileLevel(profileProgress.xp);
  const [showHomeSettings, setShowHomeSettings] = useState(false);
  const homeSettingsMenuRef = useRef<HTMLDivElement | null>(null);
  const homeSettingsTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [showUnifiedInstall, setShowUnifiedInstall] = useState(false);
  const [search, setSearch] = useState("");
  const connectionLabel = { offline: "SIN CONEXIÓN · FUNCIONES LOCALES", "local-only": "MODO LOCAL · DISPONIBLE", checking: "COMPROBANDO SERVICIOS", online: "SERVICIOS REMOTOS DISPONIBLES", degraded: "SERVICIO REMOTO NO DISPONIBLE" }[connectivity.status];

  const appCards = [
    { id: "instinto", title: "INSTINTO", description: "Descubre tu instinto y tu verdadera esencia.", action: "Explorar", onClick: () => onSelect("instinto" as ModuleId) },
    { id: "vibra", title: "VIBRA", description: "Siente la música, conecta tu energía.", action: "Escuchar", onClick: () => onSelect("vibra" as ModuleId) },
    { id: "music", title: "UNIVERSO MUSICAL", description: "Accede a tu experiencia musical desde VIBRA.", action: "Escuchar", onClick: () => { hbgCore.setContext("vibra.initialView", "library"); onSelect("vibra" as ModuleId); } },
    { id: "autodj", title: "AUTO DJ", description: "Mezcla y continuidad musical.", action: "Abrir cabina", onClick: () => onSelect("autodj") },
    { id: "core", title: "HBG CORE", description: "Tu guía inteligente en todo el universo.", action: "Hablar", onClick: onCoreOpen },
    { id: "restaurant", title: "QR RESTAURANT", description: "Menú, mesas y pedidos locales.", action: "Abrir", onClick: () => onSelect("restaurant" as ModuleId) },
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
        : (current < 0 ? items.length - 1 : (current - 1 + items.length) % items.length);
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
          {appCards.map((item) => <button type="button" key={item.id} className={`hbg-home-app-card hbg-home-app-${item.id}`} onClick={item.onClick}><span className="hbg-home-app-image-wrap" aria-hidden="true"><img className="hbg-home-app-image" src={`/images/hbg-apps/${item.id === "instinto" ? "instinto" : item.id === "vibra" || item.id === "music" ? "vibra" : item.id === "autodj" ? "auto-dj" : item.id === "core" ? "hbg-core" : "qr-restaurant"}-home.webp`} alt="" loading="lazy" decoding="async" /></span><span className="hbg-home-app-copy"><strong>{item.title}</strong><small>{item.description}</small></span><span className="hbg-home-app-cta">{item.action} <b>→</b></span></button>)}
          {appCards.length === 0 && <p role="status" className="hbg-home-empty-search">No encontramos módulos para «{search}».</p>}
        </section>

        <section className="hbg-home-info-grid">
          <article className="hbg-home-info-card hbg-home-adn" id="hbg-dna"><h2><span>✧</span> ADN HBG</h2><div className="hbg-home-dna-rows"><p><i>◇</i><span><b>IDENTIDAD</b><small>Construye tu propio camino.</small></span></p><p><i>⌘</i><span><b>CREATIVIDAD</b><small>Convierte ideas en proyectos.</small></span></p><p><i>↗</i><span><b>EVOLUCIÓN</b><small>Aprende y avanza con cada paso.</small></span></p></div></article>
          <article className="hbg-home-info-card" id="hbg-achievements"><h2><span>✧</span> LOGROS RECIENTES</h2><p className="hbg-home-empty-state">Sin datos aún</p></article>
          <article className="hbg-home-info-card" id="hbg-news"><h2><span>◈</span> NOVEDADES</h2><p className="hbg-home-empty-state">Sin novedades aún</p></article>
          <article className="hbg-home-info-card" id="hbg-community"><h2><span>◉</span> ESTADÍSTICAS</h2><p className="hbg-home-empty-state">Sin datos aún</p></article>
        </section>

      </div>
    </section>
    {showUnifiedInstall && <Suspense fallback={<div className="hbg-card" role="status">PREPARANDO INSTALADOR…</div>}><LazyInstallUnified onClose={() => setShowUnifiedInstall(false)}/></Suspense>}
  </main>;
}
