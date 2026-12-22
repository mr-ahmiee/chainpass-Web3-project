import { ethers } from "ethers";
import { TOKEN } from "../config";

export const formatAmount = (value) => ethers.utils.commify(ethers.utils.formatUnits(value, TOKEN.decimals)).replace(/\.0$/, "");
export const formatUsdt = (value) => `${formatAmount(value)} ${TOKEN.symbol}`;

// Returns null for anything that is not a plain amount with up to 6 decimals
export function parseUsdt(text) {
  const trimmed = String(text).trim();
  if (!/^\d{1,9}(\.\d{1,6})?$/.test(trimmed)) return null;
  return ethers.utils.parseUnits(trimmed, TOKEN.decimals);
}

export function formatPkr(value, rate) {
  const rupees = Number(ethers.utils.formatUnits(value, TOKEN.decimals)) * rate;
  return `Rs ${rupees.toLocaleString("en-PK", { maximumFractionDigits: rupees < 100 ? 2 : 0 })}`;
}
