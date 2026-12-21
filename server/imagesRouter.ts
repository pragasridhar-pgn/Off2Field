import { Readable } from "node:stream";
import express, { type Request, type Response, type NextFunction } from "express";
import multer from "multer";
import { ObjectId, type GridFSFile } from "mongodb";
import {
  getInspectionImagesBucket,
  getMongoConfig,
  isMongoConfigured,
  sanitizeMongoError,
} from "./mongodb.js";

const MAX_IMAGE_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/svg+xml",
  "image/heic",
  "image/heif",
  "image/bmp",
]);

export interface StoredImageMetadata {
  evidenceId?: string;
  inspectionId?: string;
  userId?: string;
  originalFileName?: string;
  contentType: string;
  fileSize: number;
  description?: string;
  category?: string;
  location?: unknown;
  uploadedAt: string;
}

export interface StoredImageResult {
  fileId: string;
  evidenceId?: string;
  inspectionId?: string;
  fileName: string;
  contentType: string;
  size: number;
  bucket: string;
  url: string;
  evidenceUrl?: string;
  uploadedAt: string;
  metadata: StoredImageMetadata;
}

const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_SIZE_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const mime = (file.mimetype || "").toLowerCase();
    if (!mime || mime.startsWith("image/") || mime === "application/octet-stream") {
      cb(null, true);
      return;
    }
    cb(new Error(`Unsupported file type "${file.mimetype}". Only image files are allowed.`));
  },
});

function isAllowedImageMime(mimeType: string): boolean {
  const clean = (mimeType || "").toLowerCase().split(";")[0].trim();
  return ALLOWED_IMAGE_MIME_TYPES.has(clean) || clean.startsWith("image/");
}

function sanitizeFileName(raw: string): string {
  const trimmed = (raw || "inspection_image.jpg").trim();
  const base = trimmed.replace(/[/\\]/g, "_").replace(/[^\w.\-]/g, "_");
  return base.slice(0, 180) || "inspection_image.jpg";
}

function parseDataUrlToBuffer(
  dataUrl: string,
  fallbackMime = "image/jpeg"
): { buffer: Buffer; contentType: string } {
  const trimmed = dataUrl.trim();
  const dataUrlMatch = trimmed.match(/^data:([^;,]+)?(;base64)?,([\s\S]*)$/);
  if (dataUrlMatch) {
    const contentType = (dataUrlMatch[1] || fallbackMime).toLowerCase().trim();
    const isBase64 = Boolean(dataUrlMatch[2]);
    const payload = dataUrlMatch[3] || "";
    const buffer = isBase64
      ? Buffer.from(payload, "base64")
      : Buffer.from(decodeURIComponent(payload), "utf8");
    return { buffer, contentType };
  }
  // Treat plain string as base64 payload
  return {
    buffer: Buffer.from(trimmed, "base64"),
    contentType: fallbackMime.toLowerCase().trim(),
  };
}

function serializeGridFSFile(file: GridFSFile, bucketName: string): StoredImageResult {
  const meta = (file.metadata || {}) as Partial<StoredImageMetadata>;
  const fileId = file._id.toString();
  const contentType = meta.contentType || "application/octet-stream";
  const evidenceId = typeof meta.evidenceId === "string" && meta.evidenceId ? meta.evidenceId : undefined;
  const inspectionId = typeof meta.inspectionId === "string" && meta.inspectionId ? meta.inspectionId : undefined;
  const uploadedAt =
    meta.uploadedAt || (file.uploadDate instanceof Date ? file.uploadDate.toISOString() : new Date().toISOString());

  return {
    fileId,
    evidenceId,
    inspectionId,
    fileName: meta.originalFileName || file.filename,
    contentType,
    size: file.length ?? meta.fileSize ?? 0,
    bucket: bucketName,
    url: `/api/images/${fileId}`,
    evidenceUrl: evidenceId ? `/api/images/evidence/${encodeURIComponent(evidenceId)}` : undefined,
    uploadedAt,
    metadata: {
      evidenceId,
      inspectionId,
      userId: meta.userId,
      originalFileName: meta.originalFileName || file.filename,
      contentType,
      fileSize: file.length ?? meta.fileSize ?? 0,
      description: meta.description || "",
      category: meta.category || "PHOTO",
      location: meta.location ?? null,
      uploadedAt,
    },
  };
}

/**
 * Reusable helper to store an inspection image Buffer directly inside the GridFS
 * "inspectionImages" bucket. Replaces older versions matching the same evidenceId
 * atomically (upload first, delete old versions afterwards).
 */
export async function storeInspectionImageInGridFS(params: {
  buffer: Buffer;
  fileName: string;
  contentType: string;
  evidenceId?: string;
  inspectionId?: string;
  userId?: string;
  description?: string;
  category?: string;
  location?: unknown;
}): Promise<StoredImageResult> {
  if (!params.buffer || params.buffer.length === 0) {
    throw new Error("Image data is empty.");
  }
  if (params.buffer.length > MAX_IMAGE_SIZE_BYTES) {
    throw new Error(`Image exceeds maximum allowed size of ${MAX_IMAGE_SIZE_BYTES / (1024 * 1024)} MB.`);
  }

  const bucket = await getInspectionImagesBucket();
  const { bucketName } = getMongoConfig();
  const safeFileName = sanitizeFileName(params.fileName);
  const contentType = isAllowedImageMime(params.contentType)
    ? params.contentType.toLowerCase().split(";")[0].trim()
    : "image/jpeg";
  const now = new Date().toISOString();

  const metadata: StoredImageMetadata = {
    evidenceId: params.evidenceId?.trim() || undefined,
    inspectionId: params.inspectionId?.trim() || undefined,
    userId: params.userId?.trim() || undefined,
    originalFileName: safeFileName,
    contentType,
    fileSize: params.buffer.length,
    description: params.description?.trim() || "",
    category: params.category?.trim() || "PHOTO",
    location: params.location ?? null,
    uploadedAt: now,
  };

  // Capture any previous file IDs for this evidenceId so we can remove duplicates after upload succeeds
  let previousFileIds: ObjectId[] = [];
  if (metadata.evidenceId) {
    try {
      const existing = await bucket.find({ "metadata.evidenceId": metadata.evidenceId }).toArray();
      previousFileIds = existing.map(f => f._id);
    } catch {
      previousFileIds = [];
    }
  }

  const uploadStream = bucket.openUploadStream(safeFileName, {
    metadata,
  });

  await new Promise<void>((resolve, reject) => {
    const readable = Readable.from(params.buffer);
    readable.on("error", reject);
    uploadStream.on("error", reject);
    uploadStream.on("finish", () => resolve());
    readable.pipe(uploadStream);
  });

  const newFileId = uploadStream.id;

  // Clean up superseded versions for the same evidenceId (idempotent retries from Dexie sync queue)
  for (const oldId of previousFileIds) {
    if (!oldId.equals(newFileId)) {
      await bucket.delete(oldId).catch(() => {});
    }
  }

  const fileIdStr = newFileId.toString();
  return {
    fileId: fileIdStr,
    evidenceId: metadata.evidenceId,
    inspectionId: metadata.inspectionId,
    fileName: safeFileName,
    contentType,
    size: params.buffer.length,
    bucket: bucketName,
    url: `/api/images/${fileIdStr}`,
    evidenceUrl: metadata.evidenceId
      ? `/api/images/evidence/${encodeURIComponent(metadata.evidenceId)}`
      : undefined,
    uploadedAt: now,
    metadata,
  };
}

function handleMongoRouteError(res: Response, err: unknown, fallbackStatus = 500): void {
  const safeMsg = sanitizeMongoError(err);
  const code = (err as { code?: string } | null)?.code;

  if (code === "MONGODB_NOT_CONFIGURED" || !isMongoConfigured()) {
    res.status(503).json({
      error: "MONGODB_NOT_CONFIGURED",
      message: safeMsg,
    });
    return;
  }

  if (/MongoDB connection failed/i.test(safeMsg)) {
    res.status(503).json({
      error: "MONGODB_UNAVAILABLE",
      message: safeMsg,
    });
    return;
  }

  res.status(fallbackStatus).json({
    error: "IMAGE_API_ERROR",
    message: safeMsg,
  });
}

function streamGridFSFile(file: GridFSFile, res: Response, bucketPromise: ReturnType<typeof getInspectionImagesBucket>): void {
  const meta = (file.metadata || {}) as Partial<StoredImageMetadata>;
  const contentType = meta.contentType || "application/octet-stream";
  const safeName = sanitizeFileName(meta.originalFileName || file.filename);

  res.setHeader("Content-Type", contentType);
  if (typeof file.length === "number") {
    res.setHeader("Content-Length", String(file.length));
  }
  res.setHeader("Content-Disposition", `inline; filename="${safeName}"`);
  res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  res.setHeader("ETag", `"${file._id.toString()}"`);

  bucketPromise
    .then(bucket => {
      const downloadStream = bucket.openDownloadStream(file._id);
      downloadStream.on("error", err => {
        if (!res.headersSent) {
          handleMongoRouteError(res, err, 404);
        } else {
          res.end();
        }
      });
      downloadStream.pipe(res);
    })
    .catch(err => {
      if (!res.headersSent) {
        handleMongoRouteError(res, err);
      }
    });
}

function optionalMultipartUpload(req: Request, res: Response, next: NextFunction): void {
  const contentType = (req.headers["content-type"] || "").toLowerCase();
  if (!contentType.startsWith("multipart/form-data")) {
    next();
    return;
  }

  const handler = uploadMiddleware.fields([
    { name: "image", maxCount: 1 },
    { name: "file", maxCount: 1 },
  ]);

  handler(req, res, (err: any) => {
    if (err) {
      if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
        res.status(413).json({
          error: "FILE_TOO_LARGE",
          message: `Image must be smaller than ${MAX_IMAGE_SIZE_BYTES / (1024 * 1024)} MB.`,
        });
        return;
      }
      res.status(400).json({
        error: "INVALID_UPLOAD",
        message: err?.message || "Invalid multipart image upload.",
      });
      return;
    }
    next();
  });
}

export function createImagesRouter(options?: {
  onAuditLog?: (entry: {
    action: string;
    user: string;
    inspectionId?: string;
    details?: string;
  }) => void;
}) {
  const router = express.Router();

  /**
   * POST /api/images/upload
   * Accepts multipart/form-data (field "image" or "file") OR JSON ({ dataUrl, fileName, fileType, ... }).
   */
  router.post("/upload", optionalMultipartUpload, async (req: Request, res: Response) => {
    try {
      const filesMap = req.files as Record<string, Express.Multer.File[]> | undefined;
      const uploadedFile = filesMap?.image?.[0] || filesMap?.file?.[0];

      const body = req.body || {};
      const evidenceId = typeof body.evidenceId === "string" ? body.evidenceId.trim() : undefined;
      const inspectionId = typeof body.inspectionId === "string" ? body.inspectionId.trim() : undefined;
      const userId = typeof body.userId === "string" ? body.userId.trim() : undefined;
      const description = typeof body.description === "string" ? body.description.trim() : undefined;
      const category = typeof body.category === "string" ? body.category.trim() : undefined;

      let location: unknown = null;
      if (body.location) {
        if (typeof body.location === "string") {
          try {
            location = JSON.parse(body.location);
          } catch {
            location = body.location;
          }
        } else {
          location = body.location;
        }
      }

      let buffer: Buffer;
      let fileName: string;
      let contentType: string;

      if (uploadedFile) {
        buffer = uploadedFile.buffer;
        fileName =
          (typeof body.fileName === "string" && body.fileName.trim()) ||
          uploadedFile.originalname ||
          `evidence_${evidenceId || Date.now()}.jpg`;
        contentType =
          (typeof body.fileType === "string" && body.fileType.trim()) ||
          uploadedFile.mimetype ||
          "image/jpeg";
      } else if (typeof body.dataUrl === "string" && body.dataUrl.trim()) {
        const parsed = parseDataUrlToBuffer(
          body.dataUrl,
          typeof body.fileType === "string" ? body.fileType : "image/jpeg"
        );
        buffer = parsed.buffer;
        contentType = parsed.contentType;
        fileName =
          (typeof body.fileName === "string" && body.fileName.trim()) ||
          `evidence_${evidenceId || Date.now()}.jpg`;
      } else {
        res.status(400).json({
          error: "MISSING_IMAGE",
          message: "Provide an image file (multipart field 'image' or 'file') or a JSON 'dataUrl'.",
        });
        return;
      }

      if (!buffer || buffer.length === 0) {
        res.status(400).json({
          error: "EMPTY_IMAGE",
          message: "Uploaded image file is empty.",
        });
        return;
      }

      if (contentType !== "application/octet-stream" && !isAllowedImageMime(contentType)) {
        res.status(400).json({
          error: "UNSUPPORTED_MEDIA_TYPE",
          message: `Unsupported image MIME type: ${contentType}`,
        });
        return;
      }

      const saved = await storeInspectionImageInGridFS({
        buffer,
        fileName,
        contentType: contentType === "application/octet-stream" ? "image/jpeg" : contentType,
        evidenceId,
        inspectionId,
        userId,
        description,
        category,
        location,
      });

      options?.onAuditLog?.({
        action: "IMAGE_UPLOADED_GRIDFS",
        user: userId || "Officer",
        inspectionId,
        details: `Stored image ${saved.fileName} (${saved.size} bytes) in GridFS bucket "${saved.bucket}"${evidenceId ? ` for ${evidenceId}` : ""}.`,
      });

      res.status(201).json({
        success: true,
        ...saved,
      });
    } catch (err) {
      handleMongoRouteError(res, err);
    }
  });

  /**
   * GET /api/images
   * Lists stored image metadata from GridFS bucket "inspectionImages".
   * Supports optional ?inspectionId=...&evidenceId=...&limit=...
   */
  router.get("/", async (req: Request, res: Response) => {
    try {
      const bucket = await getInspectionImagesBucket();
      const { bucketName } = getMongoConfig();
      const filter: Record<string, unknown> = {};

      if (typeof req.query.inspectionId === "string" && req.query.inspectionId.trim()) {
        filter["metadata.inspectionId"] = req.query.inspectionId.trim();
      }
      if (typeof req.query.evidenceId === "string" && req.query.evidenceId.trim()) {
        filter["metadata.evidenceId"] = req.query.evidenceId.trim();
      }

      const rawLimit = Number(req.query.limit);
      const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(Math.floor(rawLimit), 200) : 50;

      const files = await bucket
        .find(filter)
        .sort({ uploadDate: -1 })
        .limit(limit)
        .toArray();

      const data = files.map(f => serializeGridFSFile(f, bucketName));
      res.json({
        bucket: bucketName,
        total: data.length,
        data,
      });
    } catch (err) {
      handleMongoRouteError(res, err);
    }
  });

  /**
   * GET /api/images/evidence/:evidenceId
   * Streams the latest image binary stored for a Dexie evidenceId.
   */
  router.get("/evidence/:evidenceId", async (req: Request, res: Response) => {
    try {
      const evidenceId = req.params.evidenceId.trim();
      const bucketPromise = getInspectionImagesBucket();
      const bucket = await bucketPromise;

      const files = await bucket
        .find({ "metadata.evidenceId": evidenceId })
        .sort({ uploadDate: -1 })
        .limit(1)
        .toArray();

      if (!files.length) {
        res.status(404).json({
          error: "IMAGE_NOT_FOUND",
          message: `No image found in GridFS for evidenceId '${evidenceId}'.`,
        });
        return;
      }

      streamGridFSFile(files[0], res, bucketPromise);
    } catch (err) {
      handleMongoRouteError(res, err);
    }
  });

  /**
   * DELETE /api/images/evidence/:evidenceId
   * Deletes all GridFS image records associated with a Dexie evidenceId.
   */
  router.delete("/evidence/:evidenceId", async (req: Request, res: Response) => {
    try {
      const evidenceId = req.params.evidenceId.trim();
      const bucket = await getInspectionImagesBucket();

      const files = await bucket.find({ "metadata.evidenceId": evidenceId }).toArray();
      if (!files.length) {
        res.status(404).json({
          error: "IMAGE_NOT_FOUND",
          message: `No image found for evidenceId '${evidenceId}'.`,
        });
        return;
      }

      for (const file of files) {
        await bucket.delete(file._id);
      }

      options?.onAuditLog?.({
        action: "IMAGE_DELETED_GRIDFS",
        user: "Officer",
        details: `Deleted ${files.length} GridFS image(s) for evidence ${evidenceId}.`,
      });

      res.json({
        success: true,
        evidenceId,
        deletedCount: files.length,
      });
    } catch (err) {
      handleMongoRouteError(res, err);
    }
  });

  /**
   * GET /api/images/:id/meta
   * Returns metadata JSON for a specific GridFS file ObjectId.
   */
  router.get("/:id/meta", async (req: Request, res: Response) => {
    const id = req.params.id.trim();
    if (!ObjectId.isValid(id)) {
      res.status(400).json({
        error: "INVALID_IMAGE_ID",
        message: "Provided image ID is not a valid MongoDB ObjectId.",
      });
      return;
    }

    try {
      const bucket = await getInspectionImagesBucket();
      const { bucketName } = getMongoConfig();
      const files = await bucket.find({ _id: new ObjectId(id) }).limit(1).toArray();

      if (!files.length) {
        res.status(404).json({
          error: "IMAGE_NOT_FOUND",
          message: `Image '${id}' not found in GridFS.`,
        });
        return;
      }

      res.json({
        data: serializeGridFSFile(files[0], bucketName),
      });
    } catch (err) {
      handleMongoRouteError(res, err);
    }
  });

  /**
   * GET /api/images/:id
   * Streams the image binary from GridFS bucket "inspectionImages" by ObjectId.
   */
  router.get("/:id", async (req: Request, res: Response) => {
    const id = req.params.id.trim();
    if (!ObjectId.isValid(id)) {
      res.status(400).json({
        error: "INVALID_IMAGE_ID",
        message: "Provided image ID is not a valid MongoDB ObjectId.",
      });
      return;
    }

    try {
      const bucketPromise = getInspectionImagesBucket();
      const bucket = await bucketPromise;
      const files = await bucket.find({ _id: new ObjectId(id) }).limit(1).toArray();

      if (!files.length) {
        res.status(404).json({
          error: "IMAGE_NOT_FOUND",
          message: `Image '${id}' not found in GridFS.`,
        });
        return;
      }

      streamGridFSFile(files[0], res, bucketPromise);
    } catch (err) {
      handleMongoRouteError(res, err);
    }
  });

  /**
   * DELETE /api/images/:id
   * Deletes an image from GridFS bucket "inspectionImages" by ObjectId.
   */
  router.delete("/:id", async (req: Request, res: Response) => {
    const id = req.params.id.trim();
    if (!ObjectId.isValid(id)) {
      res.status(400).json({
        error: "INVALID_IMAGE_ID",
        message: "Provided image ID is not a valid MongoDB ObjectId.",
      });
      return;
    }

    try {
      const bucket = await getInspectionImagesBucket();
      await bucket.delete(new ObjectId(id));
      options?.onAuditLog?.({
        action: "IMAGE_DELETED_GRIDFS",
        user: "Officer",
        details: `Deleted GridFS image ${id}.`,
      });
      res.json({
        success: true,
        fileId: id,
      });
    } catch (err: any) {
      if (/File not found/i.test(String(err?.message || ""))) {
        res.status(404).json({
          error: "IMAGE_NOT_FOUND",
          message: `Image '${id}' not found in GridFS.`,
        });
        return;
      }
      handleMongoRouteError(res, err);
    }
  });

  return router;
}
