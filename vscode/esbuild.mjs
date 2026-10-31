// 打包扩展：core 与 src 全部打入单文件 cjs，vscode 运行时外置
import { build } from "esbuild"
import { pathToFileURL } from "node:url"

// 合法绝对 file URL：core 顶层用 fileURLToPath(import.meta.url) 推 opencode 端目录，
// vscode 端走显式 dir 不依赖它，只需该表达式在加载期不抛
await build({
  entryPoints: ["src/extension.ts"],
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node20",
  outfile: "dist/extension.cjs",
  external: ["vscode"],
  sourcemap: true,
  logLevel: "warning",
  define: { "import.meta.url": JSON.stringify(`${pathToFileURL(`${process.cwd()}/extension.cjs`).href}`) },
})
console.log("dist/extension.cjs 已生成")
