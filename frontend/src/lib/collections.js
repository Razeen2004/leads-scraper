import { api } from './api.js';

// Adds leads to a collection the user picks by name; a new name creates the collection.
// Returns a message for the toast, or null if the user cancelled.
export async function addToCollection(leadIds) {
  if (!leadIds.length) return 'Select at least one lead first';
  const { collections } = await api.get('/collections');
  const names = collections.map((c) => c.name);
  const answer = window.prompt(
    names.length ? `Add to which collection? Type a name (a new name creates one).\n\nExisting: ${names.join(', ')}` : 'Name a new collection for these leads',
    names[0] || 'Outreach',
  );
  const name = (answer || '').trim();
  if (!name) return null;
  let col = collections.find((c) => c.name.toLowerCase() === name.toLowerCase());
  if (!col) col = (await api.post('/collections', { name })).collection;
  const { added } = await api.post(`/collections/${col.id}/leads`, { leadIds });
  return added ? `${added} lead${added === 1 ? '' : 's'} added to “${col.name}”` : `Already in “${col.name}”`;
}
