import crypto from "node:crypto";
import { asc, desc, eq } from "drizzle-orm";
import { Api, TelegramClient } from "telegram";
import { NewMessage, type NewMessageEvent } from "telegram/events";
import { StringSession } from "telegram/sessions";
import {
  automationEvents,
  automationFlowStages,
  automationFlows,
  db,
  telegramAccounts,
} from "@workspace/db";
import { logger } from "./logger";

const TARGET_USERNAME = "secretchat03bot";
const PARTNER_FOUND_MARKER = "Partner found";
const PARTNER_STOPPED_MARKERS = [
  "Your partner has stopped the dialog",
  "Type /search or /mysearch to find a new partner",
];
const PHASES = [
  "idle",
  "searching",
  "partner_found",
  "waiting_for_reply",
  "completed",
  "error",
] as const;

export type AutomationPhase = (typeof PHASES)[number];
export type ActivityKind = "sent" | "received" | "system" | "success" | "error";

type AutomationState = {
  running: boolean;
  telegramConnected: boolean;
  phase: AutomationPhase;
  currentDialog: string | null;
  lastAction: string | null;
  lastActionAt: string | null;
  totalAutomated: number;
  successfulCompletions: number;
};

type PendingLogin = {
  client: TelegramClient;
  session: StringSession;
  phoneNumber: string;
  phoneCodeHash: string;
};

const apiId = Number(process.env.TELEGRAM_API_ID);
const apiHash = process.env.TELEGRAM_API_HASH;
const sessionSecret = process.env.SESSION_SECRET;

let client: TelegramClient | null = null;
let pendingLogin: PendingLogin | null = null;
let targetChatId: string | null = null;
let messageHandlerAttached = false;
let activeFlowStages: AutomationFlowStage[] = [];
let flowStageIndex = -1;
let waitingForFlowResponse = false;
let flowStageTimer: NodeJS.Timeout | null = null;
let state: AutomationState = {
  running: false,
  telegramConnected: false,
  phase: "idle",
  currentDialog: null,
  lastAction: null,
  lastActionAt: null,
  totalAutomated: 0,
  successfulCompletions: 0,
};

type AutomationFlowStage = {
  position: number;
  message: string;
  waitForResponse: boolean;
  timeoutSeconds: number;
};

function assertTelegramConfig(): void {
  if (!Number.isInteger(apiId) || apiId <= 0 || !apiHash) {
    throw new Error(
      "Telegram API ID dan API hash belum tersedia. Periksa Secrets proyek.",
    );
  }
  if (!sessionSecret) {
    throw new Error("SESSION_SECRET belum tersedia untuk mengamankan sesi Telegram.");
  }
}

function encryptionKey(): Buffer {
  assertTelegramConfig();
  return crypto.scryptSync(sessionSecret!, "secret-chat-automation", 32);
}

function encryptSession(session: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(session, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv, tag, ciphertext].map((part) => part.toString("base64url")).join(".");
}

function decryptSession(payload: string): string {
  const [ivEncoded, tagEncoded, ciphertextEncoded] = payload.split(".");
  if (!ivEncoded || !tagEncoded || !ciphertextEncoded) {
    throw new Error("Sesi Telegram tersimpan dalam format yang tidak valid.");
  }
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    encryptionKey(),
    Buffer.from(ivEncoded, "base64url"),
  );
  decipher.setAuthTag(Buffer.from(tagEncoded, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertextEncoded, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

function displayName(me: Api.User): string {
  return [me.firstName, me.lastName].filter(Boolean).join(" ") || me.username || "Telegram account";
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Telegram request failed.";
}

function clearFlowStageTimer(): void {
  if (flowStageTimer) {
    clearTimeout(flowStageTimer);
    flowStageTimer = null;
  }
}

async function readSavedFlow(): Promise<{
  id: number;
  name: string;
  stages: AutomationFlowStage[];
  updatedAt: string;
}> {
  let [flow] = await db
    .select()
    .from(automationFlows)
    .where(eq(automationFlows.id, 1))
    .limit(1);

  if (!flow) {
    [flow] = await db
      .insert(automationFlows)
      .values({ id: 1, name: "Alur percakapan anonim" })
      .returning();
  }

  let stages = await db
    .select()
    .from(automationFlowStages)
    .where(eq(automationFlowStages.flowId, flow.id))
    .orderBy(asc(automationFlowStages.position));

  if (stages.length === 0) {
    await db.insert(automationFlowStages).values({
      flowId: flow.id,
      position: 1,
      message: "co",
      waitForResponse: true,
      timeoutSeconds: 30,
    });
    stages = await db
      .select()
      .from(automationFlowStages)
      .where(eq(automationFlowStages.flowId, flow.id))
      .orderBy(asc(automationFlowStages.position));
  }

  return {
    id: flow.id,
    name: flow.name,
    stages: stages.map((stage) => ({
      position: stage.position,
      message: stage.message,
      waitForResponse: stage.waitForResponse,
      timeoutSeconds: stage.timeoutSeconds,
    })),
    updatedAt: flow.updatedAt.toISOString(),
  };
}

async function finishFlow(): Promise<void> {
  clearFlowStageTimer();
  waitingForFlowResponse = false;
  state.running = false;
  state.phase = "completed";
  state.currentDialog = "Alur selesai";
  state.successfulCompletions += 1;
  await recordActivity(
    "Alur selesai",
    "Semua tahap dalam template sudah dijalankan.",
    "success",
  );
}

async function advanceFlow(): Promise<void> {
  flowStageIndex += 1;
  if (flowStageIndex >= activeFlowStages.length) {
    await finishFlow();
    return;
  }

  const stage = activeFlowStages[flowStageIndex];
  state.phase = "partner_found";
  state.currentDialog = `Tahap ${stage.position} dari ${activeFlowStages.length}`;
  await sendToTarget(
    stage.message,
    `Mengirim tahap ${stage.position} dari ${activeFlowStages.length}.`,
  );

  if (stage.waitForResponse) {
    waitingForFlowResponse = true;
    state.phase = "waiting_for_reply";
    clearFlowStageTimer();
    flowStageTimer = setTimeout(() => {
      void (async () => {
        if (!state.running || !waitingForFlowResponse) {
          return;
        }
        waitingForFlowResponse = false;
        await recordActivity(
          "Batas waktu tahap tercapai",
          `Tidak ada balasan dalam ${stage.timeoutSeconds} detik. Lanjut ke tahap berikutnya.`,
          "system",
        );
        await advanceFlow();
      })().catch((error) => {
        logger.error({ err: error }, "Automation stage timeout failed");
      });
    }, stage.timeoutSeconds * 1000);
  } else {
    await advanceFlow();
  }
}

async function startSavedFlow(): Promise<void> {
  const flow = await readSavedFlow();
  activeFlowStages = flow.stages;
  flowStageIndex = -1;
  waitingForFlowResponse = false;
  clearFlowStageTimer();
  await advanceFlow();
}

async function recordActivity(
  action: string,
  detail: string,
  kind: ActivityKind,
): Promise<void> {
  const now = new Date().toISOString();
  state.lastAction = action;
  state.lastActionAt = now;
  try {
    await db.insert(automationEvents).values({ action, detail, kind });
  } catch (error) {
    logger.error({ err: error, action }, "Failed to record automation activity");
  }
}

async function attachMessageHandler(telegramClient: TelegramClient): Promise<void> {
  if (messageHandlerAttached) {
    return;
  }
  telegramClient.addEventHandler(
    (event: NewMessageEvent) => {
      void handleIncomingMessage(event);
    },
    new NewMessage({ incoming: true }),
  );
  messageHandlerAttached = true;
}

async function handleIncomingMessage(event: NewMessageEvent): Promise<void> {
  if (!state.running || !targetChatId) {
    return;
  }

  const incomingChatId = event.message.chatId?.toString();
  if (incomingChatId !== targetChatId) {
    return;
  }

  const text = event.message.message?.trim() ?? "";
  if (!text) {
    return;
  }

  await recordActivity("Pesan diterima", text, "received");

  if (PARTNER_STOPPED_MARKERS.every((marker) => text.includes(marker))) {
    state.phase = "searching";
    state.currentDialog = "Mencari partner baru";
    await sendToTarget("/search", "Partner berhenti — mencari partner baru");
    return;
  }

  if (text.toLowerCase() === "ce") {
    clearFlowStageTimer();
    waitingForFlowResponse = false;
    state.running = false;
    state.phase = "completed";
    state.currentDialog = "Partner membalas ce";
    state.successfulCompletions += 1;
    await recordActivity(
      "Otomatisasi selesai",
      "Partner membalas ce. Otomatisasi dijeda agar Anda dapat melanjutkan manual.",
      "success",
    );
    return;
  }

  if (text.includes(PARTNER_FOUND_MARKER)) {
    state.phase = "partner_found";
    state.currentDialog = "Partner ditemukan";
    state.totalAutomated += 1;
    await startSavedFlow();
    return;
  }

  if (waitingForFlowResponse) {
    clearFlowStageTimer();
    waitingForFlowResponse = false;
    await recordActivity(
      "Respons diterima",
      "Partner membalas. Lanjut ke tahap berikutnya.",
      "system",
    );
    await advanceFlow();
  }
}

async function sendToTarget(text: string, detail: string): Promise<void> {
  if (!client || !targetChatId) {
    throw new Error("Telegram belum terhubung ke @secretchat03bot.");
  }
  try {
    await client.sendMessage(`@${TARGET_USERNAME}`, { message: text });
    await recordActivity(`Mengirim ${text}`, detail, "sent");
  } catch (error) {
    state.running = false;
    state.phase = "error";
    await recordActivity("Pengiriman gagal", errorMessage(error), "error");
    throw error;
  }
}

async function restoreStoredSession(): Promise<void> {
  if (client || !apiHash || !Number.isInteger(apiId) || !sessionSecret) {
    return;
  }

  const [account] = await db
    .select()
    .from(telegramAccounts)
    .where(eq(telegramAccounts.id, 1))
    .limit(1);
  if (!account) {
    return;
  }

  try {
    const restoredClient = new TelegramClient(
      new StringSession(decryptSession(account.sessionCiphertext)),
      apiId,
      apiHash,
      { connectionRetries: 5 },
    );
    await restoredClient.connect();
    const authorized = await restoredClient.checkAuthorization();
    if (!authorized) {
      return;
    }
    client = restoredClient;
    state.telegramConnected = true;
    await attachMessageHandler(restoredClient);
    await recordActivity(
      "Telegram terhubung",
      `Sesi ${account.username ? `@${account.username}` : account.phoneNumber} dipulihkan.`,
      "system",
    );
  } catch (error) {
    logger.warn({ err: error }, "Could not restore Telegram session");
  }
}

export async function getTelegramStatus() {
  await restoreStoredSession();
  const [account] = await db
    .select()
    .from(telegramAccounts)
    .where(eq(telegramAccounts.id, 1))
    .limit(1);
  return {
    connected: state.telegramConnected,
    phoneNumber: account?.phoneNumber ?? null,
    displayName: account?.displayName ?? null,
    username: account?.username ?? null,
    pendingCode: Boolean(pendingLogin),
    requiresPassword: false,
  };
}

export async function requestLoginCode(phoneNumber: string) {
  assertTelegramConfig();
  const normalizedPhone = phoneNumber.trim();
  if (pendingLogin) {
    await pendingLogin.client.disconnect();
    pendingLogin = null;
  }
  const loginSession = new StringSession("");
  const loginClient = new TelegramClient(
    loginSession,
    apiId,
    apiHash!,
    { connectionRetries: 5 },
  );
  await loginClient.connect();
  const result = await loginClient.sendCode(
    { apiId, apiHash: apiHash! },
    normalizedPhone,
  );
  pendingLogin = {
    client: loginClient,
    session: loginSession,
    phoneNumber: normalizedPhone,
    phoneCodeHash: result.phoneCodeHash,
  };
  await recordActivity(
    "Kode login diminta",
    `Kode verifikasi dikirim ke ${normalizedPhone}.`,
    "system",
  );
  return {
    success: true,
    message: "Kode verifikasi Telegram sudah dikirim.",
    requiresPassword: false,
  };
}

export async function verifyLoginCode(
  phoneNumber: string,
  code: string,
  password?: string | null,
) {
  assertTelegramConfig();
  if (
    !pendingLogin ||
    pendingLogin.phoneNumber !== phoneNumber.trim()
  ) {
    throw new Error("Minta kode verifikasi baru terlebih dahulu.");
  }

  const login = pendingLogin;
  try {
    try {
      await login.client.invoke(
        new Api.auth.SignIn({
          phoneNumber: login.phoneNumber,
          phoneCodeHash: login.phoneCodeHash,
          phoneCode: code.trim(),
        }),
      );
    } catch (error) {
      const message = errorMessage(error);
      if (!message.toLowerCase().includes("password")) {
        throw error;
      }
      if (!password?.trim()) {
        return {
          success: false,
          message: "Akun ini memakai verifikasi dua langkah. Masukkan password Telegram.",
          requiresPassword: true,
        };
      }
      await login.client.signInWithPassword(
        { apiId, apiHash: apiHash! },
        {
          password: async () => password,
          onError: () => {},
        },
      );
    }

    const me = (await login.client.getMe()) as Api.User;
    const session = login.session.save();
    await db
      .insert(telegramAccounts)
      .values({
        id: 1,
        phoneNumber: login.phoneNumber,
        sessionCiphertext: encryptSession(session),
        displayName: displayName(me),
        username: me.username ?? null,
      })
      .onConflictDoUpdate({
        target: telegramAccounts.id,
        set: {
          phoneNumber: login.phoneNumber,
          sessionCiphertext: encryptSession(session),
          displayName: displayName(me),
          username: me.username ?? null,
          updatedAt: new Date(),
        },
      });

    client = login.client;
    pendingLogin = null;
    state.telegramConnected = true;
    state.phase = "idle";
    await attachMessageHandler(login.client);
    await recordActivity(
      "Telegram terhubung",
      `Terhubung sebagai ${displayName(me)}.`,
      "success",
    );
    return {
      success: true,
      message: `Telegram terhubung sebagai ${displayName(me)}.`,
      requiresPassword: false,
    };
  } catch (error) {
    await recordActivity("Login Telegram gagal", errorMessage(error), "error");
    throw new Error(`Login Telegram gagal: ${errorMessage(error)}`);
  }
}

export async function logoutTelegram() {
  state.running = false;
  state.phase = "idle";
  clearFlowStageTimer();
  waitingForFlowResponse = false;
  activeFlowStages = [];
  flowStageIndex = -1;
  targetChatId = null;
  messageHandlerAttached = false;
  if (pendingLogin) {
    await pendingLogin.client.disconnect();
    pendingLogin = null;
  }
  if (client) {
    try {
      await client.invoke(new Api.auth.LogOut());
    } catch (error) {
      logger.warn({ err: error }, "Telegram logout request failed");
    }
    await client.disconnect();
    client = null;
  }
  await db.delete(telegramAccounts).where(eq(telegramAccounts.id, 1));
  state.telegramConnected = false;
  await recordActivity("Telegram terputus", "Sesi Telegram dihapus dari aplikasi.", "system");
  return {
    success: true,
    message: "Telegram berhasil diputuskan.",
    requiresPassword: false,
  };
}

export async function getAutomationStatus() {
  await restoreStoredSession();
  return {
    ...state,
    telegramConnected: state.telegramConnected,
  };
}

export async function startAutomation() {
  await restoreStoredSession();
  if (!client || !state.telegramConnected) {
    throw new Error("Hubungkan akun Telegram terlebih dahulu.");
  }
  if (state.running) {
    return getAutomationStatus();
  }

  const target = await client.getEntity(`@${TARGET_USERNAME}`);
  targetChatId = (target as Api.User).id.toString();
  state.running = true;
  state.phase = "searching";
  state.currentDialog = "Mencari partner di @secretchat03bot";
  await recordActivity(
    "Otomatisasi dimulai",
    "Mengirim /search untuk mencari partner.",
    "system",
  );
  await sendToTarget("/search", "Mencari partner baru");
  return getAutomationStatus();
}

export async function stopAutomation() {
  state.running = false;
  state.phase = "idle";
  state.currentDialog = null;
  clearFlowStageTimer();
  waitingForFlowResponse = false;
  await recordActivity(
    "Otomatisasi dijeda",
    "Tidak ada pesan otomatis yang akan dikirim sampai dimulai lagi.",
    "system",
  );
  return getAutomationStatus();
}

export async function getAutomationFlow() {
  return readSavedFlow();
}

export async function saveAutomationFlow(
  name: string,
  stages: AutomationFlowStage[],
) {
  const normalizedStages = stages.map((stage, index) => ({
    position: index + 1,
    message: stage.message.trim(),
    waitForResponse: stage.waitForResponse,
    timeoutSeconds: Math.round(stage.timeoutSeconds),
  }));

  await db.transaction(async (tx) => {
    await tx
      .insert(automationFlows)
      .values({ id: 1, name: name.trim() })
      .onConflictDoUpdate({
        target: automationFlows.id,
        set: {
          name: name.trim(),
          updatedAt: new Date(),
        },
      });
    await tx
      .delete(automationFlowStages)
      .where(eq(automationFlowStages.flowId, 1));
    await tx.insert(automationFlowStages).values(
      normalizedStages.map((stage) => ({
        flowId: 1,
        ...stage,
      })),
    );
  });

  if (state.running) {
    state.running = false;
    state.phase = "idle";
    state.currentDialog = null;
    clearFlowStageTimer();
    waitingForFlowResponse = false;
    await recordActivity(
      "Template diperbarui",
      "Otomatisasi dijeda. Mulai ulang agar template baru digunakan.",
      "system",
    );
  }
  return readSavedFlow();
}

export async function getAutomationActivity(limit: number) {
  const rows = await db
    .select()
    .from(automationEvents)
    .orderBy(desc(automationEvents.createdAt))
    .limit(limit);
  return rows.map((row) => ({
    id: String(row.id),
    action: row.action,
    detail: row.detail,
    createdAt: row.createdAt.toISOString(),
    kind: row.kind as ActivityKind,
  }));
}