import express from "express";
import { probeSandboxFs, renderHtmlPdf } from "./pdf-service.mjs";

const app = express();
const port = Number.parseInt(process.env.PORT ?? "3000", 10);

app.get("/", (_req, res) => {
  res.type("html").send(`
    <h1>Sandbox Test</h1>
    <p>Visit <a href="/pdf">/pdf</a> to render a sandboxed PDF.</p>
    <p>Visit <a href="/sandbox-check">/sandbox-check</a> to see blocked fs access from inside the sandboxed module.</p>
  `);
});

app.get("/sandbox-check", async (_req, res, next) => {
  try {
    res.json(await probeSandboxFs());
  } catch (error) {
    next(error);
  }
});

app.get("/direct-package-check", async (_req, res, next) => {
  try {
    const htmlToPdfmakeModule = await import("html-to-pdfmake");
    const htmlToPdfmake =
      htmlToPdfmakeModule.default ?? htmlToPdfmakeModule;

    res.json({
      package: "html-to-pdfmake",
      directPackageProbe: await htmlToPdfmake("__sandboxify_probe__"),
      mappedPackages: ["html-to-pdfmake"],
      note:
        "html-to-pdfmake is direct-call friendly. The PDF route still goes through the sandboxed adapter because jsdom and pdfmake are more practical behind one function-shaped boundary.",
    });
  } catch (error) {
    next(error);
  }
});

app.get("/pdf", async (_req, res, next) => {
  try {
    const html = `
      <div style="font-family: Helvetica, Arial, sans-serif; padding: 24px;">
        <h1 style="color: #1f2937; margin-bottom: 8px;">Sandboxed PDF</h1>
        <p style="margin-top: 0; color: #4b5563;">
          This PDF was rendered by a dependency running inside sandboxify with network access disabled.
        </p>
        <p style="color: #4b5563;">
          The adapter file is sandboxed, and its package imports like pdfmake, jsdom, and html-to-pdfmake execute inside that same locked-down child process.
        </p>
        <table style="width: 100%; border-collapse: collapse; margin-top: 16px;">
          <tr>
            <th style="text-align: left; border-bottom: 1px solid #d1d5db; padding: 8px;">Item</th>
            <th style="text-align: right; border-bottom: 1px solid #d1d5db; padding: 8px;">Amount</th>
          </tr>
          <tr>
            <td style="padding: 8px;">HTML to PDF conversion</td>
            <td style="padding: 8px; text-align: right;">$19.00</td>
          </tr>
          <tr>
            <td style="padding: 8px;">Sandbox CPU time</td>
            <td style="padding: 8px; text-align: right;">$3.00</td>
          </tr>
          <tr>
            <td style="padding: 8px; font-weight: bold;">Total</td>
            <td style="padding: 8px; text-align: right; font-weight: bold;">$22.00</td>
          </tr>
        </table>
      </div>
    `;

    const pdfBuffer = await renderHtmlPdf({
      title: "sandbox-test-demo",
      html,
    });

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      'inline; filename="sandbox-test-demo.pdf"',
    );
    res.send(pdfBuffer);
  } catch (error) {
    next(error);
  }
});

app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(500).json({ error: error.message });
});

app.listen(port, () => {
  console.log(`sandbox-test listening on http://localhost:${port}`);
});
