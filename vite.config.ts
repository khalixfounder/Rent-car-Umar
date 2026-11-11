import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { handleApi, handleSite, readIndexHtml, renderHtml } from "./server/api.mjs";

// The dev server serves the project root, so private files must be refused explicitly.
const privatePath = /^\/(data|server|images\/photo-credits|umar rent car - texnik|package|tsconfig|vite\.config)/i;

const isPrivate = (url = "") => {
  let path = url.split("?")[0];
  try {
    path = decodeURIComponent(path);
  } catch {
    return true;
  }
  path = path.replace(/\\/g, "/").replace(/\/{2,}/g, "/").replace(/\/\.(?=\/)/g, "");
  return privatePath.test(path) || /\/\.\./.test(path) || /\/@fs\//.test(path);
};

export default defineConfig({
  plugins: [
    react(),
    {
      name: "umar-api",
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          if (isPrivate((req as { url?: string }).url)) {
            res.statusCode = 404;
            res.end("Not found");
            return;
          }
          const url = (req as { url?: string }).url ?? "/";
          const path = url.split("?")[0];
          const serve = async () => {
            if (await handleApi(req, res) || await handleSite(req, res)) return;
            if (/\.|^\/@|^\/src\/|^\/node_modules\//.test(path)) return next();
            const template = await server.transformIndexHtml(url, readIndexHtml());
            const page = renderHtml(path, template);
            res.writeHead(page.status, { "Content-Type": "text/html; charset=utf-8" });
            res.end(page.html);
          };
          serve().catch(next);
        });
      },
    },
  ],
  server: {
    watch: { ignored: ["**/data/**"] },
    fs: { deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", "**/data/**", "**/server/**"] },
  },
});
