import { Client } from 'colyseus.js';

function getHttpBase() {
  const configured = import.meta.env.VITE_SERVER_URL;
  if (configured) return configured.replace(/\/$/, '');
  return ''; // Use Vite proxy (/api) in local browser dev
}

function getWsBase() {
  const configured = import.meta.env.VITE_SERVER_URL;
  if (configured) {
    return configured.replace(/^http/, 'ws').replace(/\/$/, '');
  }
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  if (location.port === '5173') {
    return `${proto}//${location.hostname}:2567`;
  }
  return `${proto}//${location.host}`;
}

export async function createV3Room({ nickname, capacity, isPrivate }) {
  const res = await fetch(`${getHttpBase()}/api/rooms/create`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nickname, capacity, isPrivate }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to create room');
  return data;
}

export async function joinV3Room({ roomCode, nickname }) {
  const res = await fetch(`${getHttpBase()}/api/rooms/join`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ roomCode, nickname }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to join room');
  return data;
}

export async function connectSeat(seatReservation) {
  const client = new Client(getWsBase());
  return client.consumeSeatReservation(seatReservation);
}

export async function reconnectRoom(reconnectionToken) {
  const client = new Client(getWsBase());
  return client.reconnect(reconnectionToken);
}
