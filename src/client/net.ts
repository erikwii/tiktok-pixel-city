import type { ClientMsg, ServerMsg } from '../shared/protocol';

/** WebSocket with auto-reconnect. Returns a sender. */
export function connect(role: 'renderer' | 'sim', onMsg: (m: ServerMsg) => void, onStatus?: (ok: boolean) => void) {
  let ws: WebSocket | null = null;
  const open = () => {
    ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    ws.onopen = () => {
      ws!.send(JSON.stringify({ t: 'hello', role } satisfies ClientMsg));
      onStatus?.(true);
    };
    ws.onmessage = (e) => onMsg(JSON.parse(e.data));
    ws.onclose = () => {
      onStatus?.(false);
      setTimeout(open, 1000);
    };
  };
  open();
  return (m: ClientMsg) => {
    if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m));
  };
}
