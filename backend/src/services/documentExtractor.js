import mammoth from "mammoth";

function cleanExtractedText(text) {
  return String(text || "")
    .replace(/\0/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export async function extractDocumentText(file) {
  if (file.mimetype === "text/plain") {
    return cleanExtractedText(file.buffer.toString("utf8"));
  }

  if (
    file.mimetype ===
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    const result = await mammoth.extractRawText({ buffer: file.buffer });
    return cleanExtractedText(result.value);
  }

  try {
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const loadingTask = pdfjs.getDocument({
      data: new Uint8Array(file.buffer),
      disableWorker: true,
    });
    const document = await loadingTask.promise;
    const pages = [];
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      pages.push(content.items.map((item) => item.str || "").join(" "));
    }
    await document.destroy();
    const text = cleanExtractedText(pages.join("\n\n"));
    if (!text) {
      const error = new Error(
        "This PDF appears to contain scanned images or has no readable text. Add an OCR text layer and upload it again."
      );
      error.statusCode = 422;
      error.expose = true;
      throw error;
    }
    return text;
  } catch (error) {
    if (error.expose) {
      throw error;
    }
    if (/password|encrypt/i.test(error.message || "")) {
      const protectedError = new Error(
        "This PDF is password-protected or encrypted. Remove the password and upload it again."
      );
      protectedError.statusCode = 422;
      protectedError.expose = true;
      throw protectedError;
    }
    const corruptedError = new Error(
      "This PDF could not be read. It may be damaged or corrupted."
    );
    corruptedError.statusCode = 422;
    corruptedError.expose = true;
    throw corruptedError;
  }
}
