import fs from "node:fs";
import { fileURLToPath } from "node:url";
import pdfMake from "pdfmake";
import { JSDOM } from "jsdom";
import htmlToPdfmake from "html-to-pdfmake";

const robotoBaseUrl = new URL(
  "../node_modules/pdfmake/fonts/Roboto/",
  import.meta.url,
);
const allowedFontPath = fileURLToPath(
  new URL("Roboto-Regular.ttf", robotoBaseUrl),
);
const deniedReadPath = fileURLToPath(
  new URL("../package.json", import.meta.url),
);
const deniedWritePath = fileURLToPath(
  new URL("../sandbox-write-attempt.txt", import.meta.url),
);
const { window } = new JSDOM("");

console.log(pdfMake);
pdfMake.addFonts({
  Roboto: {
    normal: allowedFontPath,
    bold: fileURLToPath(new URL("Roboto-Medium.ttf", robotoBaseUrl)),
    italics: fileURLToPath(new URL("Roboto-Italic.ttf", robotoBaseUrl)),
    bolditalics: fileURLToPath(
      new URL("Roboto-MediumItalic.ttf", robotoBaseUrl),
    ),
  },
});

pdfMake.setUrlAccessPolicy(() => false);

export async function renderHtmlPdf({ title, html }) {
  const content = htmlToPdfmake(html, {
    window,
    ignoreStyles: ["font-family"],
  });
  const docDefinition = {
    info: {
      title,
      author: "sandbox-test",
      subject: "Sandboxed PDF render",
    },
    content,
    defaultStyle: {
      font: "Roboto",
      fontSize: 11,
    },
    pageMargins: [32, 32, 32, 32],
  };

  const buffer = await pdfMake.createPdf(docDefinition).getBuffer();
  return Buffer.from(buffer);
}

export function probeSandboxFs() {
  return {
    allowedRead: attempt(() => {
      const bytes = fs.readFileSync(allowedFontPath);
      return {
        ok: true,
        path: allowedFontPath,
        byteLength: bytes.byteLength,
      };
    }),
    deniedRead: attempt(() => {
      fs.readFileSync(deniedReadPath, "utf8");
      return {
        ok: true,
        path: deniedReadPath,
      };
    }),
    deniedWrite: attempt(() => {
      fs.writeFileSync(deniedWritePath, "sandbox should block this\n");
      return {
        ok: true,
        path: deniedWritePath,
      };
    }),
  };
}

function attempt(fn) {
  try {
    return fn();
  } catch (error) {
    return {
      ok: false,
      name: error.name,
      message: error.message,
      code: error.code ?? null,
    };
  }
}
