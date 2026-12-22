import { join } from "node:path";
import { parseSiteArgs, writeSiteData } from "./site/build.js";
import { bundlePage } from "./site/bundle.js";

const args = parseSiteArgs(process.argv.slice(2));
const date = writeSiteData(args);
await bundlePage("src/page/main.ts", join(args.siteDir, "app.js"));
console.log(`${args.siteDir}/index.html shows the morning of ${date}`);
