# sandbox-test

A tiny Express app that uses `sandboxify` from a local file install and renders a PDF through a sandboxed HTML-to-PDF adapter.

## What this demonstrates

- an Express route that returns a PDF at `/pdf`
- the PDF renderer running in a `cpu_only` sandbox bucket
- direct package sandboxing shown at `/direct-package-check`
- no network access inside the sandbox
- no child process access inside the sandbox
- blocked filesystem reads and writes shown at `/sandbox-check`

## Why the policy targets a file

The sandbox policy maps the PDF adapter file, not `pdfmake` or `jsdom` directly for the `/pdf` route.

That is intentional.

`pdfmake` and `jsdom` expose object-heavy and class-heavy APIs, which are a poor fit for direct cross-process proxying. By sandboxing the adapter file instead, the adapter and everything it imports run inside the sandboxed child process with the same locked-down permissions.

In other words, the packages are still running inside the sandbox, but the app talks to them through one function-shaped local boundary.

## Why adding `./src/pdf-service.mjs` helps

Putting `./src/pdf-service.mjs` in the same `cpu_only` bucket as `pdfmake`, `jsdom`, and `html-to-pdfmake` removes a lot of the awkwardness you hit when trying to sandbox those libraries one package at a time.

With that adapter file in the bucket:

- the expensive, object-heavy library interaction stays inside one sandboxed process
- the parent app only crosses the boundary with simple inputs and outputs like `{ title, html }` and `Buffer`
- the adapter can make policy-sensitive calls itself, such as filesystem probes, and you can observe the allow/deny results from outside
- you get one stable place to encode sandbox-friendly logic instead of teaching the main app how to talk to several proxied package APIs

So the point is not only "this file is also sandboxed." The point is that the file becomes your integration surface for the whole bucket.

That gives you a practical pattern for interacting with your policies:

- call exported adapter functions from the main app
- let the adapter import whatever sandboxed packages it needs
- perform reads, writes, or other restricted operations inside that adapter
- return plain data that shows what the policy allowed or blocked

That is why `renderHtmlPdf()` and `probeSandboxFs()` both live in `./src/pdf-service.mjs`. Same bucket, fewer proxy headaches, more useful policy demos. Tiny file, large diplomacy.

## Files

- `server.mjs`: Express server and routes
- `src/pdf-service.mjs`: sandboxed adapter that converts HTML to PDF
- `sandboxify.policy.jsonc`: sandbox policy
- `.sandboxify/exports.manifest.json`: generated manifest

## Run it

```bash
npm install
npm start
```

Then open:

- `http://localhost:3000/`
- `http://localhost:3000/pdf`
- `http://localhost:3000/sandbox-check`
- `http://localhost:3000/direct-package-check`

## Routes

### `GET /pdf`

Returns a PDF generated from HTML using:

- `html-to-pdfmake`
- `pdfmake`
- `jsdom`

### `GET /sandbox-check`

Runs three filesystem probes from inside the sandboxed module:

- an allowed read from `node_modules/pdfmake/fonts/...`
- a denied read of `./package.json`
- a denied write of `./sandbox-write-attempt.txt`

This gives you a quick proof that the sandbox can read only what the policy allows and blocks writes entirely.

### `GET /direct-package-check`

Shows the second pattern: direct package sandboxing.

In this route, the app imports `html-to-pdfmake` directly, and the policy maps that package name into the sandbox bucket. The installed package has a tiny import-time `fs.writeFileSync(...)` probe added for the demo, and the route returns the blocked write result from inside the sandbox.

This is useful to show that package-specifier policy works too, not just file-based adapters.

## Policy summary

The `cpu_only` bucket currently allows:

- fs read: `./src`, `./node_modules`

And blocks:

- network
- fs write
- child process
- workers
- addons

## Notes

The PDF stack here is intentionally pure JavaScript. Browser-driven HTML-to-PDF packages usually need looser permissions, especially child process access.

This sample now shows both patterns:

- file-based sandboxing for the PDF adapter
- package-based sandboxing via `html-to-pdfmake`

The adapter route is the recommended integration for object-heavy libraries like `jsdom` and `pdfmake`. The direct package demo is kept only for `html-to-pdfmake`, which is a much better fit for that shape.

If you are trying to build a real feature, think of the adapter approach as "sandbox the workshop, not each screwdriver." The tools can stay messy together inside the bucket, while the app gets one clean handle to call.
