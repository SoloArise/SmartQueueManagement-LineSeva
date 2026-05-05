import { verifyToken } from "../utils/jwt.js";

export function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;

  if (!token) {
    return res.status(401).json({ message: "Unauthorized: missing token" });
  }

  try {
    const payload = verifyToken(token);
    req.user = payload;
    return next();
  } catch (_error) {
    return res.status(401).json({ message: "Unauthorized: invalid token" });
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ message: "Forbidden" });
    }
    return next();
  };
}

/**
 * Admins are locked to their JWT orgId.
 * Customers may visit any organization queue; authorization is enforced per-token via userId checks.
 */
export function requireOrgScope() {
  return (req, res, next) => {
    const orgId = req.params.orgId;
    if (!req.user) {
      return res.status(401).json({ message: "Unauthorized: missing token" });
    }
    if (req.user.role === "ADMIN" && req.user.orgId !== orgId) {
      return res.status(403).json({ message: "Forbidden for this organization" });
    }
    return next();
  };
}
