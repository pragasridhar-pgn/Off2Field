import express from "express";
import { optionalMultipartUpload } from "../middleware/upload.middleware.js";
import {
  uploadImageHandler,
  listImagesHandler,
  getImageByEvidenceIdHandler,
  deleteImageByEvidenceIdHandler,
  getImageMetaHandler,
  getImageByIdHandler,
  deleteImageByIdHandler,
  uploadEvidenceCompatHandler,
  getEvidenceCompatHandler,
} from "../controllers/image.controller.js";

export const imagesRouter = express.Router();
imagesRouter.post("/upload", optionalMultipartUpload, uploadImageHandler);
imagesRouter.get("/", listImagesHandler);
imagesRouter.get("/evidence/:evidenceId", getImageByEvidenceIdHandler);
imagesRouter.delete("/evidence/:evidenceId", deleteImageByEvidenceIdHandler);
imagesRouter.get("/:id/meta", getImageMetaHandler);
imagesRouter.get("/:id", getImageByIdHandler);
imagesRouter.delete("/:id", deleteImageByIdHandler);

export const evidenceCompatRouter = express.Router();
evidenceCompatRouter.post("/upload", uploadEvidenceCompatHandler);
evidenceCompatRouter.get("/:id", getEvidenceCompatHandler);
