export const ROLES = Object.freeze({
  MASTER_ADMIN: "master_admin",
  USER: "user"
});

export function isActiveActor(actor) {
  return Boolean(actor && actor.id && actor.is_active !== false);
}

export function canAccessAdmin(actor) {
  return isActiveActor(actor) && actor.role === ROLES.MASTER_ADMIN;
}

export function canReadUserResource(actor, ownerUserId) {
  if (!isActiveActor(actor) || !ownerUserId) return false;
  return canAccessAdmin(actor) || actor.id === ownerUserId;
}

export function canMutateUserResource(actor, ownerUserId) {
  if (!isActiveActor(actor) || !ownerUserId) return false;
  return actor.id === ownerUserId || canAccessAdmin(actor);
}

export function assertCanReadUserResource(actor, ownerUserId) {
  if (!canReadUserResource(actor, ownerUserId)) {
    throw new Error("Forbidden: user cannot read this resource");
  }
}

export function userScopedWhere(actor, requestedUserId) {
  if (!isActiveActor(actor)) {
    throw new Error("Unauthorized");
  }

  if (canAccessAdmin(actor)) {
    return requestedUserId ? { user_id: requestedUserId } : {};
  }

  if (requestedUserId && requestedUserId !== actor.id) {
    throw new Error("Forbidden: requested user scope is not owned by actor");
  }

  return { user_id: actor.id };
}
