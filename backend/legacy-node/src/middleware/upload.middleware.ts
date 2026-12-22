import type { Request, Response, NextFunction } from "express";
import multer from "multer";
import { MAX_IMAGE_SIZE_BYTES } from "../services/gridfs/gridfs.service.js";

const imageUpload = multer({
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

export function optionalMultipartUpload(req: Request, res: Response, next: NextFunction): void {
  const contentType = (req.headers["content-type"] || "").toLowerCase();
  if (!contentType.startsWith("multipart/form-data")) {
    next();
    return;
  }

  const handler = imageUpload.fields([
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
