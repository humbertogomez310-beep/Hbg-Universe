import { useEffect, useState } from "react";
import { hbgCore } from "../core/hbgCore";
import { getSharedLearningProfile } from "../core/learning";
import { getProfileLevel, readProfileProgress, recordProfileVisit, saveProfileProgress, type HBGProfileProgress } from "./profileState";

const AVATAR_COLORS = [
  { value: "#8b5cf6", label: "Violeta" },
  { value: "#22d3ee", label: "Cian" },
  { value: "#d946ef", label: "Magenta" },
];

function useProfileProgress() {
  const [progress, setProgress] = useState<HBGProfileProgress>(readProfileProgress);
  const [storageError, setStorageError] = useState("");

  useEffect(() => {
    try {
      setProgress(recordProfileVisit());
    } catch (error) {
      setStorageError(error instanceof Error ? `No se pudo guardar la evolución del perfil: ${error.message}` : "No se pudo guardar la evolución del perfil.");
    }
  }, []);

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
  const achievements = [
    { title: "Explorador nocturno", detail: "Primer recorrido de Perfil", earned: progress.visits >= 1 },
    { title: "Creador constante", detail: "Cinco visitas a Perfil", earned: progress.visits >= 5 },
    { title: "Lobo guía", detail: "Doce visitas a Perfil", earned: progress.visits >= 12 },
  ];

  return (
    <main className="hbg-profile-module" aria-label="Perfil HBG">
      <header className="hbg-profile-heading">
        <span className="hbg-profile-avatar" style={{ "--profile-avatar-color": progress.avatarColor } as React.CSSProperties} aria-label="Avatar Lobo Nocturno">🐺</span>
        <div><p>PERFIL HBG</p><h1>Lobo Nocturno</h1><span>Nivel {level.level} · Explorador</span></div>
      </header>
      <section className="hbg-card hbg-profile-xp" aria-label="Experiencia del perfil">
        <div><strong>Experiencia</strong><span>{level.currentXp.toLocaleString("es-MX")} / {level.xpForNextLevel.toLocaleString("es-MX")} XP</span></div>
        <progress value={level.currentXp} max={level.xpForNextLevel} aria-label={`${level.currentXp} de ${level.xpForNextLevel} XP`} />
      </section>
      <section className="hbg-card" aria-labelledby="hbg-profile-achievements">
        <h2 id="hbg-profile-achievements">Medallas y logros</h2>
        <div className="hbg-profile-achievements">
          {achievements.map((achievement) => (
            <article key={achievement.title} className={achievement.earned ? "is-earned" : ""}>
              <span aria-hidden="true">{achievement.earned ? "✦" : "◇"}</span>
              <div><strong>{achievement.title}</strong><small>{achievement.detail}</small></div>
              <span>{achievement.earned ? "Obtenida" : "Pendiente"}</span>
            </article>
          ))}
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
