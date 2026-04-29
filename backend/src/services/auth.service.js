import bcrypt from "bcryptjs";
import { nanoid } from "nanoid";
import { runtimeStore } from "../data/store.js";
import { signToken } from "../utils/jwt.js";

export async function registerUser({ name, email, password, role, orgId = null }) {
  const normalizedEmail = email.trim().toLowerCase();
  const existing = Array.from(runtimeStore.users.values()).find(
    (user) => user.email === normalizedEmail
  );
  if (existing) {
    throw new Error("Email already in use");
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = {
    id: nanoid(),
    name,
    email: normalizedEmail,
    passwordHash,
    role,
    orgId,
    createdAt: new Date(),
  };
  runtimeStore.users.set(user.id, user);

  const token = signToken({ userId: user.id, role: user.role, orgId: user.orgId });
  return { user, token };
}

export async function loginUser({ email, password }) {
  const normalizedEmail = email.trim().toLowerCase();
  const user = Array.from(runtimeStore.users.values()).find(
    (candidate) => candidate.email === normalizedEmail
  );
  if (!user) {
    throw new Error("Invalid credentials");
  }

  const validPassword = await bcrypt.compare(password, user.passwordHash);
  if (!validPassword) {
    throw new Error("Invalid credentials");
  }

  const token = signToken({ userId: user.id, role: user.role, orgId: user.orgId });
  return { user, token };
}
