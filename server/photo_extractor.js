import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import AdmZip from 'adm-zip';
import { isSafeImageUrl } from './excel_importer.js';

const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

/**
 * Find matching '<<' start before a '>>\s*stream' end index so nested dicts don't truncate.
 */
function findMatchingDictStart(latin, dictEndIndex, maxLookback = 4096) {
  let depth = 0;
  const minPos = Math.max(0, dictEndIndex - maxLookback);
  for (let i = dictEndIndex; i >= minPos + 1; i--) {
    if (latin[i] === '>' && latin[i - 1] === '>') {
      depth++;
      i--;
    } else if (latin[i] === '<' && latin[i - 1] === '<') {
      depth--;
      if (depth === 0) {
        return i - 1;
      }
      i--;
    }
  }
  return -1;
}

/**
 * Extract JPEG photos embedded inside a PDF buffer (such as Autoinspekt image/evaluation reports).
 * Filters out blank page borders, repeated watermarks, tiny icons, and grey banner collages.
 */
export function extractImagesFromPdfBuffer(buf, maxPhotos = 12) {
  if (!Buffer.isBuffer(buf) || buf.length < 100) return [];
  const latin = buf.toString('latin1');

  const streamMarkerRegex = />>\s*stream\r?\n/g;
  const seenHashes = new Set();
  const individualPhotos = [];
  const fullPageRenders = [];

  let match;
  while ((match = streamMarkerRegex.exec(latin)) !== null) {
    const dictStart = findMatchingDictStart(latin, match.index + 1);
    if (dictStart === -1) continue;

    const dict = latin.slice(dictStart, match.index + 2);
    if (!/\/Subtype\s*\/Image/.test(dict)) continue;

    const wMatch = dict.match(/\/Width\s+(\d+)/);
    const hMatch = dict.match(/\/Height\s+(\d+)/);
    const lengthMatch = dict.match(/\/Length\s+(\d+)(?!\s+\d+\s+R)/);
    const w = wMatch ? parseInt(wMatch[1], 10) : 0;
    const h = hMatch ? parseInt(hMatch[1], 10) : 0;

    const streamStart = match.index + match[0].length;
    let streamEnd = -1;

    if (lengthMatch) {
      const explicitLen = parseInt(lengthMatch[1], 10);
      if (explicitLen > 0 && streamStart + explicitLen <= buf.length) {
        streamEnd = streamStart + explicitLen;
      }
    }

    if (streamEnd === -1) {
      const endPos = latin.indexOf('\nendstream', streamStart);
      const endPosCr = latin.indexOf('\r\nendstream', streamStart);
      if (endPosCr !== -1 && (endPos === -1 || endPosCr < endPos)) {
        streamEnd = endPosCr;
      } else if (endPos !== -1) {
        streamEnd = endPos;
      } else {
        streamEnd = latin.indexOf('endstream', streamStart);
      }
    }

    if (streamEnd <= streamStart || streamEnd > buf.length) continue;
    const streamBytes = buf.subarray(streamStart, streamEnd);

    // Must be a valid JPEG stream (SOI marker FF D8 FF)
    const isJpeg = streamBytes.length >= 15000 && streamBytes[0] === 0xff && streamBytes[1] === 0xd8 && streamBytes[2] === 0xff;
    if (!isJpeg) continue;

    // Skip icons, thumbnails, and known template assets
    if (w > 0 && h > 0) {
      if (w < 250 || h < 200) continue;
      // Reject sparse blank A4 page border boxes (e.g. 2509x3516 white border ~51 KB)
      const bytesPerPixel = streamBytes.length / (w * h);
      if (w >= 2000 && h >= 2000 && bytesPerPixel < 0.03) continue;
      // Reject standard Autoinspekt grey vehicle icon collage banner (1256x553)
      if (w === 1256 && h === 553) continue;
    }

    // Deduplicate identical images across PDF pages
    const hash = crypto.createHash('sha256').update(streamBytes).digest('hex');
    if (seenHashes.has(hash)) continue;
    seenHashes.add(hash);

    // Distinguish full rasterized A4 report pages (~826x1169 portrait) from direct camera photos
    const isFullReportPage = w >= 750 && w <= 900 && h >= 1050 && h <= 1300;
    const item = { ext: '.jpg', buffer: Buffer.from(streamBytes), width: w, height: h };

    if (isFullReportPage) {
      fullPageRenders.push(item);
    } else {
      individualPhotos.push(item);
    }
  }

  // Prefer individual camera photos when present
  if (individualPhotos.length > 0) {
    return individualPhotos.slice(0, maxPhotos);
  }

  // For rasterized multi-page evaluation reports (like report/download), prefer photo gallery pages
  // (pages 4-5 in 5-page reports) so Page 1 valuation/internal headers are avoided when possible.
  if (fullPageRenders.length >= 4) {
    return fullPageRenders.slice(3).slice(0, maxPhotos);
  }

  return fullPageRenders.slice(0, maxPhotos);
}

/**
 * Extract image files from a ZIP buffer (autoinspekt / gaadi ZIP bundles).
 */
export function extractImagesFromZipBuffer(buf, maxPhotos = 12) {
  const zip = new AdmZip(buf);
  const seenHashes = new Set();
  const images = [];

  const entries = zip
    .getEntries()
    .filter((entry) => {
      if (entry.isDirectory) return false;
      const name = entry.entryName || '';
      if (name.includes('__MACOSX') || path.basename(name).startsWith('.')) return false;
      const ext = path.extname(name).toLowerCase();
      return IMAGE_EXTENSIONS.has(ext);
    })
    .sort((a, b) => a.entryName.localeCompare(b.entryName, undefined, { numeric: true }));

  for (const entry of entries) {
    const data = entry.getData();
    if (!data || data.length < 5000) continue;
    const hash = crypto.createHash('sha256').update(data).digest('hex');
    if (seenHashes.has(hash)) continue;
    seenHashes.add(hash);

    const ext = path.extname(entry.entryName).toLowerCase() || '.jpg';
    images.push({ ext: ext === '.jpeg' ? '.jpg' : ext, buffer: data });
    if (images.length >= maxPhotos) break;
  }

  return images;
}

/**
 * Detect payload type from magic bytes and Content-Type header.
 */
export function detectPayloadType(buf, contentType = '') {
  if (!buf || buf.length < 8) return 'unknown';
  const ct = String(contentType).toLowerCase();

  if (buf.subarray(0, 5).toString('ascii') === '%PDF-' || ct.includes('application/pdf')) {
    return 'pdf';
  }
  if ((buf[0] === 0x50 && buf[1] === 0x4b && (buf[2] === 0x03 || buf[2] === 0x05)) || ct.includes('zip')) {
    return 'zip';
  }
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'jpeg';
  }
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return 'png';
  }
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') {
    return 'webp';
  }
  if (ct.includes('image/jpeg') || ct.includes('image/jpg')) return 'jpeg';
  if (ct.includes('image/png')) return 'png';
  if (ct.includes('image/webp')) return 'webp';
  return 'unknown';
}

/**
 * Download a remote URL with timeout and automatic retry on transient network drops.
 */
export async function fetchBufferWithRetry(url, { timeoutMs = 90000, retries = 2 } = {}) {
  if (!isSafeImageUrl(url)) {
    throw new Error('Unsafe or invalid URL');
  }

  let lastErr;
  for (let attempt = 1; attempt <= retries + 1; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        redirect: 'follow',
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        }
      });
      const arrayBuf = await res.arrayBuffer();
      clearTimeout(timer);
      if (!res.ok) {
        const err = new Error(`HTTP ${res.status}`);
        // Don't waste retries on 404/403
        if (res.status >= 400 && res.status < 500) {
          err.noRetry = true;
        }
        throw err;
      }
      return {
        buffer: Buffer.from(arrayBuf),
        contentType: res.headers.get('content-type') || ''
      };
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
      if (err.noRetry || attempt > retries) break;
      await new Promise((r) => setTimeout(r, 1200 * attempt));
    }
  }
  throw lastErr;
}

/**
 * Download & extract images from a PIC URL (direct image, ZIP archive, or PDF report),
 * write them under UPLOADS_DIR/vehicles/<folder>, and register them in db.vehicle_images.
 */
export async function downloadAndAttachVehicleImages({
  db,
  uploadsDir,
  vehicleId,
  loanId,
  sourceUrl,
  maxPhotos = 12
}) {
  const { buffer, contentType } = await fetchBufferWithRetry(sourceUrl);
  const type = detectPayloadType(buffer, contentType);

  let extracted = [];
  if (type === 'zip') {
    extracted = extractImagesFromZipBuffer(buffer, maxPhotos);
  } else if (type === 'pdf') {
    extracted = extractImagesFromPdfBuffer(buffer, maxPhotos);
  } else if (type === 'jpeg' || type === 'png' || type === 'webp') {
    const ext = type === 'jpeg' ? '.jpg' : `.${type}`;
    if (buffer.length >= 2000) {
      extracted = [{ ext, buffer }];
    }
  } else {
    throw new Error(`Unsupported response format (${contentType || 'unknown'}, ${buffer.length} bytes)`);
  }

  if (extracted.length === 0) {
    throw new Error(`No extractable vehicle images found (${type})`);
  }

  const safeKey = String(loanId || vehicleId)
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .trim();
  const folderName = safeKey ? (safeKey.startsWith('veh-') ? safeKey : `veh-${safeKey}`) : vehicleId;
  const targetDir = path.join(uploadsDir, 'vehicles', folderName);
  fs.mkdirSync(targetDir, { recursive: true });

  // Remove any previously saved unextracted remote placeholder entries or stale local files
  db.data.vehicle_images = db.data.vehicle_images.filter((img) => img.vehicle_id !== vehicleId);

  extracted.forEach((img, index) => {
    const filename = `photo-${index + 1}${img.ext}`;
    fs.writeFileSync(path.join(targetDir, filename), img.buffer);
    const publicUrl = `/uploads/vehicles/${folderName}/${filename}`;
    db.addVehicleImage(vehicleId, publicUrl, index === 0);
  });

  db.save();
  return { ok: true, sourceType: type, count: extracted.length, folderName };
}
