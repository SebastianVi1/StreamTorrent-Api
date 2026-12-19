import { Router } from "express";
import {
  streamTorrentController,
  torrentInfoController,
  attachRequestId,
} from "../controllers/videoStreamingController.js";

const router = Router();

router.use(attachRequestId);

router.get("/torrent/:magnet", streamTorrentController);
router.get("/torrent/:magnet/info", torrentInfoController);

export default router;