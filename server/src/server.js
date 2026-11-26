import "dotenv/config";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import app from "./app.js";

// Vercel and other serverless hosts consume the default export.
export default app;

// Start an HTTP listener for local development (`npm run dev`).
const isDirectRun = process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1]);
if (isDirectRun && !process.env.VERCEL) {
  const port = Number(process.env.PORT) || 5000;
  app.listen(port, () => console.log(`LinkLite API listening on http://localhost:${port}`));
}
