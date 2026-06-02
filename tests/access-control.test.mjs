import assert from "node:assert/strict";
import test from "node:test";
import {
  canAccessAdmin,
  canMutateUserResource,
  canReadUserResource,
  isActiveActor,
  userScopedWhere
} from "../src/lib/access-control-core.mjs";

const admin = { id: "admin-1", role: "master_admin", is_active: true };
const userA = { id: "user-a", role: "user", is_active: true };
const userB = { id: "user-b", role: "user", is_active: true };
const inactiveAdmin = { id: "admin-2", role: "master_admin", is_active: false };

test("active actors are required for any access", () => {
  assert.equal(isActiveActor(userA), true);
  assert.equal(isActiveActor(null), false);
  assert.equal(isActiveActor(inactiveAdmin), false);
  assert.equal(canAccessAdmin(inactiveAdmin), false);
});

test("regular users can only read and mutate their own resources", () => {
  assert.equal(canReadUserResource(userA, "user-a"), true);
  assert.equal(canReadUserResource(userA, "user-b"), false);
  assert.equal(canMutateUserResource(userA, "user-a"), true);
  assert.equal(canMutateUserResource(userA, "user-b"), false);
});

test("master admin can read and mutate user resources", () => {
  assert.equal(canAccessAdmin(admin), true);
  assert.equal(canReadUserResource(admin, "user-a"), true);
  assert.equal(canMutateUserResource(admin, "user-b"), true);
});

test("userScopedWhere forces regular users to their own user_id", () => {
  assert.deepEqual(userScopedWhere(userA), { user_id: "user-a" });
  assert.deepEqual(userScopedWhere(userA, "user-a"), { user_id: "user-a" });
  assert.throws(() => userScopedWhere(userA, "user-b"), /Forbidden/);
});

test("userScopedWhere allows master admin to inspect all or one user", () => {
  assert.deepEqual(userScopedWhere(admin), {});
  assert.deepEqual(userScopedWhere(admin, "user-b"), { user_id: "user-b" });
});
