// Load the team's unmodified TypeScript modules using Node 24's built-in loader.
import { registerHooks } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const root = new URL("src/", pathToFileURL(resolve(process.argv[2] || "..") + "/"));
registerHooks({
  resolve(name, context, next) {
    if (context.parentURL?.startsWith(root.href) && name.startsWith(".") && !name.endsWith(".ts"))
      name += ".ts";
    return next(name, context);
  },
});
