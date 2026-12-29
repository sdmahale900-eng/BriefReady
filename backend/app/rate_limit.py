from collections import deque
from threading import Lock
from time import monotonic


class RateLimiter:
    def __init__(self, limit: int = 20, window: float = 60):
        self.limit = limit
        self.window = window
        self.clients: dict[str, deque[float]] = {}
        self.lock = Lock()

    def allow(self, ip: str) -> bool:
        now = monotonic()
        with self.lock:
            # Remove expired clients as well as expired requests.
            for key in list(self.clients):
                queue = self.clients[key]
                while queue and now - queue[0] >= self.window:
                    queue.popleft()
                if not queue:
                    del self.clients[key]
            queue = self.clients.setdefault(ip, deque())
            if len(queue) >= self.limit:
                return False
            queue.append(now)
            return True
