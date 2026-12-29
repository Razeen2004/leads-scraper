// The signed-in user, set once by App after login so any screen can read it without props.
let current = null;
export const setUser = (u) => { current = u; };
export const getUser = () => current;
export const isAdmin = () => current?.role === 'ADMIN';

const LABELS = { ADMIN: 'Administrator', MANAGER: 'Manager', ANALYST: 'Analyst', VIEWER: 'Viewer' };
export const roleLabel = (r) => LABELS[r] || r;
export const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('') || '?';
