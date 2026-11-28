// Copies MediaPipe's WASM runtime from node_modules into public/ so the face
// landmarker loads from our own origin (no CDN at runtime). Runs on postinstall,
// so the ~15 MB of WASM is never committed.
import { copyFile, mkdir, readdir } from "node:fs/promises";
import path from "node:path";

const from = path.join(process.cwd(), "node_modules", "@mediapipe", "tasks-vision", "wasm");
const to = path.join(process.cwd(), "public", "mediapipe", "wasm");

try {
  await mkdir(to, { recursive: true });
  // Only the non-module build is used (FilesetResolver.forVisionTasks default).
  const files = (await readdir(from)).filter((f) => f.startsWith("vision_wasm_internal."));
  await Promise.all(files.map((f) => copyFile(path.join(from, f), path.join(to, f))));
  console.log(`mediapipe: copied ${files.join(", ")} to public/mediapipe/wasm`);
} catch (error) {
  console.warn("mediapipe: could not copy WASM files:", error.message);
}
