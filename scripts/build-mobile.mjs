import fs from "fs";
import path from "path";
import { execSync } from "child_process";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const webDir = path.resolve(__dirname, "..");
const apkDir = path.resolve(webDir, "../apk");
const outDir = path.join(webDir, "out");

console.log("=== Chill Music Mobile Build Pipeline ===");
console.log("Web dir:", webDir);
console.log("APK dir:", apkDir);

// 1. Build Next.js
console.log("\n[1/5] Building Next.js application...");
execSync("npm run build", { cwd: webDir, stdio: "inherit" });

// 2. Prepare out directory
console.log("\n[2/5] Assembling static export folder (out)...");
if (fs.existsSync(outDir)) {
  fs.rmSync(outDir, { recursive: true, force: true });
}
fs.mkdirSync(outDir, { recursive: true });

// Copy public assets
const publicDir = path.join(webDir, "public");
if (fs.existsSync(publicDir)) {
  fs.cpSync(publicDir, outDir, { recursive: true });
}

// Copy _next/static
const nextStaticDir = path.join(webDir, ".next/static");
const outNextStaticDir = path.join(outDir, "_next/static");
fs.mkdirSync(path.dirname(outNextStaticDir), { recursive: true });
if (fs.existsSync(nextStaticDir)) {
  fs.cpSync(nextStaticDir, outNextStaticDir, { recursive: true });
}

// Copy HTML pages from .next/server/app
const serverAppDir = path.join(webDir, ".next/server/app");

const pageMap = [
  { src: "index.html", dest: "index.html" },
  { src: "search.html", dest: "search.html" },
  { src: "favorites.html", dest: "favorites.html" },
  { src: "downloads.html", dest: "downloads.html" },
  { src: "playlists.html", dest: "playlists.html" },
  { src: "albums.html", dest: "albums.html" },
  { src: "artists.html", dest: "artists.html" },
  { src: "settings.html", dest: "settings.html" },
  { src: "p.html", dest: "p.html" },
  { src: "_not-found.html", dest: "404.html" },
];

for (const { src, dest } of pageMap) {
  const srcPath = path.join(serverAppDir, src);
  const destPath = path.join(outDir, dest);
  if (fs.existsSync(srcPath)) {
    fs.copyFileSync(srcPath, destPath);
  }
}

// Ensure 404 fallback exists
if (!fs.existsSync(path.join(outDir, "404.html")) && fs.existsSync(path.join(outDir, "index.html"))) {
  fs.copyFileSync(path.join(outDir, "index.html"), path.join(outDir, "404.html"));
}

// Handle dynamic folders
const dynamicFolders = ["album", "playlist", "playlists", "artist"];
const fallbackHtml = fs.existsSync(path.join(outDir, "404.html"))
  ? path.join(outDir, "404.html")
  : path.join(outDir, "index.html");

for (const folder of dynamicFolders) {
  const targetFolder = path.join(outDir, folder);
  fs.mkdirSync(targetFolder, { recursive: true });
  fs.copyFileSync(fallbackHtml, path.join(targetFolder, "default.html"));
}

// 3. Sync to APK folder
console.log("\n[3/5] Copying web assets to Capacitor APK project...");
const apkOutDir = path.join(apkDir, "out");
if (fs.existsSync(apkOutDir)) {
  fs.rmSync(apkOutDir, { recursive: true, force: true });
}
fs.cpSync(outDir, apkOutDir, { recursive: true });

// 4. Capacitor Sync Android
console.log("\n[4/5] Running Capacitor Sync on Android...");
execSync("npx cap sync android", { cwd: apkDir, stdio: "inherit" });

// 5. Build Android APK
console.log("\n[5/5] Compiling Android Debug APK via Gradle...");
const gradlewCmd = process.platform === "win32" ? "gradlew.bat" : "./gradlew";
execSync(`${gradlewCmd} assembleDebug`, {
  cwd: path.join(apkDir, "android"),
  stdio: "inherit",
});

// Copy output APK
const builtApk = path.join(apkDir, "android/app/build/outputs/apk/debug/app-debug.apk");
const finalApk = path.join(apkDir, "chill-music-debug.apk");
if (fs.existsSync(builtApk)) {
  fs.copyFileSync(builtApk, finalApk);
  const stats = fs.statSync(finalApk);
  console.log(`\nSUCCESS! APK built and placed at: ${finalApk}`);
  console.log(`Size: ${(stats.size / (1024 * 1024)).toFixed(2)} MB`);
} else {
  console.error("Warning: built APK not found at", builtApk);
}
