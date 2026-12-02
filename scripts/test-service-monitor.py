"""Bounded recovery policy tests; no real service or database is restarted."""
import importlib.util
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parent))


class MonitorTests(unittest.TestCase):
    def setUp(self):
        self.assertIsNotNone(importlib.util.find_spec('service_monitor'), 'Service health monitor is missing')
        from service_monitor import RecoveryPolicy
        self.policy = RecoveryPolicy()

    def test_healthy_service_is_not_restarted(self):
        def forbidden(): self.fail('Healthy service must not restart')
        result = self.policy.check(lambda: True, forbidden)
        self.assertEqual(result, {'status':'healthy','attempts':0})

    def test_third_failed_attempt_latches_without_infinite_retries(self):
        attempts = []
        result = self.policy.check(lambda: False, lambda: attempts.append('restart'))
        self.assertEqual(result, {'status':'failed','attempts':3})
        self.assertEqual(len(attempts), 3)
        self.assertEqual(self.policy.check(lambda: False, lambda: attempts.append('restart'))['status'], 'failed')
        self.assertEqual(len(attempts), 3)

    def test_success_stops_recovery_early_and_resets_next_incident(self):
        attempts = []
        result = self.policy.check(lambda: len(attempts) >= 2, lambda: attempts.append('restart'))
        self.assertEqual(result, {'status':'recovered','attempts':2})
        result = self.policy.check(lambda: False, lambda: attempts.append('restart'))
        self.assertEqual(result['attempts'],3)
        self.assertEqual(len(attempts),5)

    def test_exception_consumes_attempt_and_manual_recovery_clears_latch(self):
        def broken(): raise RuntimeError('fixture')
        self.assertEqual(self.policy.check(lambda: False, broken)['attempts'],3)
        self.assertEqual(self.policy.check(lambda: True, broken)['status'],'healthy')
        self.assertEqual(self.policy.check(lambda: False, broken)['attempts'],3)


if __name__ == '__main__': unittest.main(verbosity=2)
