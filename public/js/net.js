// Network client for CHOR DHARA (REST + WebSocket with auto-reconnect).

export async function createRoom(nickname) {
  const res = await fetch('/api/rooms', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nickname }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to create room');
  return data;
}

export async function joinRoom(roomCode, nickname) {
  const code = String(roomCode || '').trim().toUpperCase();
  const res = await fetch(`/api/rooms/${encodeURIComponent(code)}/join`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nickname }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to join room');
  return data;
}

export function connectRoomSocket({ roomCode, token, onMessage, onStatus }) {
  let ws = null;
  let closedByUser = false;
  let reconnectTimer = null;

  function open() {
    if (closedByUser) return;
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${location.host}/ws/${encodeURIComponent(roomCode)}?token=${encodeURIComponent(token)}`;
    ws = new WebSocket(url);

    ws.addEventListener('open', () => {
      onStatus?.('connected');
    });

    ws.addEventListener('message', (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        onMessage?.(msg);
      } catch {
        // ignore malformed
      }
    });

    ws.addEventListener('close', (ev) => {
      if (closedByUser) return;
      if (ev.code === 1000 && ev.reason === 'replaced_by_reconnect') {
        onStatus?.('replaced');
        return;
      }
      onStatus?.('reconnecting');
      reconnectTimer = setTimeout(open, 1500);
    });

    ws.addEventListener('error', () => {
      // close handler will schedule reconnect
    });
  }

  open();

  return {
    send(payload) {
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(payload));
        return true;
      }
      return false;
    },
    close() {
      closedByUser = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (ws) ws.close(1000, 'user_left');
    },
  };
}
