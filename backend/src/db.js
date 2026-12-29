import { PrismaClient } from '@prisma/client';
import { AsyncLocalStorage } from 'node:async_hooks';

// The active workspace of the current request (or background job) lives here. Every query on a scoped model below
// is filtered to it, and every create is stamped with it, so no route can forget to scope itself.
export const ctx = new AsyncLocalStorage();
export const currentWs = () => ctx.getStore()?.ws ?? null;
// Prisma queries are lazy and only run when awaited, so the await has to happen inside the context.
export const withWorkspace = (ws, fn) => ctx.run({ ws }, async () => await fn());

export const rawPrisma = new PrismaClient(); // unscoped: only for the auth hook, the scheduler and workspace management

// model -> can the workspaceId be empty? (ActivityLog keeps account-level events such as sign-ins.)
const SCOPED = { Search: false, Lead: false, Collection: false, Task: false, EngineRun: false, Audit: false, HarvestJob: false, ActivityLog: true };
const UNIQUE_OPS = new Set(['findUnique', 'findUniqueOrThrow', 'update', 'delete', 'upsert']);
const MANY_OPS = new Set(['findMany', 'findFirst', 'findFirstOrThrow', 'count', 'aggregate', 'groupBy', 'updateMany', 'deleteMany']);

let defaultWs = null; // scripts and tests that run outside a request write to the oldest workspace
const fallbackWs = async () => (defaultWs ??= (await rawPrisma.workspace.findFirst({ orderBy: { createdAt: 'asc' } }))?.id ?? null);

export const prisma = rawPrisma.$extends({
  query: {
    $allModels: {
      async $allOperations({ model, operation, args, query }) {
        if (!(model in SCOPED)) return query(args);
        const nullable = SCOPED[model];
        const ws = currentWs();
        const a = args ?? {};
        if (operation === 'create' || operation === 'createMany' || operation === 'createManyAndReturn') {
          const id = ws ?? (nullable ? null : await fallbackWs());
          const stamp = (d) => ({ ...d, workspaceId: d.workspaceId ?? id });
          a.data = Array.isArray(a.data) ? a.data.map(stamp) : stamp(a.data);
        } else if (operation === 'upsert') {
          const id = ws ?? (nullable ? null : await fallbackWs());
          a.create = { ...a.create, workspaceId: a.create?.workspaceId ?? id };
          if (ws && !nullable) a.where = { ...a.where, workspaceId: ws };
        } else if (ws && UNIQUE_OPS.has(operation)) {
          if (!nullable) a.where = { ...a.where, workspaceId: ws };
        } else if (ws && MANY_OPS.has(operation)) {
          const scope = nullable ? { OR: [{ workspaceId: ws }, { workspaceId: null }] } : { workspaceId: ws };
          a.where = a.where ? { AND: [a.where, scope] } : scope;
        }
        return query(a);
      },
    },
  },
});
