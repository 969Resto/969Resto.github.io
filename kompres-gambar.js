const fileInput = document.getElementById("image-file");
const addImageButton = document.getElementById("add-image-button");
const browseButton = document.getElementById("browse-button");
const replaceImageButton = document.getElementById("replace-image-button");
const removeImageButton = document.getElementById("remove-image-button");
const removePreviewButton = document.getElementById("remove-preview-button");
const workspace = document.getElementById("workspace");
const workspaceEmpty = document.getElementById("workspace-empty");
const canvasCard = document.getElementById("canvas-card");
const sourceFilename = document.getElementById("source-filename");
const previewFilename = document.getElementById("preview-filename");
const widthInput = document.getElementById("width-input");
const heightInput = document.getElementById("height-input");
const lockRatio = document.getElementById("lock-ratio");
const targetInput = document.getElementById("target-size");
const exportButton = document.getElementById("export-button");
const statusMessage = document.getElementById("status");
const resultPreview = document.getElementById("result-preview");
const originalDimensions = document.getElementById("original-dimensions");
const outputDimensions = document.getElementById("output-dimensions");
const fileSizeLabel = document.getElementById("file-size");
const downloadLink = document.getElementById("download-link");

let sourceFile = null;
let sourceImage = null;
let sourceUrl = "";
let resultUrl = "";
let currentRun = 0;
let downloadReady = false;

function formatBytes(bytes) {
  return bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`;
}

function showStatus(message, isError) {
  statusMessage.textContent = message;
  statusMessage.classList.toggle("is-error", Boolean(isError));
}

function revokeUrl(url) {
  if (url) URL.revokeObjectURL(url);
}

function decodeImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Gambar tidak dapat dibuka."));
    image.src = url;
  });
}

function encodeCanvas(canvas, colorCount) {
  if (!window.UPNG) {
    throw new Error("Mesin kompresi PNG tidak termuat. Periksa koneksi internet lalu muat ulang halaman.");
  }
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Browser tidak mendukung pemrosesan gambar.");
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  const encoded = window.UPNG.encode([pixels.data.buffer], canvas.width, canvas.height, colorCount);
  return new Blob([encoded], { type: "image/png" });
}

function getOutputDimensions() {
  return {
    width: Number.parseInt(widthInput.value, 10),
    height: Number.parseInt(heightInput.value, 10)
  };
}

function updateDimensionSummary() {
  const { width, height } = getOutputDimensions();
  outputDimensions.textContent =
    Number.isInteger(width) && Number.isInteger(height) && width > 0 && height > 0
      ? `${width} × ${height} px`
      : "—";
}

function clearGeneratedResult() {
  currentRun += 1;
  revokeUrl(resultUrl);
  resultUrl = "";
  downloadReady = false;
  downloadLink.hidden = true;
  if (sourceUrl) resultPreview.src = sourceUrl;
  if (sourceFile) fileSizeLabel.textContent = formatBytes(sourceFile.size);
  if (sourceImage) updateDimensionSummary();
  exportButton.disabled = false;
  exportButton.innerHTML = 'Ekspor PNG <span aria-hidden="true">→</span>';
}

function handleSettingsChange(changedField) {
  if (!sourceImage) return;
  const aspectRatio = sourceImage.naturalWidth / sourceImage.naturalHeight;

  if (lockRatio.checked && changedField === "width" && Number(widthInput.value) > 0) {
    heightInput.value = Math.max(1, Math.round(Number(widthInput.value) / aspectRatio));
  } else if (lockRatio.checked && changedField === "height" && Number(heightInput.value) > 0) {
    widthInput.value = Math.max(1, Math.round(Number(heightInput.value) * aspectRatio));
  }

  clearGeneratedResult();
  updateDimensionSummary();
  showStatus("Pengaturan berubah. Tekan Ekspor PNG untuk menerapkan.", false);
}

function resetImage() {
  currentRun += 1;
  revokeUrl(sourceUrl);
  revokeUrl(resultUrl);
  sourceUrl = "";
  resultUrl = "";
  sourceFile = null;
  sourceImage = null;
  canvasCard.hidden = true;
  workspaceEmpty.hidden = false;
  downloadReady = false;
  exportButton.innerHTML = 'Ekspor PNG <span aria-hidden="true">→</span>';
  downloadLink.hidden = true;
  sourceFilename.textContent = "Belum ada gambar";
  widthInput.value = "";
  heightInput.value = "";
  widthInput.disabled = true;
  heightInput.disabled = true;
  lockRatio.disabled = true;
  removeImageButton.disabled = true;
  exportButton.disabled = true;
  showStatus("Pilih gambar untuk mulai.", false);
}

async function loadImageFile(file) {
  if (!file) return;
  const runId = ++currentRun;
  revokeUrl(sourceUrl);
  revokeUrl(resultUrl);
  sourceUrl = "";
  resultUrl = "";
  sourceFile = null;
  sourceImage = null;
  canvasCard.hidden = true;
  workspaceEmpty.hidden = false;
  downloadReady = false;
  exportButton.innerHTML = 'Ekspor PNG <span aria-hidden="true">→</span>';
  downloadLink.hidden = true;
  widthInput.disabled = true;
  heightInput.disabled = true;
  lockRatio.disabled = true;
  removeImageButton.disabled = true;
  exportButton.disabled = true;
  showStatus("Membaca gambar…", false);

  try {
    const signature = new Uint8Array(await file.slice(0, 8).arrayBuffer());
    const pngSignature = [137, 80, 78, 71, 13, 10, 26, 10];
    if (!pngSignature.every((byte, index) => signature[index] === byte)) {
      throw new Error("Pilih file PNG yang valid.");
    }

    const imageUrl = URL.createObjectURL(file);
    let keepImageUrl = false;
    try {
      const image = await decodeImage(imageUrl);
      if (runId !== currentRun) return;

      sourceFile = file;
      sourceImage = image;
      sourceUrl = imageUrl;
      keepImageUrl = true;
      resultPreview.src = imageUrl;
      sourceFilename.textContent = file.name;
      previewFilename.textContent = file.name;
      originalDimensions.textContent = `${image.naturalWidth} × ${image.naturalHeight}`;
      widthInput.max = image.naturalWidth;
      heightInput.max = image.naturalHeight;
      widthInput.value = Math.min(image.naturalWidth, 100);
      heightInput.value = Math.max(
        1,
        Math.round(image.naturalHeight * Number(widthInput.value) / image.naturalWidth)
      );
      widthInput.disabled = false;
      heightInput.disabled = false;
      lockRatio.disabled = false;
      removeImageButton.disabled = false;
      exportButton.disabled = false;
      canvasCard.hidden = false;
      workspaceEmpty.hidden = true;
      fileSizeLabel.textContent = formatBytes(file.size);
      updateDimensionSummary();
      showStatus("Atur dimensi dan ukuran target, lalu ekspor.", false);
    } finally {
      if (!keepImageUrl) revokeUrl(imageUrl);
    }
  } catch (error) {
    if (runId === currentRun) showStatus(error.message, true);
  }
}

function drawAtScale(image, canvas, width, height, scale) {
  canvas.width = Math.max(1, Math.floor(width * scale));
  canvas.height = Math.max(1, Math.floor(height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Browser tidak mendukung pemrosesan gambar.");
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
}

async function makeOutput(file, image, width, height, targetBytes, runId) {
  if (
    Number.isFinite(targetBytes) &&
    width === image.naturalWidth &&
    height === image.naturalHeight &&
    file.size <= targetBytes
  ) {
    return { blob: file, width, height };
  }

  const canvas = document.createElement("canvas");
  const colorCounts = [256, 128, 64, 32, 16];
  const encodeAtScale = scale => {
    drawAtScale(image, canvas, width, height, scale);
    let smallest = null;
    for (const colorCount of colorCounts) {
      const blob = encodeCanvas(canvas, colorCount);
      const candidate = {
        blob,
        scale,
        width: canvas.width,
        height: canvas.height
      };
      if (!smallest || blob.size < smallest.blob.size) smallest = candidate;
      if (blob.size <= targetBytes) return candidate;
    }
    return smallest;
  };

  let scale = 1;
  let tooLargeScale = null;
  let best = null;

  for (let attempt = 0; attempt < 80; attempt += 1) {
    if (runId !== currentRun) return null;
    const candidate = encodeAtScale(scale);
    if (candidate.blob.size <= targetBytes) {
      best = candidate;
      break;
    }

    tooLargeScale = scale;
    const nextScale = Math.max(1 / Math.max(width, height), scale * 0.88);
    if (nextScale === scale) break;
    scale = nextScale;
  }

  if (runId !== currentRun) return null;
  if (best && tooLargeScale !== null) {
    let lowScale = best.scale;
    let highScale = tooLargeScale;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      if (runId !== currentRun) return null;
      const candidateScale = (lowScale + highScale) / 2;
      const candidate = encodeAtScale(candidateScale);
      if (candidate.blob.size <= targetBytes) {
        lowScale = candidateScale;
        best = candidate;
      } else {
        highScale = candidateScale;
      }
    }
  }

  if (!best || best.blob.size > targetBytes) {
    throw new Error("Target tidak tercapai. Coba ukuran KB yang lebih besar.");
  }

  if (
    targetBytes === Number.POSITIVE_INFINITY &&
    width === image.naturalWidth &&
    height === image.naturalHeight &&
    file.size <= best.blob.size
  ) {
    return { blob: file, width, height };
  }

  return { blob: best.blob, width: best.width, height: best.height };
}

async function exportImage() {
  if (!sourceFile || !sourceImage) return;
  if (downloadReady) {
    downloadLink.click();
    showStatus("Unduhan PNG dimulai.", false);
    return;
  }

  const { width, height } = getOutputDimensions();
  const targetKb = Number(targetInput.value);
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
    showStatus("Masukkan lebar dan tinggi yang valid.", true);
    return;
  }
  if (width > sourceImage.naturalWidth || height > sourceImage.naturalHeight) {
    showStatus("Dimensi hasil tidak boleh melebihi ukuran gambar asli.", true);
    return;
  }
  if (!Number.isFinite(targetKb) || targetKb < 0 || targetKb > 10000) {
    showStatus("Masukkan target ukuran antara 0 dan 10.000 KB.", true);
    return;
  }

  const targetBytes = targetKb === 0 ? Number.POSITIVE_INFINITY : targetKb * 1024;
  const runId = currentRun;
  exportButton.disabled = true;
  exportButton.innerHTML = "Memproses…";
  let saveHandlePromise = null;
  try {
    if (typeof window.showSaveFilePicker === "function") {
      saveHandlePromise = window.showSaveFilePicker({
        suggestedName: `${sourceFile.name.replace(/\.png$/i, "")}_compressed.png`,
        types: [{
          description: "PNG image",
          accept: { "image/png": [".png"] }
        }]
      }).then(
        handle => ({ handle }),
        error => ({ error })
      );
      showStatus("Pilih lokasi untuk menyimpan gambar…", false);
    } else {
      showStatus("Sedang menyesuaikan dimensi dan ukuran file…", false);
    }

    const result = await makeOutput(sourceFile, sourceImage, width, height, targetBytes, runId);
    if (!result || runId !== currentRun) return;

    revokeUrl(resultUrl);
    resultUrl = URL.createObjectURL(result.blob);
    resultPreview.src = resultUrl;
    outputDimensions.textContent = `${result.width} × ${result.height} px`;
    fileSizeLabel.textContent = `${formatBytes(sourceFile.size)} → ${formatBytes(result.blob.size)}`;
    downloadLink.href = resultUrl;
    downloadLink.download = `${sourceFile.name.replace(/\.png$/i, "")}_compressed.png`;
    downloadLink.hidden = false;
    downloadReady = true;
    exportButton.innerHTML = 'Unduh PNG <span aria-hidden="true">↓</span>';
    if (saveHandlePromise) {
      const selection = await saveHandlePromise;
      if (selection.error) {
        if (selection.error.name === "AbortError") {
          showStatus("Penyimpanan dibatalkan. Klik Unduh PNG untuk mencoba lagi.", false);
          return;
        }
        throw selection.error;
      }

      const writable = await selection.handle.createWritable();
      await writable.write(result.blob);
      await writable.close();
      showStatus("Gambar PNG berhasil disimpan.", false);
    } else {
      downloadLink.click();
      showStatus("Hasil siap. Jika belum terunduh, klik tombol Unduh PNG.", false);
    }
  } catch (error) {
    if (runId === currentRun) showStatus(error.message, true);
  } finally {
    if (runId === currentRun) {
      exportButton.disabled = false;
      exportButton.innerHTML = downloadReady
        ? 'Unduh PNG <span aria-hidden="true">↓</span>'
        : 'Ekspor PNG <span aria-hidden="true">→</span>';
    }
  }
}

function openFilePicker() {
  fileInput.click();
}

addImageButton.addEventListener("click", openFilePicker);
browseButton.addEventListener("click", openFilePicker);
replaceImageButton.addEventListener("click", openFilePicker);
removeImageButton.addEventListener("click", resetImage);
removePreviewButton.addEventListener("click", resetImage);
exportButton.addEventListener("click", exportImage);

fileInput.addEventListener("change", event => {
  loadImageFile(event.target.files[0]);
  fileInput.value = "";
});

widthInput.addEventListener("input", () => handleSettingsChange("width"));
heightInput.addEventListener("input", () => handleSettingsChange("height"));
lockRatio.addEventListener("change", () => handleSettingsChange("width"));
targetInput.addEventListener("input", () => {
  if (!sourceImage) return;
  clearGeneratedResult();
  showStatus("Target berubah. Tekan Ekspor PNG untuk menerapkan.", false);
});

workspace.addEventListener("dragover", event => {
  event.preventDefault();
  workspace.classList.add("is-dragging");
});

workspace.addEventListener("dragleave", event => {
  if (!workspace.contains(event.relatedTarget)) workspace.classList.remove("is-dragging");
});

workspace.addEventListener("drop", event => {
  event.preventDefault();
  workspace.classList.remove("is-dragging");
  const file = event.dataTransfer.files[0];
  if (file) loadImageFile(file);
});

window.addEventListener("beforeunload", () => {
  revokeUrl(sourceUrl);
  revokeUrl(resultUrl);
});
