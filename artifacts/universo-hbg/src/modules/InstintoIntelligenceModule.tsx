interface InstintoIntelligenceModuleProps {
  title: string;
  concept: string;
  genre: string;
  busy: boolean;
  status: string;
  onTitleChange: (value: string) => void;
  onConceptChange: (value: string) => void;
  onGenreChange: (value: string) => void;
  onGenerate: () => void;
}

export function InstintoIntelligenceModule({
  title,
  concept,
  genre,
  busy,
  status,
  onTitleChange,
  onConceptChange,
  onGenreChange,
  onGenerate,
}: InstintoIntelligenceModuleProps) {
  return (
    <section aria-labelledby="instinto-intelligence-title">
      <div className="hbg-card" style={{ marginBottom: 14, borderColor: "rgba(124,77,255,0.4)" }}>
        <div className="section-title" id="instinto-intelligence-title">// INSTINTO INTELIGENTE · ASISTENTE DE COMPOSICIÓN</div>
        <p style={{ color: "var(--text-muted)", fontSize: 11, lineHeight: 1.6, margin: "0 0 10px" }}>
          Convierte tu idea en un borrador musical editable. Puede trabajar sin conexión mediante reglas locales; la generación remota solo se utiliza si está configurada y disponible.
        </p>
        <label htmlFor="instinto-intelligence-title-input" className="sr-only">Título de la canción</label>
        <input
          id="instinto-intelligence-title-input"
          className="hbg-input"
          placeholder="Título de la canción (opcional)…"
          value={title}
          onChange={(event) => onTitleChange(event.target.value)}
          maxLength={100}
          style={{ marginBottom: 8 }}
        />
        <label htmlFor="instinto-intelligence-concept" className="sr-only">Idea e historia de la canción</label>
        <textarea
          id="instinto-intelligence-concept"
          className="hbg-input hbg-textarea"
          placeholder="Describe la historia, emoción o idea central de la canción…"
          value={concept}
          onChange={(event) => onConceptChange(event.target.value)}
          maxLength={1200}
          rows={4}
          style={{ marginBottom: 8 }}
        />
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <label htmlFor="instinto-intelligence-genre" className="sr-only">Género musical</label>
          <select
            id="instinto-intelligence-genre"
            className="hbg-input"
            value={genre}
            onChange={(event) => onGenreChange(event.target.value)}
            style={{ flex: 1, minWidth: 130 }}
          >
            <option value="pop">Pop</option>
            <option value="urbano">Urbano</option>
            <option value="rap">Rap / Hip-hop</option>
            <option value="rock">Rock</option>
            <option value="regional">Regional</option>
            <option value="balada">Balada</option>
            <option value="libre">Libre / experimental</option>
          </select>
          <button
            className="hbg-btn hbg-btn-primary"
            onClick={onGenerate}
            disabled={busy || concept.trim().length < 8}
          >
            {busy ? "PROCESANDO…" : "◈ DESARROLLAR IDEA"}
          </button>
        </div>
        {status && (
          <div role="status" aria-live="polite" style={{ marginTop: 8, fontFamily: "var(--font-mono)", fontSize: 10, lineHeight: 1.6, color: "var(--text-muted)" }}>
            {status}
          </div>
        )}
      </div>
      <div className="hbg-card" style={{ background: "var(--bg-deep)", borderColor: "var(--border-dim)" }}>
        <div className="section-title">// RESPONSABILIDADES DEL MÓDULO</div>
        <ul style={{ margin: 0, paddingLeft: 18, color: "var(--text-muted)", fontSize: 11, lineHeight: 1.8 }}>
          <li>Interpreta la idea y el género seleccionados.</li>
          <li>Propone una estructura con versos, coro y puente.</li>
          <li>Entrega un borrador al módulo Creativo; no modifica letras guardadas.</li>
          <li>La composición se guarda únicamente como una canción nueva.</li>
        </ul>
        <p style={{ margin: "8px 0 0", color: "var(--text-muted)", fontSize: 10 }}>
          Las reglas locales son automatización determinista, no un modelo de IA generativa.
        </p>
      </div>
    </section>
  );
}
