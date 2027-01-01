import { useState } from "react";
import { hbgCore } from "../core/hbgCore";
import { getSharedLearningProfile } from "../core/learning";
import { getProfileLevel, readProfileProgress, saveProfileProgress, type HBGProfileProgress } from "./profileState";

const AVATAR_COLORS = [
  { value: "#8b5cf6", label: "Violeta" },
  { value: "#22d3ee", label: "Cian" },
  { value: "#d946ef", label: "Magenta" },
];
const VISIT_MILESTONES = [
  { visits: 10, title: "Primer explorador", detail: "10 visitas al Universo HBG" },
  { visits: 20, title: "Explorador constante", detail: "20 visitas al Universo HBG" },
  { visits: 30, title: "Conocedor del Universo", detail: "30 visitas al Universo HBG" },
  { visits: 40, title: "Viajero estelar", detail: "40 visitas al Universo HBG" },
  { visits: 50, title: "Embajador HBG", detail: "50 visitas al Universo HBG" },
  { visits: 75, title: "Leyenda en ascenso", detail: "75 visitas al Universo HBG" },
  { visits: 100, title: "Leyenda del Universo", detail: "100 visitas al Universo HBG" },
];
const PUBLIC_APP_URL = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env?.VITE_PUBLIC_APP_URL?.trim() ?? "";
const SHARE_URL = PUBLIC_APP_URL.startsWith("https://") || PUBLIC_APP_URL.startsWith("http://") ? (PUBLIC_APP_URL.endsWith("/") ? PUBLIC_APP_URL.slice(0, -1) : PUBLIC_APP_URL) : "";

function useProfileProgress() {
  const [progress, setProgress] = useState<HBGProfileProgress>(readProfileProgress);
  const [storageError, setStorageError] = useState("");

  const update = (next: HBGProfileProgress) => {
    try {
      saveProfileProgress(next);
      setProgress(next);
      setStorageError("");
    } catch (error) {
      setStorageError(error instanceof Error ? `No se pudo guardar la preferencia del avatar: ${error.message}` : "No se pudo guardar la preferencia del avatar.");
    }
  };

  return { progress, storageError, update };
}

export function ProfileModule() {
  const { progress, storageError, update } = useProfileProgress();
  const level = getProfileLevel(progress.xp);
  const earned = VISIT_MILESTONES.filter((item) => progress.visits >= item.visits);
  const nextMilestone = VISIT_MILESTONES.find((item) => progress.visits < item.visits);
  const visitsToNext = nextMilestone ? nextMilestone.visits - progress.visits : 0;
  const shareText = `Mi perfil de Universo HBG · ${progress.visits} visitas · Nivel ${level.level}. Descubre el Universo HBG.`;
  const shareLink = (kind: "whatsapp" | "facebook") => {
    if (!SHARE_URL) return;
    const target = kind === "whatsapp"
      ? `https://wa.me/?text=${encodeURIComponent(`${shareText} ${SHARE_URL}`)}`
      : `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(SHARE_URL)}`;
    window.open(target, "_blank", "noopener,noreferrer");
  };
  const shareNative = async () => {
    if (!SHARE_URL) return;
    const payload = { title: "Mi perfil · Universo HBG", text: shareText, url: SHARE_URL };
    try {
      if (navigator.share) await navigator.share(payload);
      else if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(`${shareText} ${SHARE_URL}`);
    } catch (error) {
      if (error instanceof Error && error.name !== "AbortError") setShareError("No se pudo abrir la opción de compartir.");
    }
  };
  const [shareError, setShareError] = useState("");

  return (
    <main className="hbg-profile-module" aria-label="Perfil HBG">
      <header className="hbg-profile-heading">
        <span className="hbg-profile-avatar" style={{ "--profile-avatar-color": progress.avatarColor } as React.CSSProperties} aria-label="Avatar Lobo Nocturno">🐺</span>
        <div><p>PERFIL HBG</p><h1>Lobo Nocturno</h1><span>Nivel {level.level} · Explorador</span></div>
      </header>
      <section className="hbg-card hbg-profile-xp" aria-label="Experiencia del perfil">
        <div><strong>Experiencia</strong><span>{level.currentXp.toLocaleString("es-MX")} / {level.xpForNextLevel.toLocaleString("es-MX")} XP</span></div>
        <progress value={level.currentXp} max={level.xpForNextLevel} aria-label={`${level.currentXp} de ${level.xpForNextLevel} XP`} />
        <p className="hbg-profile-visit-count">{progress.visits} visitas registradas al Universo HBG · {progress.xp.toLocaleString("es-MX")} XP acumulada</p>
      </section>
      <section className="hbg-card hbg-profile-next" aria-live="polite">
        <div><strong>Tu siguiente logro</strong><span>{nextMilestone ? `${visitsToNext} visitas restantes` : "Todos los hitos actuales completados"}</span></div>
        <h2>{nextMilestone?.title ?? "Leyenda del Universo"}</h2>
        <p>{nextMilestone ? `Alcanza ${nextMilestone.visits} visitas para desbloquear esta medalla.` : "Tu constancia ya forma parte de la historia HBG."}</p>
        {nextMilestone && <progress value={progress.visits} max={nextMilestone.visits} aria-label={`${progress.visits} de ${nextMilestone.visits} visitas`} />}
      </section>
      <section className="hbg-card" aria-labelledby="hbg-profile-achievements">
        <h2 id="hbg-profile-achievements">Medallas y logros</h2>
        <div className="hbg-profile-achievements">
          {VISIT_MILESTONES.map((achievement) => {
            const isEarned = progress.visits >= achievement.visits;
            return <article key={achievement.visits} className={isEarned ? "is-earned" : ""}>
              <span aria-hidden="true">{isEarned ? "✦" : "◇"}</span>
              <div><strong>{achievement.title}</strong><small>{achievement.detail}</small></div>
              <span>{isEarned ? "Obtenida" : "Pendiente"}</span>
            </article>;
          })}
        </div>
        <p className="hbg-profile-earned-count">{earned.length} de {VISIT_MILESTONES.length} logros desbloqueados</p>
      </section>
      <section className="hbg-card hbg-profile-share" aria-labelledby="hbg-profile-share-title">
        <div className="hbg-profile-share-card">
          <span>UNIVERSO HBG · PERFIL</span>
          <strong>Lobo Nocturno</strong>
          <small>Nivel {level.level} · {progress.visits} visitas · {earned.length} medallas</small>
          <span className="hbg-profile-share-mark">H... B... G...</span>
        </div>
        <div className="hbg-profile-share-actions">
          <h2 id="hbg-profile-share-title">Compartir mi tarjeta</h2>
          <p>Comparte tu perfil para invitar a otras personas a conocer Universo HBG.</p>
          <div>
            <button type="button" disabled={!SHARE_URL} onClick={() => shareLink("whatsapp")}>WhatsApp</button>
            <button type="button" disabled={!SHARE_URL} onClick={() => shareLink("facebook")}>Facebook</button>
            <button type="button" disabled={!SHARE_URL} onClick={() => void shareNative()}>Compartir</button>
          </div>
          {!SHARE_URL && <small>Se habilitará al configurar el dominio oficial de producción. No se compartirán enlaces de prueba.</small>}
          {shareError && <small role="alert">{shareError}</small>}
        </div>
      </section>
      <section className="hbg-card hbg-profile-customize">
        <div><h2>Avatar evolutivo</h2><p>El Lobo Nocturno conserva su identidad; el color se puede cambiar cuando quieras.</p></div>
        <div role="group" aria-label="Color del avatar">
          {AVATAR_COLORS.map((color) => (
            <button type="button" key={color.value} aria-label={`Elegir color ${color.label}`} aria-pressed={progress.avatarColor === color.value}
              style={{ "--profile-avatar-color": color.value } as React.CSSProperties}
              onClick={() => update({ ...progress, avatarColor: color.value })} />
          ))}
        </div>
      </section>
      {storageError && <p role="alert">{storageError}</p>}
      <button type="button" className="hbg-btn hbg-btn-primary" onClick={() => hbgCore.setModule("dna")}>Abrir ADN Digital →</button>
    </main>
  );
}

const MOOD_NAMES: Record<string, string> = {
  relajado: "Relax",
  feliz: "Feliz",
  nostalgico: "Nostalgia",
  triste: "Triste",
  energia: "Energía",
  enfocado: "Enfocado",
  creativo: "Creativo",
  neutral: "Equilibrado",
};

export function DnaModule() {
  const progress = readProfileProgress();
  const level = getProfileLevel(progress.xp);
  const moodContext = hbgCore.recall<{ mood?: unknown }>("core.moodContext");
  const mood = typeof moodContext?.mood === "string" ? MOOD_NAMES[moodContext.mood] ?? "En evolución" : "En evolución";
  const learning = getSharedLearningProfile();
  const ideaCount = learning.moduleKnowledge.find((knowledge) => knowledge.moduleId === "instinto")?.terms.length ?? 0;

  return (
    <main className="hbg-dna-module" aria-label="ADN Digital">
      <header><p>IDENTIDAD HBG</p><h1>ADN Digital</h1><span>Un resumen local que evoluciona con tu actividad.</span></header>
      <section className="hbg-dna-overview">
        <div className="hbg-dna-visual"><img src="/images/hbg-apps/panel-adn-home.webp" alt="Visualización del ADN Digital HBG" loading="lazy" decoding="async" /></div>
        <dl>
          <div><dt>Instinto dominante</dt><dd>Explorador</dd></div>
          <div><dt>Vibra principal</dt><dd>{mood}</dd></div>
          <div><dt>Creador de ideas</dt><dd>{ideaCount > 0 ? `${ideaCount} conceptos aprendidos` : "En evolución"}</dd></div>
          <div><dt>Nivel actual</dt><dd>Nivel {level.level} · {level.currentXp.toLocaleString("es-MX")} / {level.xpForNextLevel.toLocaleString("es-MX")} XP</dd></div>
        </dl>
      </section>
      <p className="hbg-dna-privacy">Este resumen usa preferencias y aprendizaje guardados localmente en este dispositivo.</p>
      <button type="button" className="hbg-btn hbg-btn-ghost" onClick={() => hbgCore.setModule("profile")}>← Volver a Perfil</button>
    </main>
  );
}
