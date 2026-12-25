import { lazy, Suspense, useState } from "react";
import { useHBGConnectivity } from "../hooks/useHBGConnectivity";
import { MODULES, type ModuleId } from "../core/hbgCore";
// HBG Core/IA local se descarga solo cuando el usuario abre el panel de Core.
const LazyUniversoModule = lazy(() =>
  import("../modules/universo").then((module) => ({ default: module.UniversoModule })),
);
// El instalador incluye selectores de motores IA; también debe quedar fuera del arranque.
const LazyInstallUnified = lazy(() =>
  import("./InstallUnified").then((module) => ({ default: module.InstallUnified })),
);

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
        <Suspense fallback={<div className="hbg-card" role="status">CARGANDO HBG CORE…</div>}>
          <LazyUniversoModule />
        </Suspense>
      </section>
    );
  }

  return (
    <main className="hbg-universe-landing hbg-cover-v3">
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

      <section className="hbg-home-modules" aria-label="Módulos disponibles">
        <div className="hbg-home-modules-heading">
          <span>MÓDULOS DISPONIBLES</span>
          <small>ELIGE UNA APLICACIÓN PARA ENTRAR</small>
        </div>
        <div className="hbg-home-modules-grid">
          {MODULES.filter((module) => module.id !== "universo" && module.id !== "terminador").map((module) => (
            <button
              type="button"
              key={module.id}
              className={`hbg-home-module-card hbg-home-module-${module.id}`}
              onClick={() => onSelect(module.id)}
            >
              <span className="hbg-home-module-icon" aria-hidden="true">{module.icon}</span>
              <strong>{module.label}</strong>
              <small>{module.description}</small>
              <span className="hbg-home-module-open">ABRIR MÓDULO →</span>
            </button>
          ))}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12, marginTop: 16 }}>
          <button type="button" className="hbg-home-module-card hbg-home-module-universo" onClick={() => setShowCore(true)} style={{ textAlign: "left", border: "1px solid rgba(124,77,255,.55)", background: "rgba(124,77,255,.08)" }}>
            <span className="hbg-home-module-icon" aria-hidden="true">◈</span>
            <strong>HBG CORE · ASISTENTE DEL UNIVERSO</strong>
            <small>Chat conversacional transversal para acompañar los módulos de Universo HBG.</small>
            <span className="hbg-home-module-open">ABRIR HBG CORE →</span>
          </button>
          <div className="hbg-home-module-card" role="note" style={{ textAlign: "left", border: "1px solid rgba(0,229,255,.35)", background: "rgba(0,229,255,.04)" }}>
            <span className="hbg-home-module-icon" aria-hidden="true">⬡</span>
            <strong>HBG AUTHORITY · SEGURIDAD</strong>
            <small>Autoridad transversal de permisos. La IA asiste; HBG Authority valida las operaciones protegidas.</small>
            <span className="hbg-home-module-open">CONTROL DE PERMISOS DEL ECOSISTEMA</span>
          </div>
        </div>
      </section>

      {showUnifiedInstall && (
        <Suspense fallback={<div className="hbg-card" role="status">PREPARANDO INSTALADOR…</div>}>
          <LazyInstallUnified onClose={() => setShowUnifiedInstall(false)} />
        </Suspense>
      )}
    </main>
  );
}
