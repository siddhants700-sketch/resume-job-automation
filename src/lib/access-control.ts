export type Role = "master_admin" | "user";

export type Actor = {
  id: string;
  email?: string;
  role: Role;
  is_active?: boolean;
};

export {
  ROLES,
  assertCanReadUserResource,
  canAccessAdmin,
  canMutateUserResource,
  canReadUserResource,
  isActiveActor,
  userScopedWhere
} from "./access-control-core.mjs";
