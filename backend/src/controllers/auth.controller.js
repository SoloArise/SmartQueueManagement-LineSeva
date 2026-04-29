import { z } from "zod";
import { loginUser, registerUser } from "../services/auth.service.js";
import { runtimeStore } from "../data/store.js";

const registerSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(6),
  role: z.enum(["USER", "ADMIN"]),
  orgId: z.string().optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

export async function register(req, res, next) {
  try {
    const payload = registerSchema.parse(req.body);
    const data = await registerUser(payload);
    res.status(201).json({
      message: "User registered",
      token: data.token,
      user: {
        id: data.user.id,
        name: data.user.name,
        email: data.user.email,
        role: data.user.role,
        orgId: data.user.orgId,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function login(req, res, next) {
  try {
    const payload = loginSchema.parse(req.body);
    const data = await loginUser(payload);
    res.json({
      message: "Login successful",
      token: data.token,
      user: {
        id: data.user.id,
        name: data.user.name,
        email: data.user.email,
        role: data.user.role,
        orgId: data.user.orgId,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function me(req, res, next) {
  try {
    const user = runtimeStore.users.get(req.user.userId);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    const { id, name, email, role, orgId } = user;
    const safeUser = { id, name, email, role, orgId };
    res.json(safeUser);
  } catch (error) {
    next(error);
  }
}
