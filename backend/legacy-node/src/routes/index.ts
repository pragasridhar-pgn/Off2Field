import express from "express";
import healthRoutes from "./health.routes.js";
import authRoutes from "./auth.routes.js";
import { equipmentRouter, facilitiesRouter, templatesRouter } from "./equipment.routes.js";
import inspectionRoutes from "./inspection.routes.js";
import { imagesRouter, evidenceCompatRouter } from "./image.routes.js";
import syncRoutes from "./sync.routes.js";
import reportRoutes from "./report.routes.js";
import auditRoutes from "./audit.routes.js";

const apiRouter = express.Router();

apiRouter.use("/", healthRoutes);
apiRouter.use("/auth", authRoutes);
apiRouter.use("/equipment", equipmentRouter);
apiRouter.use("/facilities", facilitiesRouter);
apiRouter.use("/templates", templatesRouter);
apiRouter.use("/inspections", inspectionRoutes);
apiRouter.use("/images", imagesRouter);
apiRouter.use("/evidence", evidenceCompatRouter);
apiRouter.use("/sync", syncRoutes);
apiRouter.use("/reports", reportRoutes);
apiRouter.use("/audit", auditRoutes);

export default apiRouter;
