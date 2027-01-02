import { useEffect, useRef, useState } from "react";
import { ownerSession } from "../core/ownerSession";

interface OwnerGateProps {
  onClose: () => void;
  onSuccess: () => void;
}

// Pantalla de verificación del propietario. No expone detalles internos de autenticación.
export function OwnerGate({ onClose, onSuccess }: OwnerGateProps) {
  const [credential, setCredential] = useState("");
  const [visible, setVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const mounted = useRef(true);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  const submittingRef = useRef(submitting);
  const restoreFocusRef = useRef(true);
  onCloseRef.current = onClose;
  submittingRef.current = submitting;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog?.querySelector<HTMLInputElement>("#owner-gate-input")?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !submittingRef.current) {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab" || !dialog) return;
      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(
        'input:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex="-1"])',
      )).filter((element) => element.getClientRects().length > 0);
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
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      if (restoreFocusRef.current && previouslyFocused?.isConnected) previouslyFocused.focus();
    };
  }, []);

  const submit = async () => {
    if (submitting || credential.length === 0) return;
    setSubmitting(true);
    setMessage("");
    const attempt = credential;
    const result = await ownerSession.login(attempt);
    if (!mounted.current) return;
    setCredential("");
    setVisible(false);
    setSubmitting(false);
    if (result.ok) {
      onSuccess();
      return;
    }
    setMessage(result.reason === "limited" ? "Intenta más tarde." : "No se pudo verificar.");
  };

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="Verificación del propietario"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget && !submittingRef.current) {
          restoreFocusRef.current = false;
          onCloseRef.current();
        }
      }}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1000,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
        background: "rgba(2, 6, 14, 0.94)",
      }}
    >
      <div className="hbg-card" style={{ width: "100%", maxWidth: 380, padding: 20 }}>
        <div
          style={{
            fontFamily: "var(--font-display)",
            fontSize: 16,
            letterSpacing: "0.06em",
            color: "var(--neon-cyan)",
            marginBottom: 6,
          }}
        >
          Verificación necesaria
        </div>
        <div style={{ fontFamily: "var(--font-ui)", fontSize: 13, color: "var(--text-secondary)", marginBottom: 14 }}>
          Introduce tu contraseña para continuar.
        </div>
        <label
          htmlFor="owner-gate-input"
          style={{ display: "block", fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--text-muted)", marginBottom: 6 }}
        >
          Contraseña
        </label>
        <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
          <input
            id="owner-gate-input"
            type={visible ? "text" : "password"}
            value={credential}
            onChange={(event) => setCredential(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") void submit();
            }}
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            autoFocus
            style={{
              flex: 1,
              minWidth: 0,
              fontSize: 16,
              padding: "10px 12px",
              borderRadius: 8,
              border: "1px solid var(--border-color, #1f3a52)",
              background: "rgba(0,0,0,0.35)",
              color: "var(--text-primary)",
            }}
          />
          <button
            type="button"
            className="hbg-btn hbg-btn-ghost"
            style={{ padding: "6px 10px", fontSize: 10 }}
            onClick={() => setVisible((current) => !current)}
          >
            {visible ? "Ocultar" : "Mostrar"}
          </button>
        </div>
        {message && (
          <div role="alert" style={{ marginBottom: 10 }}>
            <div style={{ fontFamily: "var(--font-ui)", fontSize: 13, color: "#ff4d6d" }}>{message}</div>

          </div>
        )}
        <div style={{ display: "flex", gap: 8 }}>
          <button
            type="button"
            className="hbg-btn hbg-btn-primary"
            style={{ flex: 1 }}
            disabled={submitting || credential.length === 0}
            onClick={() => void submit()}
          >
            {submitting ? "Verificando…" : "Entrar"}
          </button>
          <button
            type="button"
            className="hbg-btn hbg-btn-ghost"
            disabled={submitting}
            onClick={() => {
              setCredential("");
              setVisible(false);
              onClose();
            }}
          >
            Cancelar
          </button>
        </div>
      </div>
    </div>
  );
}