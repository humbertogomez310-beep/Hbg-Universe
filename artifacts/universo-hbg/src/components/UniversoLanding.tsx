import { lazy, Suspense, useState } from "react";
import { useHBGConnectivity } from "../hooks/useHBGConnectivity";
import { MODULES, type ModuleId } from "../core/hbgCore";
const LazyUniversoModule = lazy(() => import("../modules/universo").then((module) => ({ default: module.UniversoModule })));
const LazyInstallUnified = lazy(() => import("./InstallUnified").then((module) => ({ default: module.InstallUnified })));

interface UniversoLandingProps {
  onSelect: (module: ModuleId) => void;
  onVoiceToggle?: () => void;
  voiceControlsVisible?: boolean;
}

export function UniversoLanding({ onSelect, onVoiceToggle, voiceControlsVisible = false }: UniversoLandingProps) {
  const connectivity = useHBGConnectivity();
  const [showCore, setShowCore] = useState(false);
  const [showUnifiedInstall, setShowUnifiedInstall] = useState(false);
  const [search, setSearch] = useState("");
  const connectionLabel = {
    offline: "SIN CONEXIÓN · FUNCIONES LOCALES",
    "local-only": "MODO LOCAL · DISPONIBLE",
    checking: "COMPROBANDO SERVICIOS",
    online: "SERVICIOS REMOTOS DISPONIBLES",
    degraded: "SERVICIO REMOTO NO DISPONIBLE",
  }[connectivity.status];

  if (showCore) return (
    <section className="hbg-landing-core">
      <button className="hbg-landing-back" onClick={() => setShowCore(false)}>← VOLVER A UNIVERSO HBG</button>
      <Suspense fallback={<div className="hbg-card" role="status">CARGANDO HBG CORE…</div>}>
        <div className="hbg-app-experience-core"><LazyUniversoModule /></div>
      </Suspense>
    </section>
  );

  const apps = MODULES.filter((module) => (module.id === "instinto" || module.id === "vibra") &&
    `${module.label} ${module.description}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  const showCoreCard = "hbg core asistente inteligente".includes(search.trim().toLocaleLowerCase());
  return (
    <main className="hbg-universe-landing hbg-home-dashboard">
      <aside className="hbg-home-sidebar">
        <div className="hbg-home-brand"><img src="/icons/hbg.svg" alt="HBG"/><div><strong>HBG</strong><small>UNIVERSO HBG</small></div></div>
        <nav aria-label="Navegación principal">
          <button className="is-active" onClick={() => onSelect("universo")}><span>⌂</span>Inicio</button>
          <button onClick={() => onSelect("instinto")}><span>♧</span><div>INSTINTO<small>Descubre quién eres</small></div></button>
          <button onClick={() => onSelect("vibra")}><span>♫</span><div>VIBRA<small>Tu música, tu energía</small></div></button>
          <button onClick={() => setShowCore(true)}><span>◎</span><div>HBG CORE<small>Tu guía inteligente</small></div></button>
        </nav>
        <div className="hbg-home-sidebar-bottom">
          <button onClick={() => setShowUnifiedInstall(true)}>＋ Instalar Universo</button>
          <button onClick={onVoiceToggle} aria-expanded={voiceControlsVisible}>◉ {voiceControlsVisible ? "Ocultar voz" : "Voz HBG"}</button>
        </div>
      </aside>
      <section className="hbg-home-workspace">
        <header className="hbg-home-topbar">
          <label className="hbg-home-search"><span>⌕</span><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar en el universo HBG…" aria-label="Buscar en Universo HBG"/></label>
          <div className="hbg-home-top-actions"><span className={`hbg-home-status-dot hbg-home-status-${connectivity.status}`} title={connectionLabel}/><button aria-label="Estado del sistema" title={connectionLabel}>♧</button><div className="hbg-home-user"><span className="hbg-home-avatar">∞</span><div><strong>OWNER HBG</strong><small>Universo conectado</small></div></div></div>
        </header>
        <div className="hbg-home-content">
          <section className="hbg-home-hero"><div className="hbg-home-hero-copy"><small>BIENVENIDO A</small><h1>UNIVERSO <strong>HBG</strong></h1><p>Explora. Conecta. Crea. Evoluciona.</p><span className="hbg-home-signature">HBG · Tu universo digital</span></div><div className="hbg-home-hero-orbit" aria-hidden="true"><span>∞</span><i/><b/></div></section>
          <section className="hbg-home-app-grid" aria-label="Aplicaciones principales">
            {apps.map((module) => <button type="button" key={module.id} className={`hbg-home-app-card hbg-home-app-${module.id}`} onClick={() => onSelect(module.id)}><span className="hbg-home-app-art" aria-hidden="true">{module.id === "instinto" ? "♧" : "♫"}</span><strong>{module.label}</strong><p>{module.description}</p><span className="hbg-home-app-cta">{module.id === "instinto" ? "Explorar" : "Escuchar"} →</span></button>)}
            {showCoreCard && <button type="button" className="hbg-home-app-card hbg-home-app-core" onClick={() => setShowCore(true)}><span className="hbg-home-app-art" aria-hidden="true">◎</span><strong>HBG CORE</strong><p>Tu guía inteligente en todo el universo.</p><span className="hbg-home-app-cta">Hablar →</span></button>}
            {apps.length === 0 && !showCoreCard && <p role="status" className="hbg-home-empty-search">No encontramos módulos para «{search}».</p>}
          </section>
          <section className="hbg-home-info-grid">
            <article className="hbg-home-info-card hbg-home-adn"><h2>ADN DIGITAL</h2><div className="hbg-home-adn-visual">∞</div><p><b>Tu identidad</b><span>Un universo que evoluciona contigo.</span></p></article>
            <article className="hbg-home-info-card"><h2>BASE DEL ECOSISTEMA</h2><div className="hbg-home-info-line"><span>◈</span><p><b>HBG CORE</b><small>Contexto e inteligencia transversal</small></p></div><div className="hbg-home-info-line"><span>⬡</span><p><b>HBG AUTHORITY</b><small>Permisos y seguridad protegida</small></p></div></article>
            <article className="hbg-home-info-card"><h2>ESTADO DEL SISTEMA</h2><div className="hbg-home-system-state"><i className={`hbg-home-status-dot hbg-home-status-${connectivity.status}`}/><b>{connectionLabel}</b></div><p className="hbg-home-system-note">Las funciones locales siguen disponibles según el módulo.</p><button className="hbg-home-text-action" onClick={() => setShowUnifiedInstall(true)}>Instalar aplicación →</button></article>
          </section>
          <footer className="hbg-home-core-bar"><span className="hbg-home-core-pulse">◎</span><strong>HBG CORE</strong><span>Hola. Soy HBG CORE. ¿En qué puedo ayudarte hoy?</span><button onClick={onVoiceToggle}>{voiceControlsVisible ? "Ocultar voz" : "◉ Hablar con HBG CORE"}</button></footer>
        </div>
      </section>
      {showUnifiedInstall && <Suspense fallback={<div className="hbg-card" role="status">PREPARANDO INSTALADOR…</div>}><LazyInstallUnified onClose={() => setShowUnifiedInstall(false)}/></Suspense>}
    </main>
  );
}
