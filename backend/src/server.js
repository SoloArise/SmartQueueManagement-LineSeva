import { app } from "./app.js";
import { env } from "./config/env.js";
import { ensureMongoSetup } from "./utils/mongo.js";

async function startServer() {
  await ensureMongoSetup();
  const server = app.listen(env.port, () => {
    console.log(`Backend running on http://localhost:${env.port}`);
  });
  server.on("error", (err) => {
    if (err.code === "EADDRINUSE") {
      console.error(
        `Port ${env.port} is already in use. Stop the other backend (same terminal: Ctrl+C, or kill the PID on this port) or set PORT in .env.`
      );
    } else {
      console.error("Server listen error:", err);
    }
    process.exit(1);
  });
}

startServer().catch((error) => {
  console.error("Failed to start backend", error);
  process.exit(1);
});
