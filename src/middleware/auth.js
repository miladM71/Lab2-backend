export function requireAuth(ctx) {
  if (!ctx.user) throw new Error("Not authenticated");
  return ctx.user;
}

export function requireRole(ctx, role) {
  if (!ctx.user) throw new Error("Not authenticated");
  if (ctx.user.role !== role) throw new Error("Not authorized");
  return ctx.user;
}