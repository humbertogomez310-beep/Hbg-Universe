import { useState } from "react";
import { useHBGConnectivity } from "../hooks/useHBGConnectivity";
import type { ModuleId } from "../core/hbgCore";
import { UniversoModule } from "../modules/universo";
import { InstallUnified } from "./InstallUnified";

interface UniversoLandingProps {
  onSelect: (module: ModuleId) => void;
  onVoiceToggle?: () => void;
  voiceControlsVisible?: boolean;
}

export function UniversoLanding({ onSelect, onVoiceToggle, voiceControlsVisible = false }: UniversoLandingProps) {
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
        <div className="hbg-home-app-shortcuts">
          <button type="button" className="hbg-home-vibra-shortcut" onClick={() => onSelect("vibra")}>
            <span className="hbg-home-target" aria-hidden="true">◎</span>
            <span>VIBRA PRO</span>
          </button>
          <button type="button" className="hbg-home-instinto-shortcut" onClick={() => onSelect("instinto")}>
            <span className="hbg-home-brain" aria-hidden="true">✧</span>
            <span>INSTINTO</span>
          </button>
        </div>
        <div className="hbg-home-control-stack">
          <button type="button" className="hbg-home-control" onClick={() => setShowUnifiedInstall(true)}>MÁS</button>
          <button type="button" className="hbg-home-control hbg-home-voice" aria-expanded={voiceControlsVisible} aria-label={voiceControlsVisible ? "Ocultar controles de voz" : "Mostrar controles de voz"} onClick={onVoiceToggle}>
            <span aria-hidden="true">●</span> {voiceControlsVisible ? "OCULTAR VOZ" : "VOZ"}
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
          <button type="button" className="hbg-home-install-button" aria-label="INSTALAR UNIVERSO HBG" onClick={() => setShowUnifiedInstall(true)}>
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
