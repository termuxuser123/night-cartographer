import { rolldown } from "rolldown";

/**
 * Bundles the page's TypeScript into one classic script: a browser refuses module scripts on file://.
 * The page shares pure functions with the report code, whose node imports it never uses, so those are dropped.
 */
export async function bundlePage(entry: string, file: string): Promise<void> {
  const bundle = await rolldown({
    input: entry,
    platform: "browser",
    external: /^node:/,
    resolve: { extensionAlias: { ".js": [".ts", ".js"] } },
    treeshake: { moduleSideEffects: (id) => id.endsWith("/main.ts") },
  });
  const { output } = await bundle.write({ file, format: "iife" });
  await bundle.close();
  const [chunk] = output;
  if (chunk.imports.length > 0) throw new Error(`the page can't import ${chunk.imports.join(", ")} in a browser`);
}
