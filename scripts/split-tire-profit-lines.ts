import { LINES_DIR, migrateLegacyLinesCache } from "../lib/tire-profit/Services/lineCache";
import fs from "fs";

const months = migrateLegacyLinesCache();
const files = fs.existsSync(LINES_DIR) ? fs.readdirSync(LINES_DIR).filter((name) => name.endsWith(".json")) : [];
console.log(JSON.stringify({ months, files: files.length, dir: LINES_DIR }, null, 2));
