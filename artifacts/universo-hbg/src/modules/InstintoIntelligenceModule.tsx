import { useState } from "react";
import type { InstintoLearningProfile } from "./instintoLearning.ts";

interface InstintoIntelligenceModuleProps {
  title: string;
  concept: string;
  genre: string;
  busy: boolean;
  status: string;
  learningProfile: InstintoLearningProfile;
  learningStatus: string;
  onTitleChange: (value: string) => void;
  onConceptChange: (value: string) => void;
  onGenreChange: (value: string) => void;
  onGenerate: () => void;
  onLearningEnabledChange: (enabled: boolean) => void;
  onVoiceLearningEnabledChange: (enabled: boolean) => void;
  onAddWord: (term: string, meaning: string) => void;
  onRemoveWord: (term: string) => void;
  onAddCorrection: (heardAs: string, preferred: string) => void;
  onRemoveCorrection: (heardAs: string) => void;
  onClearLearning: () => void;
}

export function InstintoIntelligenceModule({
  title, concept, genre, busy, status, learningProfile, learningStatus,
  onTitleChange, onConceptChange, onGenreChange, onGenerate,
  onLearningEnabledChange, onVoiceLearningEnabledChange, onAddWord, onRemoveWord,
  onAddCorrection, onRemoveCorrection, onClearLearning,
}: InstintoIntelligenceModuleProps) {
  const [word, setWord] = useState("");
  const [meaning, setMeaning] = useState("");
  const [heardAs, setHeardAs] = useState("");
  const [preferred, setPreferred] = useState("");

  return (
    <section aria-labelledby="instinto-intelligence-title">
      <div className="hbg-card" style={{ marginBottom: 14, borderColor: "rgba(124,77,255,0.4)" }}>
        <div className="section-title" id="instinto-intelligence-title">// INSTINTO INTELIGENTE · ASISTENTE DE COMPOSICIÓN</div>
        <p style={{ color: "var(--text-muted)", fontSize: 11, lineHeight: 1.6, margin: "0 0 10px" }}>
          Convierte tu idea en un borrador musical editable. Puede trabajar sin conexión mediante reglas locales; la generación remota solo se utiliza si está configurada y disponible.
        </p>
        <label htmlFor="instinto-intelligence-title-input" className="sr-only">Título de la canción</label>
        <input id="instinto-intelligence-title-input" className="hbg-input" placeholder="Título de la canción (opcional)…" value={title} onChange={(event) => onTitleChange(event.target.value)} maxLength={100} style={{ marginBottom: 8 }} />
        <label htmlFor="instinto-intelligence-concept" className="sr-only">Idea e historia de la canción</label>
        <textarea id="instinto-intelligence-concept" className="hbg-input hbg-textarea" placeholder="Describe la historia, emoción o idea central de la canción…" value={concept} onChange={(event) => onConceptChange(event.target.value)} maxLength={1200} rows={4} style={{ marginBottom: 8 }} />
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <label htmlFor="instinto-intelligence-genre" className="sr-only">Género musical</label>
          <select id="instinto-intelligence-genre" className="hbg-input" value={genre} onChange={(event) => onGenreChange(event.target.value)} style={{ flex: 1, minWidth: 130 }}>
            <option value="pop">Pop</option><option value="urbano">Urbano</option><option value="rap">Rap / Hip-hop</option><option value="rock">Rock</option><option value="regional">Regional</option><option value="balada">Balada</option><option value="libre">Libre / experimental</option>
          </select>
          <button className="hbg-btn hbg-btn-primary" onClick={onGenerate} disabled={busy || concept.trim().length < 8}>{busy ? "PROCESANDO…" : "◈ DESARROLLAR IDEA"}</button>
        </div>
        {status && <div role="status" aria-live="polite" style={{ marginTop: 8, fontFamily: "var(--font-mono)", fontSize: 10, lineHeight: 1.6, color: "var(--text-muted)" }}>{status}</div>}
      </div>

      <div className="hbg-card" style={{ marginBottom: 14, borderColor: "rgba(0,229,255,0.35)" }}>
        <div className="section-title">// APRENDIZAJE PERSONAL · DICCIONARIO EVOLUTIVO</div>
        <p style={{ color: "var(--text-muted)", fontSize: 11, lineHeight: 1.6 }}>
          INSTINTO aprende vocabulario y expresiones de tus notas guardadas, ideas y transcripciones de voz. Conserva palabras y frecuencias, no almacena conversaciones completas ni grabaciones.
        </p>
        <label style={{ display: "flex", gap: 8, alignItems: "center", margin: "10px 0", fontSize: 11 }}>
          <input type="checkbox" checked={learningProfile.enabled} onChange={(event) => onLearningEnabledChange(event.target.checked)} />
          Aprendizaje personal activado
        </label>
        <label style={{ display: "flex", gap: 8, alignItems: "center", margin: "10px 0", fontSize: 11, opacity: learningProfile.enabled ? 1 : 0.5 }}>
          <input type="checkbox" checked={learningProfile.voiceLearningEnabled} disabled={!learningProfile.enabled} onChange={(event) => onVoiceLearningEnabledChange(event.target.checked)} />
          Aprender de mis transcripciones de voz y aplicar mis correcciones
        </label>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "12px 0" }}>
          <input className="hbg-input" aria-label="Palabra personal" placeholder="Palabra o expresión…" value={word} onChange={(event) => setWord(event.target.value)} maxLength={64} style={{ flex: "1 1 130px" }} />
          <input className="hbg-input" aria-label="Significado personal" placeholder="Significado que tú le das…" value={meaning} onChange={(event) => setMeaning(event.target.value)} maxLength={500} style={{ flex: "2 1 180px" }} />
          <button className="hbg-btn hbg-btn-primary" disabled={!learningProfile.enabled || !word.trim() || !meaning.trim()} onClick={() => { onAddWord(word, meaning); setWord(""); setMeaning(""); }}>+ AÑADIR</button>
        </div>
        <div style={{ fontFamily: "var(--font-mono)", fontSize: 9, color: "var(--text-muted)", marginBottom: 6 }}>
          {learningProfile.words.length} / 500 entradas · {learningProfile.words.filter((item) => item.meaning).length} con significado
        </div>
        {learningProfile.words.length === 0 ? (
          <div style={{ color: "var(--text-muted)", fontSize: 10 }}>Aún no hay palabras aprendidas. Guarda una nota o añade una palabra propia.</div>
        ) : (
          <div style={{ display: "grid", gap: 6, maxHeight: 230, overflowY: "auto" }}>
            {learningProfile.words.slice(0, 30).map((item) => (
              <div key={item.term} style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center", borderTop: "1px solid var(--border-dim)", paddingTop: 6 }}>
                <div style={{ minWidth: 0 }}>
                  <strong style={{ color: "var(--neon-cyan)", fontSize: 11 }}>{item.term}</strong>
                  <span style={{ color: "var(--text-muted)", fontSize: 9, marginLeft: 8 }}>×{item.count}</span>
                  {item.meaning && <div style={{ color: "var(--text-muted)", fontSize: 10 }}>{item.meaning}</div>}
                </div>
                <button className="hbg-btn hbg-btn-danger" aria-label={"Eliminar " + item.term} style={{ padding: "3px 7px", fontSize: 9 }} onClick={() => onRemoveWord(item.term)}>✕</button>
              </div>
            ))}
          </div>
        )}
        {learningProfile.phrases.length > 0 && (
          <div style={{ marginTop: 12, borderTop: "1px solid var(--border-dim)", paddingTop: 8 }}>
            <div className="section-title">// EXPRESIONES QUE UTILIZAS</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {learningProfile.phrases.slice(0, 16).map((item) => (
                <span key={item.phrase} className="hbg-badge" title={item.count + " apariciones"}>{item.phrase} · {item.count}</span>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="hbg-card" style={{ marginBottom: 14 }}>
        <div className="section-title">// PERFIL DE RECONOCIMIENTO DE VOZ</div>
        <p style={{ color: "var(--text-muted)", fontSize: 11, lineHeight: 1.6 }}>
          Enseña a INSTINTO cómo corregir palabras que el reconocimiento de voz suele interpretar mal. Estas reglas se aplican localmente antes de procesar comandos. No se guardan muestras de audio ni se crea una copia de tu voz.
        </p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "10px 0" }}>
          <input className="hbg-input" aria-label="Texto reconocido incorrectamente" placeholder="Reconoce: instino" value={heardAs} onChange={(event) => setHeardAs(event.target.value)} maxLength={100} style={{ flex: "1 1 120px" }} />
          <input className="hbg-input" aria-label="Texto correcto" placeholder="Debe decir: INSTINTO" value={preferred} onChange={(event) => setPreferred(event.target.value)} maxLength={100} style={{ flex: "1 1 120px" }} />
          <button className="hbg-btn hbg-btn-primary" disabled={!learningProfile.enabled || !learningProfile.voiceLearningEnabled || !heardAs.trim() || !preferred.trim()} onClick={() => { onAddCorrection(heardAs, preferred); setHeardAs(""); setPreferred(""); }}>+ CORREGIR</button>
        </div>
        {learningProfile.speechCorrections.length === 0 ? (
          <div style={{ color: "var(--text-muted)", fontSize: 10 }}>Todavía no hay correcciones de pronunciación/transcripción.</div>
        ) : learningProfile.speechCorrections.map((item) => (
          <div key={item.heardAs} style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center", borderTop: "1px solid var(--border-dim)", padding: "6px 0" }}>
            <span style={{ fontSize: 10, color: "var(--text-primary)" }}><s>{item.heardAs}</s> → <strong style={{ color: "var(--neon-green)" }}>{item.preferred}</strong></span>
            <button className="hbg-btn hbg-btn-danger" aria-label={"Eliminar corrección " + item.heardAs} style={{ padding: "3px 7px", fontSize: 9 }} onClick={() => onRemoveCorrection(item.heardAs)}>✕</button>
          </div>
        ))}
      </div>
      <div className="hbg-card" style={{ background: "var(--bg-deep)", borderColor: "var(--border-dim)" }}>
        <div className="section-title">// RESPONSABILIDADES DEL MÓDULO</div>
        <ul style={{ margin: 0, paddingLeft: 18, color: "var(--text-muted)", fontSize: 11, lineHeight: 1.8 }}>
          <li>Interpreta la idea y el género seleccionados.</li><li>Propone una estructura con versos, coro y puente.</li><li>Entrega un borrador al módulo Creativo; no modifica letras guardadas.</li><li>El diccionario y las correcciones permanecen en este dispositivo.</li>
        </ul>
        {learningStatus && <div role="status" style={{ marginTop: 8, color: "var(--text-muted)", fontSize: 10 }}>{learningStatus}</div>}
        <button className="hbg-btn hbg-btn-danger" style={{ marginTop: 12, fontSize: 9 }} onClick={() => { if (window.confirm("¿Eliminar todas las palabras y correcciones aprendidas en este dispositivo?")) onClearLearning(); }}>BORRAR TODO EL APRENDIZAJE</button>
      </div>
    </section>
  );
}
