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

function WolfArtwork() {
  return <svg viewBox="0 0 240 170" role="img" aria-label="Ilustración de lobo cósmico"><defs><linearGradient id="wolf-fur" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#e8d8ff"/><stop offset=".48" stopColor="#7650b9"/><stop offset="1" stopColor="#101a3b"/></linearGradient><radialGradient id="wolf-eye"><stop stopColor="#fff"/><stop offset=".35" stopColor="#e5aaff"/><stop offset="1" stopColor="#8a35ff"/></radialGradient><filter id="wolf-glow"><feGaussianBlur stdDeviation="5"/></filter></defs><ellipse cx="120" cy="145" rx="82" ry="12" fill="#8b36ff" opacity=".35" filter="url(#wolf-glow)"/><path d="M48 70 32 12 83 42 120 29 157 42 208 12 192 70 199 113 165 151 120 164 75 151 41 113Z" fill="url(#wolf-fur)" stroke="#b77bff" strokeWidth="2"/><path d="m48 70 35-28 37 15 37-15 35 28-24 19-16-14-32 9-32-9-16 14Z" fill="#172044"/><path d="m76 93 29-10 15 13 15-13 29 10-16 30-28 17-28-17Z" fill="#080d22" stroke="#a36bff" strokeWidth="2"/><path d="m80 87 25 7-17 8Z M160 87l-25 7 17 8Z" fill="url(#wolf-eye)"/><path d="m111 125 9-7 9 7-9 8Z" fill="#e5c8ff"/><path d="m56 70-18-43 37 24 M184 51l37-24-18 43" fill="none" stroke="#57d8ff" strokeWidth="3" opacity=".8"/></svg>;
}
function HeadphonesArtwork() {
  return <svg viewBox="0 0 240 170" role="img" aria-label="Auriculares luminosos"><defs><linearGradient id="hp-metal" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#e7f8ff"/><stop offset=".45" stopColor="#278cff"/><stop offset="1" stopColor="#9b3fff"/></linearGradient><filter id="hp-glow"><feGaussianBlur stdDeviation="7"/></filter></defs><ellipse cx="120" cy="145" rx="90" ry="13" fill="#00cfff" opacity=".3" filter="url(#hp-glow)"/><path d="M52 100V78a68 68 0 0 1 136 0v22" fill="none" stroke="#1b9eff" strokeWidth="17" opacity=".25" filter="url(#hp-glow)"/><path d="M52 100V78a68 68 0 0 1 136 0v22" fill="none" stroke="url(#hp-metal)" strokeWidth="13" strokeLinecap="round"/><rect x="34" y="86" width="43" height="66" rx="17" fill="#101b38" stroke="#39dfff" strokeWidth="4"/><rect x="163" y="86" width="43" height="66" rx="17" fill="#25123f" stroke="#d04dff" strokeWidth="4"/><rect x="43" y="98" width="24" height="43" rx="11" fill="#1dcfff" opacity=".8"/><rect x="173" y="98" width="24" height="43" rx="11" fill="#b63dff" opacity=".8"/><path d="M80 33q40-22 80 0" fill="none" stroke="#e5f8ff" strokeWidth="3" opacity=".7"/></svg>;
}
function RocketArtwork() {
  return <svg viewBox="0 0 240 170" role="img" aria-label="Cohete despegando"><defs><linearGradient id="rocket-shell" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#fff"/><stop offset=".55" stopColor="#9dbbe9"/><stop offset="1" stopColor="#405a91"/></linearGradient><linearGradient id="rocket-fire" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#9cfbff"/><stop offset=".45" stopColor="#278cff"/><stop offset="1" stopColor="#9d3cff" stopOpacity="0"/></linearGradient><filter id="rocket-glow"><feGaussianBlur stdDeviation="7"/></filter></defs><path d="M120 105q-34 22-20 65l20-18 20 18q14-43-20-65Z" fill="url(#rocket-fire)" filter="url(#rocket-glow)"/><path d="M120 22c-31 22-38 60-31 94l31 25 31-25c7-34 0-72-31-94Z" fill="url(#rocket-shell)" stroke="#d5f6ff" strokeWidth="2"/><circle cx="120" cy="76" r="15" fill="#10234d" stroke="#48dfff" strokeWidth="5"/><path d="m90 103-26 32 29-5 M150 103l26 32-29-5" fill="#556fa7" stroke="#9fdfff" strokeWidth="2"/><path d="M110 134q-7 30 10 37 17-7 10-37" fill="#45dfff" opacity=".85"/><path d="M56 54l5 13 13 5-13 5-5 13-5-13-13-5 13-5Z M184 30l4 10 10 4-10 4-4 10-4-10-10-4 10-4Z" fill="#d5faff"/></svg>;
}
function CoreArtwork() {
  return <svg viewBox="0 0 240 170" role="img" aria-label="Núcleo energético HBG"><defs><radialGradient id="core-plasma"><stop stopColor="#fff"/><stop offset=".18" stopColor="#a5f7ff"/><stop offset=".48" stopColor="#21cfff"/><stop offset="1" stopColor="#4a28c9" stopOpacity="0"/></radialGradient><filter id="core-glow"><feGaussianBlur stdDeviation="9"/></filter></defs><circle cx="120" cy="84" r="67" fill="none" stroke="#278dff" strokeWidth="2" opacity=".35"/><ellipse cx="120" cy="84" rx="94" ry="34" fill="none" stroke="#b65aff" strokeWidth="3" transform="rotate(-24 120 84)"/><ellipse cx="120" cy="84" rx="94" ry="34" fill="none" stroke="#3ceaff" strokeWidth="2" transform="rotate(54 120 84)"/><circle cx="120" cy="84" r="47" fill="#1acfff" opacity=".5" filter="url(#core-glow)"/><circle cx="120" cy="84" r="37" fill="url(#core-plasma)"/><circle cx="120" cy="84" r="17" fill="#eaffff"/><path d="M120 27v18m0 78v18M63 84h18m78 0h18" stroke="#a7edff" strokeWidth="3" strokeLinecap="round"/></svg>;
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

  const appCards = [
    { id: "instinto", title: "INSTINTO", description: "Descubre tu instinto y tu verdadera esencia.", action: "Explorar", art: <WolfArtwork />, onClick: () => onSelect("instinto" as ModuleId) },
    { id: "vibra", title: "VIBRA", description: "Siente la música, conecta tu energía.", action: "Escuchar", art: <HeadphonesArtwork />, onClick: () => onSelect("vibra" as ModuleId) },
    { id: "music", title: "UNIVERSO MUSICAL", description: "Tu espacio para escuchar música y descubrir nuevos sonidos.", action: "Abrir VIBRA", art: <RocketArtwork />, onClick: () => onSelect("vibra" as ModuleId) },
    { id: "core", title: "HBG CORE", description: "Tu guía inteligente en todo el universo.", action: "Hablar", art: <CoreArtwork />, onClick: () => setShowCore(true) },
  ].filter((item) => `${item.title} ${item.description}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));

  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <main className="hbg-universe-landing hbg-home-dashboard">
      <aside className="hbg-home-sidebar">
        <a className="hbg-home-brand" href="#hbg-home-top" aria-label="Universo HBG, inicio"><img src="/icons/hbg.svg" alt=""/><span><strong>HBG</strong><small>UNIVERSO HBG</small></span></a>
        <nav aria-label="Navegación principal">
          <button className="is-active" onClick={() => jump("hbg-home-top")}><span>⌂</span><span>Inicio</span></button>
          <button onClick={() => onSelect("instinto")}><span>♧</span><span>INSTINTO<small>Descubre quién eres</small></span></button>
          <button onClick={() => onSelect("vibra")}><span>♫</span><span>VIBRA<small>Tu música, tu energía</small></span></button>
          <button onClick={() => onSelect("vibra")}><span>✦</span><span>UNIVERSO MUSICAL<small>Canciones y lanzamientos</small></span></button>
          <button onClick={() => setShowCore(true)}><span>◎</span><span>HBG CORE<small>Tu guía inteligente</small></span></button>
        </nav>
        <div className="hbg-home-sidebar-section">
          <small>MI UNIVERSO</small>
          <button onClick={() => jump("hbg-profile")}><span>◉</span><span>Perfil HBG</span></button>
          <button onClick={() => jump("hbg-dna")}><span>⌘</span><span>ADN Digital</span></button>
          <button onClick={() => jump("hbg-achievements")}><span>✧</span><span>Logros</span></button>
          <button onClick={() => jump("hbg-news")}><span>◈</span><span>Novedades</span></button>
          <button onClick={() => jump("hbg-community")}><span>♧</span><span>Comunidad</span></button>
        </div>
        <div className="hbg-home-sidebar-bottom">
          <button title="Instalar Universo HBG" onClick={() => setShowUnifiedInstall(true)}>＋ <span>Instalar Universo</span></button>
          <button title="Controles de voz HBG" onClick={onVoiceToggle} aria-expanded={voiceControlsVisible}>◉ <span>{voiceControlsVisible ? "Ocultar voz" : "Voz HBG"}</span></button>
          <div className="hbg-home-socials" aria-label="Accesos del sistema"><span title="Configuración">⚙</span><span title="VIBRA">♫</span><span title="Explorar">✧</span><span title="Comunidad">◎</span><span title="HBG">∞</span></div>
        </div>
      </aside>

      <section className="hbg-home-workspace" id="hbg-home-top">
        <header className="hbg-home-topbar">
          <label className="hbg-home-search"><span>⌕</span><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar en el universo HBG…" aria-label="Buscar en Universo HBG"/></label>
          <div className="hbg-home-top-actions"><span className={`hbg-home-status-dot hbg-home-status-${connectivity.status}`} title={connectionLabel}/><span className="hbg-home-top-label">{connectionLabel}</span><button aria-label="Instalar aplicación" title="Instalar aplicación" onClick={() => setShowUnifiedInstall(true)}>⇩</button><div className="hbg-home-user"><span className="hbg-home-avatar">∞</span><span><strong>PERFIL HBG</strong><small>Explora tu universo</small></span></div></div>
        </header>

        <div className="hbg-home-content">
          <section className="hbg-home-hero" aria-label="Bienvenida a Universo HBG">
            <div className="hbg-home-hero-scene" aria-hidden="true"><span className="hbg-home-moon"/><span className="hbg-home-mountains"/><span className="hbg-home-lake"/></div>
            <div className="hbg-home-hero-copy"><small>BIENVENIDO A</small><h1>UNIVERSO <strong>HBG</strong></h1><p>Explora. Conecta. Crea. Evoluciona.</p><span className="hbg-home-signature" role="img" aria-label="Emblema abstracto de la marca HBG">
                <svg viewBox="0 0 170 52" aria-hidden="true" focusable="false">
                  <defs><linearGradient id="hbg-signature-metal" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#ffffff"/><stop offset=".48" stopColor="#c7a4ff"/><stop offset="1" stopColor="#61e5ff"/></linearGradient></defs>
                  <g fill="none" stroke="url(#hbg-signature-metal)" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M8 38 C14 26 18 9 24 8 C30 7 19 32 25 35 C30 38 38 13 44 10 C50 8 43 32 50 35 C56 37 62 18 69 13"/>
                    <path d="M72 37 C76 24 81 8 87 9 C94 10 80 23 83 25 C101 14 106 25 93 32 C84 37 81 38 83 42 C90 49 105 38 111 28"/>
                    <path d="M121 29 C126 13 141 8 151 15 C159 21 150 28 142 26 C133 24 128 36 134 42 C141 49 157 40 163 28 C166 21 160 14 153 14"/>
                  </g>
                  <path d="M8 45 C46 49 116 49 163 44" fill="none" stroke="#b991ff" strokeOpacity=".6" strokeWidth="1.2" strokeLinecap="round"/>
                </svg>
              </span></div>
            <section className="hbg-home-profile" id="hbg-profile" aria-label="Perfil HBG"><div className="hbg-home-profile-heading"><span>✦</span>TU PERFIL HBG</div><div className="hbg-home-profile-main"><span className="hbg-home-profile-avatar">🐺</span><span><strong>Tu perfil HBG</strong><small>Identidad del universo</small></span></div><div className="hbg-home-xp-label"><span>Tu actividad</span><span>Se construye al explorar</span></div><div className="hbg-home-xp-track"><i/></div><button onClick={() => jump("hbg-dna")}>Conoce tu universo →</button></section>
          </section>

          <section className="hbg-home-app-grid" id="hbg-apps" aria-label="Módulos principales">
            {appCards.map((item) => <button type="button" key={item.id} className={`hbg-home-app-card hbg-home-app-${item.id}`} onClick={item.onClick}><span className="hbg-home-app-art">{item.art}</span><span className="hbg-home-app-copy"><strong>{item.title}</strong><small>{item.description}</small></span><span className="hbg-home-app-cta">{item.action} <b>→</b></span></button>)}
            {appCards.length === 0 && <p role="status" className="hbg-home-empty-search">No encontramos módulos para «{search}».</p>}
          </section>

          <section className="hbg-home-info-grid">
            <article className="hbg-home-info-card hbg-home-adn" id="hbg-dna"><h2><span>⌘</span> ADN DIGITAL</h2><div className="hbg-home-adn-visual"><svg viewBox="0 0 90 150" role="img" aria-label="Hélice de ADN"><defs><linearGradient id="dna-a"><stop stopColor="#ed4dff"/><stop offset="1" stopColor="#27dfff"/></linearGradient></defs><path d="M15 8C78 35 12 112 75 142M75 8C12 35 78 112 15 142" fill="none" stroke="url(#dna-a)" strokeWidth="5" strokeLinecap="round"/>{Array.from({length:7},(_,i)=><path key={i} d={`M${22+i*2} ${18+i*19}L${68-i*2} ${18+i*19}`} stroke="#bd8cff" strokeWidth="2" opacity=".9"/>)}</svg></div><div className="hbg-home-dna-rows"><p><i>◈</i><span>Instinto dominante<small>Creatividad e identidad</small></span></p><p><i>♫</i><span>Vibra principal<small>Música y energía</small></span></p><p><i>✦</i><span>Creador<small>Ideas en evolución</small></span></p><p><i>★</i><span>Universo HBG<small>Exploración continua</small></span></p></div></article>

            <article className="hbg-home-info-card" id="hbg-achievements"><h2><span>✧</span> TUS PRÓXIMOS LOGROS</h2><div className="hbg-home-achievement"><i>♧</i><span><b>Descubre INSTINTO</b><small>Explora tu espacio creativo</small></span><em>POR HACER</em></div><div className="hbg-home-achievement"><i>♫</i><span><b>Activa tu VIBRA</b><small>Entra en tu experiencia musical</small></span><em>POR HACER</em></div><div className="hbg-home-achievement"><i>◎</i><span><b>Conoce HBG CORE</b><small>Habla con tu guía inteligente</small></span><em>POR HACER</em></div><div className="hbg-home-achievement"><i>✦</i><span><b>Explora el Universo</b><small>Conecta todos tus espacios</small></span><em>POR HACER</em></div></article>

            <article className="hbg-home-info-card" id="hbg-news"><h2><span>◈</span> NOVEDADES</h2><div className="hbg-home-news-item"><i className="hbg-home-news-art news-purple">◎</i><span><b>HBG CORE</b><small>Inteligencia y contexto compartido para el ecosistema.</small></span></div><div className="hbg-home-news-item"><i className="hbg-home-news-art news-blue">♫</i><span><b>VIBRA PRO</b><small>Una experiencia musical diseñada para acompañarte.</small></span></div><div className="hbg-home-news-item"><i className="hbg-home-news-art news-cyan">✧</i><span><b>INSTINTO</b><small>Tu espacio de ideas, notas y creatividad.</small></span></div><button className="hbg-home-text-action" onClick={() => jump("hbg-apps")}>Explorar módulos →</button></article>

            <article className="hbg-home-info-card" id="hbg-community"><h2><span>◉</span> ESTADO DEL UNIVERSO</h2><div className="hbg-home-stat-row"><span>Módulos principales</span><b>{appCards.length} accesos</b></div><div className="hbg-home-stat-row"><span>Conectividad</span><b className={`hbg-home-connectivity-text status-${connectivity.status}`}>{connectivity.status === "online" ? "En línea" : connectivity.status === "offline" ? "Sin conexión" : connectivity.status === "local-only" ? "Modo local" : connectivity.status === "checking" ? "Comprobando" : "Servicio limitado"}</b></div><div className="hbg-home-stat-row"><span>Experiencia</span><b>Local-first</b></div><div className="hbg-home-stat-row"><span>Instalación</span><b>Aplicación PWA</b></div><button className="hbg-home-text-action" onClick={() => setShowUnifiedInstall(true)}>Instalar Universo HBG →</button></article>
          </section>

          <footer className="hbg-home-core-bar"><span className="hbg-home-core-pulse">◎</span><strong>HBG CORE</strong><span>Hola. Soy HBG CORE. ¿En qué puedo ayudarte hoy?</span><button onClick={() => setShowCore(true)} aria-label="Abrir chat de HBG CORE">◈ Abrir chat HBG CORE</button></footer>
        </div>
      </section>
      {showUnifiedInstall && <Suspense fallback={<div className="hbg-card" role="status">PREPARANDO INSTALADOR…</div>}><LazyInstallUnified onClose={() => setShowUnifiedInstall(false)}/></Suspense>}
    </main>
  );
}
