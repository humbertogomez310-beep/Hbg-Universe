import assert from "node:assert/strict";
import test from "node:test";
import { createInstintoBackup, detachInstintoProjectDraft, parseInstintoBackup, snapshotInstintoProjectWorkspace, serializeInstintoBackup, MAX_INSTINTO_BACKUP_BYTES } from "./instintoBackup.ts";

const sample = () => createInstintoBackup(
  [{
    id: "note-1",
    title: "Idea",
    content: "Contenido de prueba",
    category: "ideas",
    createdAt: "2026-11-22T10:00:00.000Z",
    updatedAt: "2026-11-22T10:00:00.000Z",
    pinned: false,
    favorite: true,
    tags: ["hbg"],
    deleted: true,
    projectId: "project-1",
  }],
  [{
    id: "lyric-1",
    title: "Canción",
    sections: [{ id: "section-1", type: "verso", content: "Una línea" }],
    createdAt: "2026-11-22T10:00:00.000Z",
    updatedAt: "2026-11-22T10:00:00.000Z",
    projectId: "project-1",
  }],
  [{
    id: "project-1",
    name: "Proyecto",
    description: "Descripción",
    status: "en_progreso",
    color: "var(--neon-cyan)",
    createdAt: "2026-11-22T10:00:00.000Z",
    workspace: { title: "Borrador", content: "Avance", category: "ideas", tags: [], projectId: "project-1" },
  }],
  { title: "Borrador", content: "Sin terminar", category: "notas", tags: ["draft"], projectId: "project-1" },
  "2026-11-22T11:00:00.000Z",
);

test("INSTINTO backup preserves notes including trash, lyrics, projects, and draft", () => {
  const backup = parseInstintoBackup(sample());
  assert.equal(backup.notes.length, 1);
  assert.equal(backup.notes[0].deleted, true);
  assert.equal(backup.lyrics[0].sections[0].content, "Una línea");
  assert.equal(backup.projects[0].status, "en_progreso");
  assert.equal(backup.draft.content, "Sin terminar");
  assert.equal(backup.notes[0].projectId, "project-1");
  assert.equal(backup.lyrics[0].projectId, "project-1");
  assert.equal(backup.projects[0].workspace?.content, "Avance");
  assert.equal(backup.draft.projectId, "project-1");
});

test("INSTINTO backup rejects unknown versions and malformed collection entries", () => {
  const backup = sample();
  assert.throws(() => parseInstintoBackup({ ...backup, format: "old-format" }), /respaldo válido/i);
  assert.throws(() => parseInstintoBackup({ ...backup, notes: [{ id: "../escape" }] }), /respaldo válido/i);
  assert.throws(() => parseInstintoBackup({ ...backup, lyrics: [{ ...backup.lyrics[0], sections: "invalid" }] }), /respaldo válido/i);
  assert.throws(() => parseInstintoBackup({ ...backup, projects: [{ ...backup.projects[0], status: "running" }] }), /respaldo válido/i);
});

test("INSTINTO backup enforces collection and field size limits", () => {
  const backup = sample();
  assert.throws(() => parseInstintoBackup({ ...backup, notes: Array(10_001).fill(backup.notes[0]) }), /respaldo válido/i);
  assert.throws(() => parseInstintoBackup({
    ...backup,
    draft: { ...backup.draft, content: "x".repeat(100_001) },
  }), /respaldo válido/i);
});


test("INSTINTO backup accepts legacy projects without workspace or project links", () => {
  const backup = sample();
  const legacy = {
    ...backup,
    notes: backup.notes.map(({ projectId, ...note }) => note),
    lyrics: backup.lyrics.map(({ projectId, ...lyric }) => lyric),
    projects: backup.projects.map(({ workspace, ...project }) => project),
    draft: (({ projectId, ...draft }) => draft)(backup.draft),
  };
  assert.doesNotThrow(() => parseInstintoBackup(legacy));
});

test("INSTINTO backup rejects malformed project workspace links", () => {
  const backup = sample();
  assert.throws(() => parseInstintoBackup({
    ...backup,
    projects: [{ ...backup.projects[0], workspace: { title: 4, content: "bad", category: "ideas", tags: [] } }],
  }), /respaldo válido/i);
});


test("INSTINTO backup rejects a workspace linked to a different project", () => {
  const backup = sample();
  assert.throws(() => parseInstintoBackup({
    ...backup,
    projects: [{ ...backup.projects[0], workspace: { ...backup.projects[0].workspace, projectId: "another-project" } }],
  }), /respaldo válido/i);
});


test("INSTINTO backup snapshots the latest editor into the active project", () => {
  const backup = sample();
  const currentDraft = {
    title: "Último título",
    content: "Texto escrito justo antes de exportar",
    category: "ideas",
    tags: ["actual"],
    projectId: "project-1",
  };
  const projects = snapshotInstintoProjectWorkspace(backup.projects, currentDraft);
  const exported = createInstintoBackup(backup.notes, backup.lyrics, projects, currentDraft);
  const restored = parseInstintoBackup(exported);
  assert.equal(restored.draft.content, currentDraft.content);
  assert.equal(restored.draft.projectId, "project-1");
  assert.equal(restored.projects[0].workspace?.content, currentDraft.content);
  assert.deepEqual(restored.projects[0].workspace?.tags, ["actual"]);
});

test("deleting an active INSTINTO project preserves the latest editor as an unlinked draft", () => {
  const currentDraft = {
    title: "Texto aún no auto guardado",
    content: "No debe perderse al eliminar el proyecto",
    category: "notas",
    tags: ["pendiente"],
    projectId: "project-1",
  };
  const detached = detachInstintoProjectDraft(currentDraft, "project-1");
  assert.equal(detached.content, currentDraft.content);
  assert.equal(detached.title, currentDraft.title);
  assert.deepEqual(detached.tags, currentDraft.tags);
  assert.equal("projectId" in detached, false);
  assert.equal(detachInstintoProjectDraft(currentDraft, "other-project").projectId, "project-1");
});


test("full backup serialization stays within the same 10 MB limit enforced by import", () => {
  const backup = sample();
  const serialized = serializeInstintoBackup(backup);
  assert.deepEqual(JSON.parse(serialized), backup);
  assert.ok(new TextEncoder().encode(serialized).byteLength <= MAX_INSTINTO_BACKUP_BYTES);

  const oversized = createInstintoBackup(
    Array.from({ length: 110 }, (_, index) => ({
      id: `large-note-${index}`,
      title: "Large note",
      content: "x".repeat(100_000),
      category: "notas",
      createdAt: "2026-12-13T00:00:00.000Z",
      updatedAt: "2026-12-13T00:00:00.000Z",
      pinned: false,
      favorite: false,
      tags: [],
      deleted: false,
    })),
    [],
    [],
    { title: "", content: "", category: "notas", tags: [] },
  );
  assert.throws(() => serializeInstintoBackup(oversized), /límite de 10 MB/);
});
