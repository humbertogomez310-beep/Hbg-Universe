import { hbgCore, type HBGModuleCapability } from "./hbgCore.ts";
import { isHBGActionName, type HBGActionName } from "./types.ts";

export interface AITool {
  name: HBGActionName;
  description: string;
  parameters: {
    type: "object";
    properties: Record<string, unknown>;
    required?: string[];
    additionalProperties?: boolean;
  };
}

const EMPTY_PARAMETERS: AITool["parameters"] = {
  type: "object",
  properties: {},
  additionalProperties: false,
};

const STRING = (description: string, maxLength = 240) => ({
  type: "string",
  description,
  maxLength,
});
const BOOLEAN = (description: string) => ({ type: "boolean", description });
const INTEGER = (description: string, minimum = 1) => ({ type: "integer", description, minimum });
const NUMBER = (description: string, minimum: number, maximum: number) => ({
  type: "number",
  description,
  minimum,
  maximum,
});
const ENUM = (description: string, values: string[]) => ({
  type: "string",
  description,
  enum: values,
});

const MOOD_MODES = [
  "party", "focus", "creative", "chill", "nostalgia", "sad",
  "happy", "romantic", "dance", "sing", "ambient", "normal",
] as const;

const PARAMETER_SCHEMAS: Partial<Record<HBGActionName, AITool["parameters"]>> = {
  "music.shuffle": {
    type: "object",
    properties: { enabled: BOOLEAN("Activa o desactiva el modo aleatorio.") },
    required: ["enabled"],
    additionalProperties: false,
  },
  "music.repeat": {
    type: "object",
    properties: { mode: ENUM("Modo de repetición.", ["off", "all", "one"]) },
    required: ["mode"],
    additionalProperties: false,
  },
  "music.mood": {
    type: "object",
    properties: { mode: ENUM("Ambiente musical de VIBRA.", [...MOOD_MODES]) },
    required: ["mode"],
    additionalProperties: false,
  },
  "music.direct": {
    type: "object",
    properties: {
      text: STRING("Preferencia, género, época, actividad o dirección musical."),
      goal: STRING("Objetivo musical; alternativa a text."),
    },
    additionalProperties: false,
  },
  "music.autoDj": {
    type: "object",
    properties: { enabled: BOOLEAN("Activa o desactiva Auto DJ.") },
    required: ["enabled"],
    additionalProperties: false,
  },
  "music.party": {
    type: "object",
    properties: { enabled: BOOLEAN("Activa o desactiva Fiesta PRO.") },
    required: ["enabled"],
    additionalProperties: false,
  },
  "music.search": {
    type: "object",
    properties: { query: STRING("Título, artista o álbum a buscar.", 180) },
    required: ["query"],
    additionalProperties: false,
  },
  "music.playTrack": {
    type: "object",
    properties: {
      id: STRING("ID exacto de la pista encontrada en la búsqueda.", 180),
      index: INTEGER("Posición de la pista en los resultados de búsqueda."),
    },
    additionalProperties: false,
  },
  "music.favorite": {
    type: "object",
    properties: {
      id: STRING("ID de la pista; omitir para usar la pista actual.", 180),
      mode: ENUM("Acción sobre favoritos.", ["add", "remove", "toggle"]),
    },
    additionalProperties: false,
  },
  "music.volume": {
    type: "object",
    properties: { volume: NUMBER("Volumen solicitado; omitirlo para consultar el actual.", 0, 100) },
    additionalProperties: false,
  },
  "music.favorite": {
    type: "object",
    properties: {
      id: STRING("ID de la pista; omitir para usar la pista actual.", 180),
      mode: ENUM("Acción sobre favoritos.", ["add", "remove", "toggle"]),
    },
    additionalProperties: false,
  },
  "music.playlist": {
    type: "object",
    properties: {
      mode: ENUM("Operación de playlist.", ["play", "create", "add", "remove", "move"]),
      name: STRING("Nombre o ID de la playlist.", 100),
      query: STRING("Tema para una playlist nueva.", 180),
      id: STRING("ID de la pista.", 180),
      index: INTEGER("Nueva posición de la pista (índice desde cero).", 0),
    },
    required: ["mode"],
    additionalProperties: false,
  },
  "universe.navigate": {
    type: "object",
    properties: { module: ENUM("Módulo público destino.", ["universo", "instinto", "vibra"]) },
    required: ["module"],
    additionalProperties: false,
  },
  "instinto.generateIdea": {
    type: "object",
    properties: { context: STRING("Tema o contexto de la idea creativa.", 240) },
    additionalProperties: false,
  },
  "instinto.createLyricDraft": {
    type: "object",
    properties: { title: STRING("Título del borrador de letra.", 80) },
    required: ["title"],
    additionalProperties: false,
  },
  "instinto.createSong": {
    type: "object",
    properties: {
      title: STRING("Título de la canción.", 100),
      concept: STRING("Concepto o historia de la canción.", 1200),
    },
    additionalProperties: false,
  },
};

function canExecuteCapability(capability: HBGModuleCapability): boolean {
  // P1-B only exposes actions without permission/auth requirements. HBG Authority
  // remains responsible for any future enforcement beyond this AI boundary.
  return !capability.requiredPermission && !capability.requiresUserAuth;
}

export function getCapabilitiesAsTools(
  opts?: { permittedOnly?: boolean },
): AITool[] {
  return hbgCore
    .getCapabilities()
    .filter((capability) => capability.enabled === true)
    .filter((capability) => isHBGActionName(capability.action))
    .filter((capability) => !opts?.permittedOnly || canExecuteCapability(capability))
    .map((capability) => ({
      name: capability.action as HBGActionName,
      description: capability.description || capability.name,
      parameters: PARAMETER_SCHEMAS[capability.action as HBGActionName] ?? EMPTY_PARAMETERS,
    }));
}
