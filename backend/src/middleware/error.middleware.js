import { ZodError } from "zod";

export function notFoundHandler(_req, res) {
  res.status(404).json({ message: "Route not found" });
}

export function errorHandler(error, _req, res, _next) {
  console.error(error);

  if (error instanceof ZodError) {
    return res.status(400).json({
      message: "Validation failed",
      issues: error.flatten(),
    });
  }

  const msg = error.message || "Internal server error";
  let statusCode = Number(error.statusCode) || 500;

  if (/not found/i.test(msg)) statusCode = 404;
  else if (/^Unauthorized|^Invalid credentials/i.test(msg)) statusCode = 401;
  else if (/forbidden|only admin|only waiting|doctor not available/i.test(msg)) statusCode = 403;

  res.status(statusCode).json({ message: msg });
}
