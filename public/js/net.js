import { io } from '/socket.io/socket.io.esm.min.js';

export const socket = io({ autoConnect: true, transports: ['websocket', 'polling'] });

export function request(event, data) {
  return new Promise((resolve) => socket.emit(event, data, resolve));
}

export function send(event, data) {
  socket.emit(event, data);
}

export async function uploadImage(file, tableCode) {
  if (!file) return null;
  if (file.size > 30 * 1024 * 1024) throw new Error('That image is over 30 MB. Try a smaller one.');
  const res = await fetch(`/api/upload?table=${encodeURIComponent(tableCode)}`, {
    method: 'POST',
    headers: { 'Content-Type': file.type },
    body: file,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || 'Upload failed');
  return body.url;
}
