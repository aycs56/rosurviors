"""Finite recovery policy shared by the native service supervisor and its tests."""
CHECK_INTERVAL_SECONDS = 600
MAX_RESTART_ATTEMPTS = 3


class RecoveryPolicy:
    def __init__(self):
        self.exhausted = False

    def check(self, probe, restart):
        if probe():
            self.exhausted = False
            return {'status': 'healthy', 'attempts': 0}
        if self.exhausted:
            return {'status': 'failed', 'attempts': MAX_RESTART_ATTEMPTS}
        for attempt in range(1, MAX_RESTART_ATTEMPTS + 1):
            try: restart()
            except Exception: pass  # The supervisor records the actionable error.
            if probe(): return {'status': 'recovered', 'attempts': attempt}
        self.exhausted = True
        return {'status': 'failed', 'attempts': MAX_RESTART_ATTEMPTS}
