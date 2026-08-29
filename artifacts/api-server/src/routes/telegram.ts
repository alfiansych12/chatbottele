import { Router, type IRouter } from "express";
import {
  GetTelegramStatusResponse,
  LogoutTelegramResponse,
  RequestTelegramCodeBody,
  RequestTelegramCodeResponse,
  VerifyTelegramCodeBody,
  VerifyTelegramCodeResponse,
} from "@workspace/api-zod";
import {
  getTelegramStatus,
  logoutTelegram,
  requestLoginCode,
  verifyLoginCode,
} from "../lib/telegram-manager";

const router: IRouter = Router();

router.get("/telegram/status", async (_req, res): Promise<void> => {
  res.json(GetTelegramStatusResponse.parse(await getTelegramStatus()));
});

router.post("/telegram/auth/request-code", async (req, res): Promise<void> => {
  const parsed = RequestTelegramCodeBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  try {
    res.json(RequestTelegramCodeResponse.parse(await requestLoginCode(parsed.data.phoneNumber)));
  } catch (error) {
    req.log.warn({ err: error }, "Telegram login code request failed");
    res.status(400).json({
      error: error instanceof Error ? error.message : "Kode Telegram gagal diminta.",
    });
  }
});

router.post("/telegram/auth/verify", async (req, res): Promise<void> => {
  const parsed = VerifyTelegramCodeBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  try {
    res.json(
      VerifyTelegramCodeResponse.parse(
        await verifyLoginCode(
          parsed.data.phoneNumber,
          parsed.data.code,
          parsed.data.password,
        ),
      ),
    );
  } catch (error) {
    req.log.warn({ err: error }, "Telegram login verification failed");
    res.status(400).json({
      error: error instanceof Error ? error.message : "Kode Telegram tidak valid.",
    });
  }
});

router.post("/telegram/logout", async (_req, res): Promise<void> => {
  res.json(LogoutTelegramResponse.parse(await logoutTelegram()));
});

export default router;