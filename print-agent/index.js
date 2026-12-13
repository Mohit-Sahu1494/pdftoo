"use strict";

require("dotenv").config();

const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { print } = require("pdf-to-printer");
const { generateSeparatorPdfBuffer } = require("./separator");
const { preparePrintablePdf } = require("./page-extractor");

const BASE_URL = (process.env.PRINTKARO_URL || "http://localhost:3000").replace(
  /\/+$/,
  ""
);
const AGENT_KEY = process.env.AGENT_KEY;
const POLL_INTERVAL_MS = Number.parseInt(
  process.env.POLL_INTERVAL_MS || "5000",
  10
);
const DRY_RUN = process.env.DRY_RUN === "true";

if (!AGENT_KEY) {
  console.error("Missing AGENT_KEY environment variable.");
  process.exit(1);
}

function loadPrintersConfig() {
  const rawList = process.env.PRINTERS?.trim();
  if (rawList) {
    const parsed = JSON.parse(rawList);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      throw new Error("PRINTERS env must be a non-empty JSON array.");
    }
    return parsed.map((p, idx) => ({
      id: String(p.id || `printer-${idx + 1}`).trim(),
      name: p.name ? String(p.name).trim() : "",
      capability: ["bw", "color", "both"].includes(
        String(p.capability || "").toLowerCase()
      )
        ? String(p.capability).toLowerCase()
        : "both",
    }));
  }

  return [
    {
      id: (process.env.PRINTER_ID || "printer-1").trim(),
      name: process.env.PRINTER_NAME?.trim() || "",
      capability: ["bw", "color", "both"].includes(
        (process.env.PRINTER_CAPABILITY || "").toLowerCase()
      )
        ? process.env.PRINTER_CAPABILITY.toLowerCase()
        : "both",
    },
  ];
}

async function fetchNextJob(printer) {
  const params = new URLSearchParams({
    printerId: printer.id,
    printerName: printer.name || printer.id,
    capability: printer.capability,
  });

  const res = await fetch(`${BASE_URL}/api/agent/next-job?${params.toString()}`, {
    method: "GET",
    headers: {
      "x-agent-key": AGENT_KEY,
    },
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`next-job HTTP ${res.status}: ${text}`);
  }

  const data = await res.json();
  return data.job || null;
}

async function downloadPdf(downloadUrl, destPath) {
  const res = await fetch(downloadUrl);
  if (!res.ok) {
    throw new Error(`Failed to download PDF (HTTP ${res.status})`);
  }
  const arrayBuffer = await res.arrayBuffer();
  await fs.writeFile(destPath, Buffer.from(arrayBuffer));
}

async function reportFileResult(orderId, fileId, success, errorMessage) {
  if (!fileId) return;
  const res = await fetch(`${BASE_URL}/api/agent/file-result`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-agent-key": AGENT_KEY,
    },
    body: JSON.stringify({
      orderId,
      fileId,
      success,
      errorMessage,
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`file-result HTTP ${res.status}: ${text}`);
  }
}

async function reportJobResult(orderId, success, errorMessage) {
  const res = await fetch(`${BASE_URL}/api/agent/job-result`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-agent-key": AGENT_KEY,
    },
    body: JSON.stringify({
      orderId,
      success,
      errorMessage,
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`job-result HTTP ${res.status}: ${text}`);
  }
}

async function printPdfFile(filePath, printer, options) {
  if (DRY_RUN) {
    console.log(
      `[DRY_RUN][${printer.id}] Simulated print ${path.basename(filePath)} (${JSON.stringify(
        options
      )})`
    );
    return;
  }

  const printOptions = {
    copies: options.copies,
    monochrome: options.monochrome,
  };
  if (printer.name) {
    printOptions.printer = printer.name;
  }
  await print(filePath, printOptions);
}

async function processOrderBatch(printer, job) {
  const files = Array.isArray(job.files) ? job.files : [];
  const tempFiles = [];
  const totalFileCount = job.totalFileCount || files.length;
  const totalPages = job.totalPages || job.pages;

  console.log(
    `[${new Date().toISOString()}][${printer.id}] Claimed ${job.pickupCode}: ${
      files.length
    }/${totalFileCount} file(s), ${totalPages} pages, ${job.copies} copies, ${
      job.color ? "Color" : "B/W"
    }`
  );

  try {
    // 1. Print separator sheet before the batch so consecutive files stay grouped
    const separatorPath = path.join(
      os.tmpdir(),
      `printkaro-${job.pickupCode}-${printer.id}-separator.pdf`
    );
    tempFiles.push(separatorPath);
    const separatorBuf = await generateSeparatorPdfBuffer({
      pickupCode: job.pickupCode,
      fileCount: totalFileCount,
      pendingFileCount: files.length,
      totalPages,
      copies: job.copies,
      color: job.color,
      printerName: printer.name || printer.id,
      isRetry: Boolean(job.isRetry),
    });
    await fs.writeFile(separatorPath, separatorBuf);
    await printPdfFile(separatorPath, printer, {
      copies: 1,
      monochrome: true,
    });

    // 2. Print each pending PDF of this order consecutively on this printer
    for (let idx = 0; idx < files.length; idx++) {
      const file = files[idx];
      const tempFile = path.join(
        os.tmpdir(),
        `printkaro-${job.pickupCode}-${printer.id}-${idx}-${file.id || "file"}.pdf`
      );
      tempFiles.push(tempFile);

      try {
        await downloadPdf(file.downloadUrl, tempFile);
        const extractedPath = path.join(
          os.tmpdir(),
          `printkaro-${job.pickupCode}-${printer.id}-${idx}-selected.pdf`
        );
        const printablePath = await preparePrintablePdf(
          tempFile,
          file.pageRange,
          extractedPath
        );
        if (printablePath !== tempFile) {
          tempFiles.push(printablePath);
        }
        await printPdfFile(printablePath, printer, {
          copies: job.copies,
          monochrome: !job.color,
        });
        await reportFileResult(job.id, file.id, true);
        console.log(
          `[${new Date().toISOString()}][${printer.id}] Printed file ${idx + 1}/${
            files.length
          } (${file.originalName}) for ${job.pickupCode}`
        );
      } catch (fileErr) {
        const message =
          fileErr instanceof Error ? fileErr.message : String(fileErr);
        console.error(
          `[${new Date().toISOString()}][${printer.id}] Failed file ${
            file.originalName
          } in ${job.pickupCode}:`,
          message
        );
        await reportFileResult(job.id, file.id, false, message).catch((err) => {
          console.error("Failed to report file failure:", err);
        });
        await reportJobResult(
          job.id,
          false,
          `Failed on "${file.originalName}": ${message}`
        );
        return;
      }
    }

    await reportJobResult(job.id, true);
    console.log(
      `[${new Date().toISOString()}][${printer.id}] Completed batch ${job.pickupCode}.`
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(
      `[${new Date().toISOString()}][${printer.id}] Batch error for ${job.pickupCode}:`,
      message
    );
    await reportJobResult(job.id, false, message).catch((reportErr) => {
      console.error("Failed to report batch error:", reportErr);
    });
  } finally {
    for (const tmp of tempFiles) {
      await fs.unlink(tmp).catch(() => {});
    }
  }
}

function startPrinterWorker(printer) {
  let isBusy = false;

  const pollOnce = async () => {
    if (isBusy) return;
    isBusy = true;
    try {
      const job = await fetchNextJob(printer);
      if (job) {
        await processOrderBatch(printer, job);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(
        `[${new Date().toISOString()}][${printer.id}] Poll error:`,
        message
      );
    } finally {
      isBusy = false;
    }
  };

  console.log(
    `Worker [${printer.id}] polling ${BASE_URL} every ${POLL_INTERVAL_MS}ms` +
      ` (capability=${printer.capability}, printer=${
        printer.name || "default"
      })` +
      (DRY_RUN ? " [DRY_RUN]" : "")
  );

  void pollOnce();
  setInterval(() => {
    void pollOnce();
  }, POLL_INTERVAL_MS);
}

const printers = loadPrintersConfig();
for (const printer of printers) {
  startPrinterWorker(printer);
}
