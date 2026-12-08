import { writeText, pushoverHtml, plainText } from "@sdxc/messaging";
for (const s of ["\*x\* a\_b\_ \# h", "a\\nb", "x  \ny"]) for (const d of [pushoverHtml, plainText]) console.log(JSON.stringify(s), JSON.stringify(writeText(s, d)));
