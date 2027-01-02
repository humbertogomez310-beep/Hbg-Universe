
import { lazy, Suspense, useState, useEffect, useRef, type ReactNode } from "react";
import { hbgCore, type ModuleId } from "../core/hbgCore";
import { ownerSession, useOwnerSession } from "../core/ownerSession";
import { hbgConnectivity, type HBGConnectivityStatus } from "../core/connectivity";
import { useHBGConnectivity } from "../hooks/useHBGConnectivity";
import { useLogoGesture } from "./useLogoGesture";
import { UniversoLanding } from "../components/UniversoLanding";
import { PWAInstallButton } from "../components/PWAInstallButton";
import { recordUniverseVisit } from "../modules/profileState";
import { VoiceCommandBar } from "../voice/VoiceCommandBar";

// Cada aplicación se descarga solo cuando el usuario la abre y se desmonta al cambiar de módulo.
const LazySidebar = lazy(() => import("./Sidebar").then((module) => ({ default: module.Sidebar })));
const LazyPWAUpdateButton = lazy(() => import("../components/PWAUpdateButton").then((module) => ({ default: module.PWAUpdateButton })));
const LazyOwnerGate = lazy(() => import("./OwnerGate").then((module) => ({ default: module.OwnerGate })));
const LazyInstintoModule = lazy(() => import("../modules/instinto").then((module) => ({ default: module.InstintoModule })));
const LazyVibraModule = lazy(() => import("../modules/vibra").then((module) => ({ default: module.VibraModule })));
const LazyAutoDjModule = lazy(() => import("../modules/autoDj").then((module) => ({ default: module.AutoDjModule })));
const LazyProfileModule = lazy(() => import("../modules/profile").then((module) => ({ default: module.ProfileModule })));
const LazyDnaModule = lazy(() => import("../modules/profile").then((module) => ({ default: module.DnaModule })));
const LazyRestaurantModule = lazy(() => import("../modules/qrRestaurant").then((module) => ({ default: module.QRRestaurantModule })));
const LazyTerminadorModule = lazy(() => import("../modules/terminador").then((module) => ({ default: module.TerminadorModule })));
const LazyTerminadorAppsSection = lazy(() => import("../modules/terminador-apps").then((module) => ({ default: module.TerminadorAppsSection })));
const LazyHBGCoreModule = lazy(() => import("../modules/universo").then((module) => ({ default: module.UniversoModule })));

// Detección responsive compartida por escritorio y móvil.
function useIsMobile(): boolean {
  const query = "(max-width: 800px)";
  const supported =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function";

  const [mobile, setMobile] = useState(() =>
    supported ? window.matchMedia(query).matches : false
  );

  useEffect(() => {
    if (!supported) return;

    const list = window.matchMedia(query);
    const update = () => setMobile(list.matches);
    update();
    list.addEventListener("change", update);

    return () => list.removeEventListener("change", update);
  }, [supported]);

  return mobile;
}

function Clock() {
  const [time, setTime] = useState(new Date());

  useEffect(() => {
    const id = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <span className="hbg-clock">
      {time.toLocaleTimeString("es-ES", { hour12: false })}
    </span>
  );
}

const CONNECTIVITY_PRESENTATION: Record<HBGConnectivityStatus, { label: string; description: string }> = {
  offline: { label: "OFFLINE", description: "Sin conexión. Las funciones locales siguen disponibles." },
  "local-only": { label: "LOCAL", description: "Modo local. El servicio remoto está deshabilitado en esta versión." },
  checking: { label: "CONECTANDO", description: "Comprobando la disponibilidad del servicio remoto." },
  online: { label: "ONLINE", description: "El servicio remoto de HBG está disponible." },
  degraded: { label: "REMOTO", description: "La red está disponible, pero el servicio remoto de HBG no responde correctamente." },
};

function ConnectivityIndicator() {
  const connectivity = useHBGConnectivity();
  const presentation = CONNECTIVITY_PRESENTATION[connectivity.status];

  return (
    <div
      className={`hbg-connectivity hbg-connectivity-${connectivity.status}`}
      role="status"
      aria-label={presentation.description}
      title={presentation.description}
    >
      <span className="hbg-connectivity-dot" aria-hidden="true" />
      <span className="hbg-connectivity-label">{presentation.label}</span>
    </div>
  );
}

function ModulePanel({
  module,
  isOwner,
  checking,
  onSelect,
}: {
  module: ModuleId;
  isOwner: boolean;
  checking: boolean;
  onSelect: (id: ModuleId) => void;
}) {
  // Defensa adicional: Terminador nunca se monta sin sesión OWNER confirmada.
  if (module === "terminador" && (!isOwner || checking)) {
    return <UniversoLanding onSelect={onSelect} onCoreOpen={() => hbgCore.publishEvent("hbg.ui.core.open", {})} />;
  }

  const panels: Record<ModuleId, ReactNode> = {
    universo: <UniversoLanding onSelect={onSelect} onCoreOpen={() => hbgCore.publishEvent("hbg.ui.core.open", {})} />,
    instinto: (
      <Suspense fallback={<div className="hbg-card">CARGANDO INSTINTO…</div>}>
        <div className="hbg-app-experience hbg-app-experience-instinto"><LazyInstintoModule /></div>
      </Suspense>
    ),
    vibra: (
      <Suspense fallback={<div className="hbg-card">CARGANDO VIBRA…</div>}>
        <div className="hbg-app-experience hbg-app-experience-vibra"><LazyVibraModule /></div>
      </Suspense>
    ),
    autodj: (
      <Suspense fallback={<div className="hbg-card">CARGANDO AUTO DJ…</div>}>
        <div className="hbg-app-experience hbg-app-experience-vibra"><LazyAutoDjModule /></div>
      </Suspense>
    ),
    profile: (
      <Suspense fallback={<div className="hbg-card">CARGANDO PERFIL…</div>}>
        <LazyProfileModule />
      </Suspense>
    ),
    dna: (
      <Suspense fallback={<div className="hbg-card">CARGANDO ADN DIGITAL…</div>}>
        <LazyDnaModule />
      </Suspense>
    ),
    restaurant: (
      <Suspense fallback={<div className="hbg-card">CARGANDO QR RESTAURANT…</div>}>
        <div className="hbg-app-experience hbg-app-experience-restaurant"><LazyRestaurantModule /></div>
      </Suspense>
    ),
    terminador: (
      <Suspense fallback={<div className="hbg-card">CARGANDO TERMINADOR…</div>}>
        <div className="hbg-app-experience hbg-app-experience-terminador">
          <LazyTerminadorAppsSection />
          <LazyTerminadorModule />
        </div>
      </Suspense>
    ),
  };

  return (
    <div key={module} className="module-enter">
      {panels[module]}
    </div>
  );
}

export function Shell() {
  const [activeModule, setActiveModule] = useState<ModuleId>(() => {
    hbgCore.init();
    // A cold application launch always opens the Home dashboard on every viewport.
    // Module navigation remains available after the user enters the application.
    hbgCore.setModule("universo");
    return "universo";
  });
  const [showOwnerGate, setShowOwnerGate] = useState(false);
  const [showMenu, setShowMenu] = useState(true);
  const [showHeaderTools, setShowHeaderTools] = useState(false);
  const headerToolsRef = useRef<HTMLDivElement | null>(null);
  const headerToolsTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [showCoreAssistant, setShowCoreAssistant] = useState(false);
  const coreDialogRef = useRef<HTMLElement | null>(null);
  const coreReturnFocusRef = useRef<HTMLElement | null>(null);
  const showOwnerGateRef = useRef(false);
  showOwnerGateRef.current = showOwnerGate;

  const isMobile = useIsMobile();
  const { isOwner, checking } = useOwnerSession();

  // Keep SPA navigation in the WebView history so Android's physical Back
  // button returns through HBG modules instead of closing the app immediately.
  useEffect(() => {
    const state = window.history.state as { hbgShell?: unknown; module?: unknown } | null;
    if (state?.hbgShell !== "universe") {
      window.history.replaceState(
        { hbgShell: "universe", module: activeModule },
        "",
        window.location.href,
      );
    }
  }, []);

  useEffect(() => {
    const handleHistoryBack = (event: PopStateEvent) => {
      setShowCoreAssistant(false);
      setShowHeaderTools(false);
      setShowOwnerGate(false);
      const state = event.state as { hbgShell?: unknown; module?: unknown } | null;
      const validModules: ModuleId[] = ["universo", "instinto", "vibra", "autodj", "profile", "dna", "restaurant", "terminador"];
      const targetModule =
        state?.hbgShell === "universe" &&
        typeof state.module === "string" &&
        validModules.includes(state.module as ModuleId)
          ? state.module as ModuleId
          : "universo";

      if (targetModule === "terminador" && (!isOwner || checking)) {
        window.history.replaceState({ hbgShell: "universe", module: "universo" }, "", window.location.href);
        hbgCore.setModule("universo");
        setShowMenu(true);
        return;
      }

      if (state?.hbgShell !== "universe" || state.module !== targetModule) {
        window.history.replaceState({ hbgShell: "universe", module: targetModule }, "", window.location.href);
      }
      hbgCore.setModule(targetModule);
      setShowMenu(targetModule === "universo");
    };

    window.addEventListener("popstate", handleHistoryBack);
    return () => window.removeEventListener("popstate", handleHistoryBack);
  }, [isOwner, checking]);

  useEffect(() => {
    const state = window.history.state as { hbgShell?: unknown; module?: unknown } | null;
    if (state?.hbgShell === "universe" && state.module === activeModule) return;
    window.history.pushState(
      { hbgShell: "universe", module: activeModule },
      "",
      window.location.href,
    );
  }, [activeModule]);

  useEffect(() => hbgConnectivity.start(), []);

  useEffect(() => {
    try { recordUniverseVisit(); }
    catch (error) { console.warn("[HBG] No se pudo registrar la visita al Universo:", error); }
  }, []);

  useEffect(() => {
    if (!showHeaderTools) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (!headerToolsRef.current?.contains(target) && !headerToolsTriggerRef.current?.contains(target)) {
        setShowHeaderTools(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setShowHeaderTools(false);
        headerToolsTriggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [showHeaderTools]);

  useEffect(() => {
    if (!showCoreAssistant) return;
    const dialog = coreDialogRef.current;
    coreReturnFocusRef.current = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    dialog?.focus();

    const handleDialogKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setShowCoreAssistant(false);
        return;
      }
      if (event.key !== "Tab" || !dialog) return;
      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      )).filter((element) => !element.hasAttribute("hidden") && element.getAttribute("aria-hidden") !== "true");
      if (focusable.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!dialog.contains(document.activeElement) || document.activeElement === dialog) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", handleDialogKeyDown);
    return () => {
      window.removeEventListener("keydown", handleDialogKeyDown);
      if (!showOwnerGateRef.current) coreReturnFocusRef.current?.focus();
      coreReturnFocusRef.current = null;
    };
  }, [showCoreAssistant]);

  useEffect(() => hbgCore.subscribeEvent("hbg.ui.core.open", () => {
    setShowHeaderTools(false);
    setShowCoreAssistant(true);
  }), []);

  useEffect(() => {
    hbgCore.setContext("assistant.activeModule", activeModule);
  }, [activeModule]);

  useEffect(() => {
    const unsubscribe = hbgCore.subscribe((module) => {
      setActiveModule(module);
      hbgCore.setContext("assistant.activeModule", module);
      // A successful module navigation must reveal the destination instead of
      // leaving the global HBG CORE dialog covering the selected screen.
      setShowCoreAssistant(false);
      setShowHeaderTools(false);
      // On mobile, dismiss the landing/menu overlay so the selected app is shown.
      setShowMenu(false);
    });

    return unsubscribe;
  }, []);

  // Keep one in-app history entry while a module is open. Android's hardware
  // and predictive Back actions then return to the HBG landing screen instead
  // of closing the WebView/app.
  useEffect(() => {
    if (!isMobile || showMenu) return;

    window.history.pushState({ hbgModuleNavigation: true }, "", window.location.href);
    const handlePopState = () => setShowMenu(true);
    window.addEventListener("popstate", handlePopState);

    return () => window.removeEventListener("popstate", handlePopState);
  }, [isMobile, showMenu]);

  // CORE navigation is routed through the shell to preserve the OWNER gate.
  useEffect(() => {
    const unregister = hbgCore.registerAction("universe.navigate", (payload) => {
      const module = payload?.module;
      if (module !== "universo" && module !== "instinto" && module !== "vibra" && module !== "autodj" && module !== "profile" && module !== "dna" && module !== "restaurant" && module !== "terminador") {
        return { success: false, error: "El módulo solicitado no existe." };
      }
      if (module === "terminador" && (!isOwner || checking)) {
        setShowHeaderTools(false);
        setShowCoreAssistant(false);
        setShowOwnerGate(true);
        return { success: false, error: "TERMINADOR requiere una sesión OWNER confirmada." };
      }
      hbgCore.setModule(module);
      setShowHeaderTools(false);
      setShowCoreAssistant(false);
      setShowMenu(false);
      return { success: true, data: { module } };
    });
    return unregister;
  }, [isOwner, checking]);

  useEffect(() => {
    void ownerSession.checkSession();
  }, []);

  // Si localStorage restauró Terminador, la sesión del servidor decide.
  // Sin OWNER confirmado, se vuelve al módulo público.
  useEffect(() => {
    if (!checking && !isOwner && activeModule === "terminador") {
      hbgCore.setModule("universo");
    }
  }, [activeModule, checking, isOwner]);

  const selectModule = (module: ModuleId) => {
    setShowHeaderTools(false);
    if (module === "terminador" && (!isOwner || checking)) {
      setShowOwnerGate(true);
      return;
    }

    hbgCore.setModule(module);
    setShowMenu(false);
  };

  const handleLogoUnlock = () => {
    if (checking) return;

    if (isOwner) {
      hbgCore.setModule("terminador");
      setShowMenu(false);
    } else {
      setShowOwnerGate(true);
    }
  };

  const logoGesture = useLogoGesture(handleLogoUnlock);

  // En móvil, al volver al catálogo se muestra UNIVERSO aunque el módulo
  // anterior siga seleccionado internamente. El encabezado debe reflejar la vista real.
  const config = hbgCore.getModuleConfig(
    ((isMobile && showMenu) || (activeModule === "terminador" && (!isOwner || checking)))
      ? "universo"
      : activeModule
  );

  const isLandingVisible =
    (isMobile && showMenu) ||
    activeModule === "universo" ||
    (activeModule === "terminador" && (!isOwner || checking));



  return (
    <>
      <div className="hbg-scanlines" />

      <div className="hbg-shell">
        <header className={`hbg-topbar${isLandingVisible && !isMobile ? " hbg-topbar-landing-hidden" : ""}`} data-active-module={activeModule}>
          {activeModule !== "universo" && !showMenu && (
            <button
              type="button"
              className="hbg-topbar-back"
              aria-label="Volver a Universo HBG"
              title="Volver a Universo HBG"
              onClick={() => {
                hbgCore.setModule("universo");
                setShowMenu(true);
              }}
            >
              <span aria-hidden="true">←</span>
            </button>
          )}
          <img
            className="hbg-logo"
            src="/icons/hbg.svg"
            alt="Universo HBG"
            title="Universo HBG · acceso del OWNER"
            draggable={false}
            {...logoGesture}
          />

          <div className="hbg-topbar-divider" />

          <span className="hbg-topbar-module">
            {config.icon} {config.label}
          </span>


          <button ref={headerToolsTriggerRef} type="button" className="hbg-topbar-tools-toggle" aria-expanded={showHeaderTools} aria-controls="hbg-header-tools" onClick={() => setShowHeaderTools((open) => !open)} aria-label="Menú de sistema" title="Menú de sistema">{showHeaderTools ? "×" : "⚙"}</button>
          <div ref={headerToolsRef} id="hbg-header-tools" role="group" aria-label="Herramientas del sistema" className={`hbg-topbar-status${showHeaderTools ? " is-open" : ""}`}>
            <PWAInstallButton />
            <Suspense fallback={null}>
              <LazyPWAUpdateButton />
            </Suspense>
            {isOwner && !checking && (
              <button
                type="button"
                className="hbg-btn hbg-btn-ghost hbg-topbar-btn"
                style={{ padding: "4px 8px", fontSize: 9 }}
                onClick={() => {
                  void ownerSession.logout().then(() => {
                    hbgCore.setModule("universo");
                    setShowMenu(true);
                  });
                }}
              >
                BLOQUEAR
              </button>
            )}

            <ConnectivityIndicator />
            <Clock />
          </div>

        </header>

        {!isMobile && !isLandingVisible && (
          <Suspense fallback={null}>
            <LazySidebar
              active={activeModule}
              isOwner={isOwner && !checking}
              onSelect={selectModule}
            />
          </Suspense>
        )}

        <main className="hbg-main">
          <div className="hbg-panel">

            {isMobile && showMenu ? (
              <UniversoLanding onSelect={selectModule} onCoreOpen={() => setShowCoreAssistant(true)} />
            ) : (
              <ModulePanel
                module={activeModule}
                isOwner={isOwner}
                checking={checking}
                onSelect={selectModule}
              />
            )}

          </div>
        </main>

      </div>

      <div
        className="hbg-global-voice-dock"
        data-active-module={activeModule}
        data-core-open={showCoreAssistant ? "true" : "false"}
        aria-label="Controles globales HBG"
      >
        <VoiceCommandBar accentColor="#9565ff" compact onOpenCore={() => setShowCoreAssistant(true)} />
      </div>

      <div className={showCoreAssistant ? "hbg-global-core-overlay is-open" : "hbg-global-core-overlay"} aria-hidden={!showCoreAssistant} onPointerDown={(event) => { if (showCoreAssistant && event.target === event.currentTarget) { coreReturnFocusRef.current = null; setShowCoreAssistant(false); } }}>
        <section ref={coreDialogRef} tabIndex={-1} className="hbg-global-core-dialog" role="dialog" aria-modal={showCoreAssistant} aria-label="Asistente transversal HBG Core">
          <Suspense fallback={<div className="hbg-card" role="status">CARGANDO HBG CORE…</div>}>
            <LazyHBGCoreModule onBack={() => setShowCoreAssistant(false)} />
          </Suspense>
        </section>
      </div>

      {showOwnerGate && (
        <Suspense fallback={<div className="hbg-card">VERIFICANDO ACCESO…</div>}>
          <LazyOwnerGate
            onClose={() => setShowOwnerGate(false)}
            onSuccess={() => {
              setShowOwnerGate(false);
              hbgCore.setModule("terminador");
              setShowMenu(false);
            }}
          />
        </Suspense>
      )}
    </>
  );
}
