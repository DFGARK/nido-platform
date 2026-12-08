import "server-only";
import QRCode from "qrcode";
import { env } from "@/lib/env";

export const tableUrl = (token: string) => `${env.siteUrl.replace(/\/$/, "")}/mesa/${token}`;

export async function qrSvg(text: string) {
  return QRCode.toString(text, { type: "svg", errorCorrectionLevel: "M", margin: 1, color: { dark: "#2f2a24", light: "#ffffff" } });
}
export async function qrPng(text: string, width = 800) {
  return QRCode.toBuffer(text, { type: "png", errorCorrectionLevel: "M", margin: 2, width, color: { dark: "#2f2a24", light: "#ffffff" } });
}
