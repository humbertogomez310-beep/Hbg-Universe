/** UI visibility is a defense-in-depth check; server Authority remains decisive. */
export function canAccessOwnerOnlyModule(isOwner: boolean, checking: boolean): boolean {
  return isOwner && !checking;
}
