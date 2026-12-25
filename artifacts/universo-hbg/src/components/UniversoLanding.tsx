import { useState } from "react";
import { useHBGConnectivity } from "../hooks/useHBGConnectivity";
import type { ModuleId } from "../core/hbgCore";
import { UniversoModule } from "../modules/universo";
import { InstallUnified } from "./InstallUnified";

interface UniversoLandingProps {
  onSelect: (module: ModuleId) => void;
  onVoiceToggle?: () => void;
}

const APPS = [
  {
    id: "vibra" as const,
    title: "VIBRA PRO",
    eyebrow: "01 / EXPERIENCIA MUSICAL",
    subtitle: "MÚSICA INTELIGENTE · AUTO DJ · PLAYLISTS",
    description: "El sonido de tu universo. Música que se adapta a ti y toma vida con cada momento.",
    tone: "vibra",
  },
  {
    id: "instinto" as const,
    title: "INSTINTO",
    eyebrow: "02 / INTELIGENCIA CREATIVA",
    subtitle: "PERSONALIZACIÓN · IDEAS · EVOLUCIÓN",
    description: "Una inteligencia que conecta tus ideas, aprende tu forma de crear y evoluciona contigo.",
    tone: "instinto",
  },
];

function VibraMark() {
  return (
    <svg viewBox="0 0 96 96" className="hbg-cover-vibra-mark" aria-hidden="true">
      <path d="M8 49h9l7-20 10 42 10-55 11 63 10-45 8 27 7-12h8" />
      <path d="M10 75c18 12 56 12 76-1" className="hbg-cover-mark-secondary" />
    </svg>
  );
}

function InstintoMark() {
  return (
    <svg viewBox="0 0 96 96" className="hbg-cover-instinto-mark" aria-hidden="true">
      <path d="M47 17c-10-12-28-5-27 10-13 6-12 24-1 30-3 15 12 24 25 16 3 8 10 8 13 0 13 8 28-1 25-16 11-6 12-24-1-30 1-15-17-22-27-10-3-6-5-6-7 0Z" />
      <path d="M47 18v55M27 34l15 11-11 15m38-26L54 45l11 15M21 57l20 8m34-8-20 8M33 24l9 9m22-9-9 9" />
      <g><circle cx="27" cy="34" r="3"/><circle cx="21" cy="57" r="3"/><circle cx="69" cy="34" r="3"/><circle cx="75" cy="57" r="3"/><circle cx="42" cy="65" r="3"/><circle cx="54" cy="65" r="3"/></g>
    </svg>
  );
}

function RestaurantMark() {
  return (
    <svg viewBox="0 0 96 96" className="hbg-cover-restaurant-mark" aria-hidden="true">
      <path d="M25 13v27m-10-27v17m20-17v17M15 30c0 13 20 13 20 0M25 42v42M66 13c-14 18-14 34 0 39v32m0-71v39" />
      <path d="M47 17h3m-3 11h3m-3 11h3" className="hbg-cover-mark-highlight" />
    </svg>
  );
}

export function UniversoLanding({ onSelect, onVoiceToggle }: UniversoLandingProps) {
  const connectivity = useHBGConnectivity();
  const [showCore, setShowCore] = useState(false);
  const [showUnifiedInstall, setShowUnifiedInstall] = useState(false);
  const connectionLabel = {
    offline: "SIN CONEXIÓN · FUNCIONES LOCALES",
    "local-only": "MODO LOCAL · DISPONIBLE",
    checking: "COMPROBANDO SERVICIOS",
    online: "SERVICIOS REMOTOS DISPONIBLES",
    degraded: "SERVICIO REMOTO NO DISPONIBLE",
  }[connectivity.status];

  if (showCore) {
    return (
      <section className="hbg-landing-core">
        <button className="hbg-landing-back" onClick={() => setShowCore(false)}>
          ← VOLVER A UNIVERSO HBG
        </button>
        <UniversoModule />
      </section>
    );
  }

  return (
    <main className="hbg-universe-landing hbg-cover-v3">
      <section className="hbg-home-infinity-banner" aria-label="Identidad visual Universo HBG">
        <div className="hbg-home-starfield" aria-hidden="true" />
        <div className="hbg-home-halo hbg-home-halo-cyan" aria-hidden="true" />
        <div className="hbg-home-halo hbg-home-halo-violet" aria-hidden="true" />
        <svg className="hbg-home-infinity" viewBox="0 0 160 128" role="img" aria-label="Símbolo infinito neón cian y violeta con estrella central">
          <defs>
            <linearGradient id="hbg-infinity-gradient" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#00E5FF" />
              <stop offset="48%" stopColor="#438BFF" />
              <stop offset="100%" stopColor="#A855F7" />
            </linearGradient>
            <filter id="hbg-infinity-glow" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="7" result="blur" />
              <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
            </filter>
          </defs>
          <path d="M18 64 C18 32 56 32 80 64 C104 96 142 96 142 64 C142 32 104 32 80 64 C56 96 18 96 18 64"
            fill="none" stroke="url(#hbg-infinity-gradient)" strokeWidth="24" strokeLinecap="round" filter="url(#hbg-infinity-glow)" opacity=".95" />
          <path d="M18 64 C18 32 56 32 80 64 C56 96 18 96 18 64"
            fill="none" stroke="#00E5FF" strokeWidth="15" strokeLinecap="round" opacity=".72" />
          <path d="M80 64 C104 96 142 96 142 64 C142 32 104 32 80 64"
            fill="none" stroke="#A855F7" strokeWidth="15" strokeLinecap="round" opacity=".72" />
          <path d="M80 49 L85 59 L96 64 L85 69 L80 80 L75 69 L64 64 L75 59 Z"
            fill="#fff" filter="url(#hbg-infinity-glow)" />
          <path d="M80 53 L83 61 L91 64 L83 67 L80 75 L77 67 L69 64 L77 61 Z" fill="#fff" />
        </svg>
      </section>

      <nav className="hbg-home-controlbar" aria-label="Accesos rápidos">
        <button type="button" className="hbg-home-vibra-shortcut" onClick={() => onSelect("vibra")}>
          <span className="hbg-home-target" aria-hidden="true">◎</span>
          <span>VIBRA PRO</span>
        </button>
        <div className="hbg-home-control-stack">
          <button type="button" className="hbg-home-control" onClick={() => setShowUnifiedInstall(true)}>MÁS</button>
          <button type="button" className="hbg-home-control hbg-home-voice" onClick={onVoiceToggle}>
            <span aria-hidden="true">●</span> VOZ
          </button>
        </div>
      </nav>

      <section className="hbg-home-main-card" aria-label="Bienvenida e instalación de Universo HBG">
        <div className="hbg-home-card-header">
          <div className="hbg-home-manifesto">
            <span>TU MUNDO</span><span>TUS APPS</span><span>TU UNIVERSO</span><i />
          </div>
          <div className="hbg-home-card-mark" aria-label="HBG">
            <span className="hbg-home-mini-infinity" aria-hidden="true">∞</span>
            <small>HBG</small>
          </div>
          <div className="hbg-home-values">
            <span>CREA</span><span>CONECTA</span><span>DISFRUTA</span><span>EVOLUCIONA</span><i />
          </div>
        </div>

        <div className="hbg-home-overline">
          <i aria-hidden="true" /><span>UN ECOSISTEMA · POSIBILIDADES SIN LÍMITE</span><i aria-hidden="true" />
        </div>

        <h1 className="hbg-home-title"><span>•UNIVERSO</span> <strong>HBG</strong></h1>

        <div className="hbg-home-description">
          <strong>TU VIDA DIGITAL, EN SU PROPIO UNIVERSO.</strong>
          <p>Aplicaciones independientes. Un universo conectado.</p>
          <p>Infinitas posibilidades.</p>
        </div>

        <div className={`hbg-home-system-status hbg-home-status-${connectivity.status}`} role="status" aria-live="polite">
          <i aria-hidden="true" />
          <span>ESTADO DEL SISTEMA</span>
          <b>{connectionLabel}</b>
          <i aria-hidden="true" />
        </div>

        <div className="hbg-home-install-row">
          <button type="button" className="hbg-home-install-button" onClick={() => setShowUnifiedInstall(true)}>
            <span>↓ INSTALAR</span><strong>UNIVERSO HBG</strong>
          </button>
          <p>La IA es opcional y puedes<br />instalarla después.</p>
        </div>
        <span className="hbg-home-scroll-indicator" aria-hidden="true" />
      </section>

      {showUnifiedInstall && <InstallUnified onClose={() => setShowUnifiedInstall(false)} />}
    </main>
  );
}
