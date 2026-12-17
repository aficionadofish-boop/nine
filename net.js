/* Two browsers in one room, through a public MQTT relay. The players never connect to each other directly,
   so neither sees the other's address. Only moves and clock times are sent. */
(function (root) {
  const RELAYS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
  const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const code = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), x => ABC[x % 32]).join('');

  function connect(i, topic, onMsg, onState) {
    return new Promise((yes, no) => {
      const c = root.mqtt.connect(RELAYS[i], { clientId: 'nine-' + code(12), connectTimeout: 7000, reconnectPeriod: 2000, keepalive: 20 });
      let up = false;
      const t = setTimeout(() => { if (!up) { c.end(true); no(new Error('relay did not answer')); } }, 8000);
      c.on('connect', () => c.subscribe(topic, e => { if (e) return; onState(true); if (!up) { up = true; clearTimeout(t); yes({ send: m => c.publish(topic, JSON.stringify(m)), close: () => c.end(true) }); } }));
      c.on('close', () => onState(false));
      c.on('error', () => {});
      c.on('message', (_, b) => { let m; try { m = JSON.parse(b.toString()); } catch { return; } if (m && typeof m === 'object') onMsg(m); });
    });
  }
  async function open(room, onMsg, onState) {            // room = relay number + 9 characters; null = make a new one
    if (room) { const i = +room[0]; if (!RELAYS[i]) throw new Error('bad link'); return { room, ...(await connect(i, 'nine-morris/1/' + room, onMsg, onState)) }; }
    for (let i = 0; i < RELAYS.length; i++) {
      const r = i + code(9);
      try { return { room: r, ...(await connect(i, 'nine-morris/1/' + r, onMsg, onState)) }; } catch {}
    }
    throw new Error('no relay answered');
  }
  root.Net = { open, code };
})(this);
