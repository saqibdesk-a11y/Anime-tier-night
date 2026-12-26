"""A small WebSocket for the server's live games (Python stdlib only).

One open connection carries a player's controls up and the arena's pictures down, which costs the
server far less than answering twenty separate web requests a second for every player."""
import base64
import hashlib
import struct

GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
MAX_MESSAGE = 8192  # controls are tiny; anything bigger isn't ours


class Closed(Exception):
    """The other side left (or sent something that isn't a valid message)."""


def wanted(headers):
    return "websocket" in (headers.get("Upgrade") or "").lower() and bool(headers.get("Sec-WebSocket-Key"))


class LiveSocket:
    def __init__(self, handler, timeout=20):
        """Answers the browser's upgrade request and takes the connection over."""
        accept = base64.b64encode(hashlib.sha1((handler.headers["Sec-WebSocket-Key"].strip() + GUID).encode()).digest()).decode()
        handler.close_connection = True  # nothing else is served on this connection afterwards
        handler.send_response(101)
        handler.send_header("Upgrade", "websocket")
        handler.send_header("Connection", "Upgrade")
        handler.send_header("Sec-WebSocket-Accept", accept)
        handler.end_headers()
        handler.wfile.flush()
        self.r, self.sock = handler.rfile, handler.connection
        self.sock.settimeout(timeout)  # a phone that vanished without a goodbye is dropped after this long

    def _read(self, n):
        try:
            data = self.r.read(n)
        except (OSError, ValueError):
            raise Closed()
        if len(data) < n:
            raise Closed()
        return data

    def recv(self):
        """The next message as bytes. Raises Closed when the connection ends."""
        whole = b""
        while True:
            b0, b1 = self._read(2)
            op, n = b0 & 15, b1 & 127
            if n == 126:
                n = struct.unpack(">H", self._read(2))[0]
            elif n == 127:
                n = struct.unpack(">Q", self._read(8))[0]
            if n + len(whole) > MAX_MESSAGE or not b1 & 128:  # browsers always mask what they send
                raise Closed()
            mask = self._read(4)
            data = self._read(n)
            if n:
                key = (mask * (n // 4 + 1))[:n]
                data = (int.from_bytes(data, "big") ^ int.from_bytes(key, "big")).to_bytes(n, "big")
            if op == 8:
                raise Closed()
            if op in (9, 10):  # pings and pongs: browsers never send pings themselves, so nothing to answer
                continue
            whole += data
            if b0 & 128:
                return whole

    def send(self, data):
        n = len(data)
        head = bytes((0x81, n)) if n < 126 else struct.pack(">BBH", 0x81, 126, n) if n < 65536 else struct.pack(">BBQ", 0x81, 127, n)
        try:
            self.sock.sendall(head + data)
        except (OSError, ValueError):
            raise Closed()

    def bye(self):
        try:
            self.sock.sendall(b"\x88\x00")
        except (OSError, ValueError):
            pass
