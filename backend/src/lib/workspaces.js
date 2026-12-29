import { rawPrisma } from '../db.js';

// Which workspace is this user working in? The saved choice if they may still use it, otherwise their first one.
// Admins may use every workspace; everyone else only the ones they were added to. Someone with no membership at all
// (an account that existed before workspaces) joins the oldest workspace.
export async function resolveWorkspace(userId, role, activeId) {
  const canUse = async (id) => role === 'ADMIN'
    ? !!(await rawPrisma.workspace.findUnique({ where: { id }, select: { id: true } }))
    : !!(await rawPrisma.workspaceMember.findUnique({ where: { workspaceId_userId: { workspaceId: id, userId } } }));
  if (activeId && (await canUse(activeId))) return activeId;
  const mine = await rawPrisma.workspaceMember.findFirst({ where: { userId }, orderBy: { addedAt: 'asc' }, select: { workspaceId: true } });
  if (mine) return mine.workspaceId;
  let first = await rawPrisma.workspace.findFirst({ orderBy: { createdAt: 'asc' }, select: { id: true } });
  if (!first) first = await rawPrisma.workspace.create({ data: { name: 'Workspace' }, select: { id: true } });
  await rawPrisma.workspaceMember.upsert({ where: { workspaceId_userId: { workspaceId: first.id, userId } }, create: { workspaceId: first.id, userId }, update: {} });
  return first.id;
}

export async function listWorkspaces(userId, role) {
  const where = role === 'ADMIN' ? {} : { members: { some: { userId } } };
  const rows = await rawPrisma.workspace.findMany({ where, orderBy: { createdAt: 'asc' }, include: { _count: { select: { leads: true, members: true, collections: true } } } });
  return rows.map((w) => ({ id: w.id, name: w.name, leads: w._count.leads, members: w._count.members, collections: w._count.collections }));
}
