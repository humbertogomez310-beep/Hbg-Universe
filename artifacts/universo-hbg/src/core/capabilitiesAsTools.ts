import { hbgCore, type HBGModuleCapability } from "./hbgCore.ts";

export interface AITool {
  name: string;
  description: string;
  parameters: {
    type: "object";
    properties: Record<string, unknown>;
    required?: string[];
  };
}

// TODO(P1-B / block 8): cuando el modelo local emita toolCalls,
// validar que toolCall.name ∈ HBGActionName antes de dispatchAction.
// Ver HBGActionName en types.ts. Sin esta validación, dispatchAction
// recibe string sin tipar y falla en runtime.

function canExecuteCapability(c: HBGModuleCapability): boolean {
  // TODO: P2-E4 hará enforcement real.
  return !c.requiredPermission && !c.requiresUserAuth;
}

export function getCapabilitiesAsTools(
  opts?: { permittedOnly?: boolean },
): AITool[] {
  return hbgCore
    .getCapabilities()
    .filter((capability) => capability.enabled === true)
    .filter((capability) => !opts?.permittedOnly || canExecuteCapability(capability))
    .map((capability) => ({
      name: capability.action,
      description: capability.description || capability.name,
      parameters: {
        type: "object" as const,
        properties: {},
      },
    }));
}
