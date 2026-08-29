import { Router, type IRouter } from "express";
import {
  GetAutomationActivityQueryParams,
  GetAutomationActivityResponse,
  GetAutomationStatusResponse,
  StartAutomationResponse,
  StopAutomationResponse,
} from "@workspace/api-zod";
import {
  getAutomationActivity,
  getAutomationStatus,
  startAutomation,
  stopAutomation,
} from "../lib/telegram-manager";

const router: IRouter = Router();

router.get("/automation/status", async (_req, res): Promise<void> => {
  res.json(GetAutomationStatusResponse.parse(await getAutomationStatus()));
});

router.post("/automation/start", async (req, res): Promise<void> => {
  try {
    res.json(StartAutomationResponse.parse(await startAutomation()));
  } catch (error) {
    req.log.warn({ err: error }, "Automation start failed");
    res.status(400).json({
      error: error instanceof Error ? error.message : "Otomatisasi gagal dimulai.",
    });
  }
});

router.post("/automation/stop", async (_req, res): Promise<void> => {
  res.json(StopAutomationResponse.parse(await stopAutomation()));
});

router.get("/automation/activity", async (req, res): Promise<void> => {
  const parsed = GetAutomationActivityQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  res.json(
    GetAutomationActivityResponse.parse(
      await getAutomationActivity(parsed.data.limit),
    ),
  );
});

export default router;