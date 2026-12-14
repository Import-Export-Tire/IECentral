import { v } from "convex/values";
import { internalMutation, mutation, MutationCtx, query } from "./_generated/server";
import {
  canViewScannerUsage,
  isTrackedAction,
  summarizeUsage,
} from "../lib/scanners/usage";

async function deleteUsageRows(ctx: MutationCtx) {
  let deleted = 0;
  for (;;) {
    const rows = await ctx.db.query("scannerFleetUsage").take(64);
    if (rows.length === 0) break;
    for (const row of rows) {
      await ctx.db.delete(row._id);
      deleted += 1;
    }
    if (deleted >= 8000) break;
  }
  return { deleted };
}

export const record = mutation({
  args: {
    action: v.string(),
    requestingUserId: v.id("users"),
  },
  handler: async (ctx, args) => {
    if (!isTrackedAction(args.action) || args.action === "login") return;
    const user = await ctx.db.get(args.requestingUserId);
    if (!user || user.isActive === false) return;
    await ctx.db.insert("scannerFleetUsage", {
      action: args.action,
      userId: user._id,
      userName: user.name,
      userEmail: user.email,
      createdAt: Date.now(),
    });
  },
});

export const listStats = query({
  args: { requestingUserId: v.id("users") },
  handler: async (ctx, args) => {
    const user = await ctx.db.get(args.requestingUserId);
    if (!user || user.isActive === false) return null;
    if (!canViewScannerUsage(user.email)) return null;
    const rows = await ctx.db
      .query("scannerFleetUsage")
      .withIndex("by_created")
      .order("desc")
      .take(8000);
    return summarizeUsage(rows);
  },
});

export const wipe = mutation({
  args: { requestingUserId: v.id("users") },
  handler: async (ctx, args) => {
    const user = await ctx.db.get(args.requestingUserId);
    if (!user || user.isActive === false) return { deleted: 0 };
    if (!canViewScannerUsage(user.email)) throw new Error("Not allowed");
    return await deleteUsageRows(ctx);
  },
});

export const wipeAll = internalMutation({
  args: {},
  handler: async (ctx) => {
    return await deleteUsageRows(ctx);
  },
});
