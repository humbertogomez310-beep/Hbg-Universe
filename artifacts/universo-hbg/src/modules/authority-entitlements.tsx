import { useCallback, useEffect, useState } from "react";

interface AuthorityUser {
  id: string;
  username: string;
}

interface EntitlementRecord {
  id: string;
  userId: string;
  username: string;
  capability: string;
  reason: string;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
}

interface AuthStateResponse {
  authenticated?: boolean;
  user?: { role?: string } | null;
  isDevelopment?: boolean;
}

function localDateTimeValue(date: Date): string {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function entitlementStatus(item: EntitlementRecord): "VIGENTE" | "EXPIRADO" | "REVOCADO" {
  if (item.revokedAt) return "REVOCADO";
  return new Date(item.expiresAt).getTime() > Date.now() ? "VIGENTE" : "EXPIRADO";
}

export function AuthorityEntitlementsSection() {
  const [ownerConfirmed, setOwnerConfirmed] = useState(false);
  const [isDevelopment, setIsDevelopment] = useState(false);
  const [users, setUsers] = useState<AuthorityUser[]>([]);
  const [entitlements, setEntitlements] = useState<EntitlementRecord[]>([]);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [reason, setReason] = useState("");
  const [expiresAt, setExpiresAt] = useState(() => localDateTimeValue(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)));
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [confirmRevokeId, setConfirmRevokeId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const authResponse = await fetch("/api/auth/me", { credentials: "include", cache: "no-store" });
      const auth = await authResponse.json().catch(() => null) as AuthStateResponse | null;
      const owner = authResponse.ok && auth?.authenticated === true && auth.user?.role === "owner";
      setOwnerConfirmed(owner);
      const development = owner && auth?.isDevelopment === true;
      setIsDevelopment(development);
      if (!development) {
        setUsers([]);
        setEntitlements([]);
        return;
      }

      const [usersResponse, grantsResponse] = await Promise.all([
        fetch("/api/authority/entitlements/users", { credentials: "include", cache: "no-store" }),
        fetch("/api/authority/entitlements", { credentials: "include", cache: "no-store" }),
      ]);
      const [usersBody, grantsBody] = await Promise.all([
        usersResponse.json().catch(() => null) as Promise<{ users?: AuthorityUser[]; error?: string } | null>,
        grantsResponse.json().catch(() => null) as Promise<{ entitlements?: EntitlementRecord[]; error?: string } | null>,
      ]);
      if (!usersResponse.ok) throw new Error(usersBody?.error ?? "No se pudo consultar la lista de usuarios.");
      if (!grantsResponse.ok) throw new Error(grantsBody?.error ?? "No se pudieron consultar las concesiones.");
      const nextUsers = Array.isArray(usersBody?.users) ? usersBody.users : [];
      setUsers(nextUsers);
      setEntitlements(Array.isArray(grantsBody?.entitlements) ? grantsBody.entitlements : []);
      setSelectedUserId((current) => nextUsers.some((user) => user.id === current) ? current : nextUsers[0]?.id ?? "");
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "HBG Authority no está disponible.");
      setUsers([]);
      setEntitlements([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const startDevelopment = async () => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/auth/development/start", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ purpose: "Administrar concesiones PRO de Universo HBG" }),
      });
      const body = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) throw new Error(body?.error ?? "No se pudo iniciar la sesión de desarrollo.");
      setNotice("Sesión de desarrollo OWNER iniciada.");
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo iniciar desarrollo.");
    } finally {
      setBusy(false);
    }
  };

  const endDevelopment = async () => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/auth/development/end", {
        method: "POST",
        credentials: "include",
      });
      const body = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) throw new Error(body?.error ?? "No se pudo cerrar la sesión de desarrollo.");
      setNotice("Sesión de desarrollo cerrada.");
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo cerrar desarrollo.");
    } finally {
      setBusy(false);
    }
  };

  const grant = async () => {
    if (!selectedUserId || reason.trim().length < 5 || !expiresAt) {
      setError("Selecciona un usuario, escribe un motivo y define una expiración.");
      return;
    }
    const expiry = new Date(expiresAt);
    if (!Number.isFinite(expiry.getTime()) || expiry.getTime() <= Date.now()) {
      setError("La expiración debe ser una fecha futura.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/authority/entitlements", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: selectedUserId,
          capability: "vibra.party_mode.pro",
          reason: reason.trim(),
          expiresAt: expiry.toISOString(),
        }),
      });
      const body = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) throw new Error(body?.error ?? "HBG Authority rechazó la concesión.");
      setReason("");
      setNotice("Derecho vibra.party_mode.pro concedido y auditado.");
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo conceder el derecho.");
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (id: string) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/authority/entitlements/" + encodeURIComponent(id), {
        method: "DELETE",
        credentials: "include",
      });
      const body = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) throw new Error(body?.error ?? "HBG Authority rechazó la revocación.");
      setNotice("Concesión revocada y auditada.");
      setConfirmRevokeId(null);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo revocar el derecho.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="hbg-card" style={{ marginBottom: 14 }}>
      <div className="section-title">// HBG AUTHORITY · DERECHOS FUNCIONALES PRO</div>
      <div style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--text-muted)", marginBottom: 12 }}>
        Identidad OWNER, sesión de desarrollo y concesiones persistidas en el servidor. Esta pantalla no concede permisos por estado local.
      </div>

      {!ownerConfirmed ? (
        <div role="alert" style={{ color: "var(--neon-pink)", fontFamily: "var(--font-mono)", fontSize: 11 }}>
          Se requiere una sesión OWNER confirmada por HBG Authority.
        </div>
      ) : !isDevelopment ? (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
          <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--text-muted)" }}>
            Modo USO · los derechos no se pueden administrar desde esta sesión.
          </span>
          <button className="hbg-btn hbg-btn-primary" disabled={busy || loading} onClick={() => void startDevelopment()}>
            INICIAR SESIÓN DE DESARROLLO
          </button>
        </div>
      ) : (
        <>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
            <span style={{ color: "var(--neon-green)", fontFamily: "var(--font-mono)", fontSize: 10 }}>OWNER · DESARROLLO AUTORIZADO</span>
            <button className="hbg-btn hbg-btn-ghost" disabled={busy} onClick={() => void endDevelopment()}>
              CERRAR SESIÓN DE DESARROLLO
            </button>
          </div>

          <div className="hbg-grid hbg-grid-2" style={{ gap: 10, marginBottom: 12 }}>
            <label style={{ display: "grid", gap: 5, color: "var(--text-muted)", fontFamily: "var(--font-mono)", fontSize: 10 }}>
              USUARIO DESTINO
              <select className="hbg-input" value={selectedUserId} onChange={(event) => setSelectedUserId(event.target.value)} disabled={busy || users.length === 0}>
                {users.length === 0 ? <option value="">No hay usuarios activos</option> : users.map((user) => (
                  <option key={user.id} value={user.id}>{user.username}</option>
                ))}
              </select>
            </label>
            <label style={{ display: "grid", gap: 5, color: "var(--text-muted)", fontFamily: "var(--font-mono)", fontSize: 10 }}>
              EXPIRACIÓN LOCAL
              <input className="hbg-input" type="datetime-local" value={expiresAt} onChange={(event) => setExpiresAt(event.target.value)} disabled={busy} />
            </label>
            <label style={{ display: "grid", gap: 5, color: "var(--text-muted)", fontFamily: "var(--font-mono)", fontSize: 10, gridColumn: "1 / -1" }}>
              MOTIVO DE LA CONCESIÓN
              <input className="hbg-input" value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} placeholder="Motivo obligatorio (5–500 caracteres)" disabled={busy} />
            </label>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 14 }}>
            <button className="hbg-btn hbg-btn-primary" disabled={busy || loading || !selectedUserId || reason.trim().length < 5} onClick={() => void grant()}>
              CONCEDER VIBRA PARTY PRO
            </button>
            <button className="hbg-btn hbg-btn-ghost" disabled={busy || loading} onClick={() => void refresh()}>
              ACTUALIZAR
            </button>
            <span style={{ color: "var(--text-muted)", fontFamily: "var(--font-mono)", fontSize: 9 }}>Capacidad fija: vibra.party_mode.pro · máximo 365 días</span>
          </div>

          <div className="section-title">// REGISTRO DE CONCESIONES · HASTA 100</div>
          {loading ? (
            <div style={{ color: "var(--text-muted)", fontFamily: "var(--font-mono)", fontSize: 10 }}>Consultando HBG Authority…</div>
          ) : entitlements.length === 0 ? (
            <div style={{ color: "var(--text-muted)", fontFamily: "var(--font-mono)", fontSize: 10 }}>Todavía no hay concesiones registradas.</div>
          ) : (
            <div className="hbg-list">
              {entitlements.map((item) => {
                const status = entitlementStatus(item);
                return (
                  <div key={item.id} className="hbg-list-item" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                    <div style={{ minWidth: 0, flex: "1 1 240px" }}>
                      <div style={{ color: "var(--text-primary)", fontSize: 11 }}>{item.username} · {item.capability}</div>
                      <div style={{ color: "var(--text-muted)", fontFamily: "var(--font-mono)", fontSize: 9, marginTop: 4 }}>
                        {status} · vence {new Date(item.expiresAt).toLocaleString()} · {item.reason}
                      </div>
                    </div>
                    {item.revokedAt ? (
                      <span style={{ color: "var(--text-muted)", fontFamily: "var(--font-mono)", fontSize: 9 }}>REVOCADO</span>
                    ) : (
                      <>
                        <button
                          className="hbg-btn hbg-btn-ghost"
                          disabled={busy}
                          onClick={() => {
                            if (confirmRevokeId === item.id) void revoke(item.id);
                            else setConfirmRevokeId(item.id);
                          }}
                        >
                          {confirmRevokeId === item.id ? "CONFIRMAR REVOCACIÓN" : "REVOCAR"}
                        </button>
                        {confirmRevokeId === item.id && (
                          <button className="hbg-btn hbg-btn-ghost" disabled={busy} onClick={() => setConfirmRevokeId(null)}>
                            CANCELAR
                          </button>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {error && <div role="alert" style={{ marginTop: 10, color: "var(--neon-pink)", fontFamily: "var(--font-mono)", fontSize: 10 }}>{error}</div>}
      {notice && <div role="status" style={{ marginTop: 10, color: "var(--neon-green)", fontFamily: "var(--font-mono)", fontSize: 10 }}>{notice}</div>}
    </section>
  );
}
