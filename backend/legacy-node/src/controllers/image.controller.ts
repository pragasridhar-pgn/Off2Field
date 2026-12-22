import type { Request, Response } from "express";
import { ObjectId, type GridFSFile } from "mongodb";
import {
  getInspectionImagesBucket,
  getMongoConfig,
  isMongoConfigured,
} from "../database/mongodb.js";
import {
  isAllowedImageMime,
  serializeGridFSFile,
  storeInspectionImageInGridFS,
  saveEvidenceMetadataRecord,
  getEvidenceMetadataRecord,
  type StoredImageMetadata,
} from "../services/gridfs/gridfs.service.js";
import { recordAuditEvent } from "../services/audit.service.js";
import {
  parseDataUrlToBuffer,
  sanitizeFileName,
  sanitizeMongoError,
} from "../utils/sanitize.js";

function handleMongoRouteError(res: Response, err: unknown, fallbackStatus = 500): void {
  const safeMsg = sanitizeMongoError(err);
  const code = (err as { code?: string } | null)?.code;

  if (code === "MONGODB_NOT_CONFIGURED" || !isMongoConfigured()) {
    res.status(503).json({ error: "MONGODB_NOT_CONFIGURED", message: safeMsg });
    return;
  }
  if (/MongoDB connection failed/i.test(safeMsg)) {
    res.status(503).json({ error: "MONGODB_UNAVAILABLE", message: safeMsg });
    return;
  }
  res.status(fallbackStatus).json({ error: "IMAGE_API_ERROR", message: safeMsg });
}

function streamGridFSFile(
  file: GridFSFile,
  res: Response,
  bucketPromise: ReturnType<typeof getInspectionImagesBucket>
): void {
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
        if (!res.headersSent) handleMongoRouteError(res, err, 404);
        else res.end();
      });
      downloadStream.pipe(res);
    })
    .catch(err => {
      if (!res.headersSent) handleMongoRouteError(res, err);
    });
}

export async function uploadImageHandler(req: Request, res: Response): Promise<void> {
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
      res.status(400).json({ error: "EMPTY_IMAGE", message: "Uploaded image file is empty." });
      return;
    }
    if (contentType !== "application/octet-stream" && !isAllowedImageMime(contentType)) {
      res.status(400).json({ error: "UNSUPPORTED_MEDIA_TYPE", message: `Unsupported image MIME type: ${contentType}` });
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

    await recordAuditEvent({
      action: "IMAGE_UPLOADED_GRIDFS",
      user: userId || "Officer",
      inspectionId,
      details: `Stored image ${saved.fileName} (${saved.size} bytes) in GridFS bucket "${saved.bucket}"${evidenceId ? ` for ${evidenceId}` : ""}.`,
    });

    res.status(201).json({ success: true, ...saved });
  } catch (err) {
    handleMongoRouteError(res, err);
  }
}

export async function listImagesHandler(req: Request, res: Response): Promise<void> {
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

    const files = await bucket.find(filter).sort({ uploadDate: -1 }).limit(limit).toArray();
    const data = files.map(f => serializeGridFSFile(f, bucketName));
    res.json({ bucket: bucketName, total: data.length, data });
  } catch (err) {
    handleMongoRouteError(res, err);
  }
}

export async function getImageByEvidenceIdHandler(req: Request, res: Response): Promise<void> {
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
}

export async function deleteImageByEvidenceIdHandler(req: Request, res: Response): Promise<void> {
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

    await recordAuditEvent({
      action: "IMAGE_DELETED_GRIDFS",
      user: "Officer",
      details: `Deleted ${files.length} GridFS image(s) for evidence ${evidenceId}.`,
    });

    res.json({ success: true, evidenceId, deletedCount: files.length });
  } catch (err) {
    handleMongoRouteError(res, err);
  }
}

export async function getImageMetaHandler(req: Request, res: Response): Promise<void> {
  const id = req.params.id.trim();
  if (!ObjectId.isValid(id)) {
    res.status(400).json({ error: "INVALID_IMAGE_ID", message: "Provided image ID is not a valid MongoDB ObjectId." });
    return;
  }
  try {
    const bucket = await getInspectionImagesBucket();
    const { bucketName } = getMongoConfig();
    const files = await bucket.find({ _id: new ObjectId(id) }).limit(1).toArray();
    if (!files.length) {
      res.status(404).json({ error: "IMAGE_NOT_FOUND", message: `Image '${id}' not found in GridFS.` });
      return;
    }
    res.json({ data: serializeGridFSFile(files[0], bucketName) });
  } catch (err) {
    handleMongoRouteError(res, err);
  }
}

export async function getImageByIdHandler(req: Request, res: Response): Promise<void> {
  const id = req.params.id.trim();
  if (!ObjectId.isValid(id)) {
    res.status(400).json({ error: "INVALID_IMAGE_ID", message: "Provided image ID is not a valid MongoDB ObjectId." });
    return;
  }
  try {
    const bucketPromise = getInspectionImagesBucket();
    const bucket = await bucketPromise;
    const files = await bucket.find({ _id: new ObjectId(id) }).limit(1).toArray();
    if (!files.length) {
      res.status(404).json({ error: "IMAGE_NOT_FOUND", message: `Image '${id}' not found in GridFS.` });
      return;
    }
    streamGridFSFile(files[0], res, bucketPromise);
  } catch (err) {
    handleMongoRouteError(res, err);
  }
}

export async function deleteImageByIdHandler(req: Request, res: Response): Promise<void> {
  const id = req.params.id.trim();
  if (!ObjectId.isValid(id)) {
    res.status(400).json({ error: "INVALID_IMAGE_ID", message: "Provided image ID is not a valid MongoDB ObjectId." });
    return;
  }
  try {
    const bucket = await getInspectionImagesBucket();
    await bucket.delete(new ObjectId(id));
    await recordAuditEvent({
      action: "IMAGE_DELETED_GRIDFS",
      user: "Officer",
      details: `Deleted GridFS image ${id}.`,
    });
    res.json({ success: true, fileId: id });
  } catch (err: any) {
    if (/File not found/i.test(String(err?.message || ""))) {
      res.status(404).json({ error: "IMAGE_NOT_FOUND", message: `Image '${id}' not found in GridFS.` });
      return;
    }
    handleMongoRouteError(res, err);
  }
}

export async function uploadEvidenceCompatHandler(req: Request, res: Response): Promise<void> {
  const { evidenceId, inspectionId, fileName, fileType, dataUrl, description, location, userId, category } = req.body;
  if (!evidenceId || !inspectionId) {
    res.status(400).json({ error: "MISSING_FIELDS", message: "evidenceId and inspectionId are required." });
    return;
  }

  const now = new Date().toISOString();
  let mongoFileId: string | undefined;
  let mongoImageUrl: string | undefined;

  if (typeof dataUrl === "string" && dataUrl.trim() && isMongoConfigured()) {
    try {
      const { buffer, contentType } = parseDataUrlToBuffer(dataUrl, fileType || "image/jpeg");
      if (buffer.length > 0) {
        const saved = await storeInspectionImageInGridFS({
          buffer,
          fileName: fileName || `evidence_${evidenceId}.jpg`,
          contentType,
          evidenceId,
          inspectionId,
          userId,
          description,
          category,
          location,
        });
        mongoFileId = saved.fileId;
        mongoImageUrl = saved.url;
      }
    } catch (err) {
      console.warn("[Evidence Upload] MongoDB GridFS mirror skipped:", sanitizeMongoError(err));
    }
  }

  await saveEvidenceMetadataRecord({
    id: evidenceId,
    inspectionId,
    fileName: fileName || `evidence_${evidenceId}.jpg`,
    fileType: fileType || "image/jpeg",
    fileSize: typeof dataUrl === "string" ? dataUrl.length : 0,
    description: description || "",
    category: category || "PHOTO",
    syncStatus: "SYNCED",
    dataUrl: dataUrl || "",
    location: location || null,
    mongoFileId,
    mongoImageUrl,
    mongoSyncStatus: mongoFileId ? "SYNCED" : undefined,
    mongoSyncedAt: mongoFileId ? now : undefined,
    createdAt: now,
    updatedAt: now,
    syncedAt: now,
    uploadedAt: now,
    serverSyncStatus: "SYNCED",
  });

  res.json({
    success: true,
    evidenceId,
    downloadUrl: mongoImageUrl || `/api/evidence/${evidenceId}`,
    ...(mongoFileId ? { mongoFileId, imageUrl: mongoImageUrl, bucket: getMongoConfig().bucketName } : {}),
    syncedAt: now,
  });
}

export async function getEvidenceCompatHandler(req: Request, res: Response): Promise<void> {
  const record = await getEvidenceMetadataRecord(req.params.id);
  if (!record) {
    res.status(404).json({ error: "EVIDENCE_NOT_FOUND" });
    return;
  }
  res.json({ data: record });
}
