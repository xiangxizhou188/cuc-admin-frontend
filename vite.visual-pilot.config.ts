import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
const image=readFileSync(new URL("../outputs/cuc-copper-visual-pilot/generation-recovery/raw/connector.webp",import.meta.url));
export default defineConfig({root:fileURLToPath(new URL("./visual-pilot",import.meta.url)),plugins:[react()],publicDir:false,
  define:{__PILOT_BASE__:JSON.stringify(`data:image/webp;base64,${image.toString("base64")}`),__PILOT_REVISION__:JSON.stringify(createHash("sha256").update(image).digest("hex"))},
  server:{host:"127.0.0.1",port:8950,strictPort:true,fs:{allow:[fileURLToPath(new URL("../",import.meta.url))]}},
});
