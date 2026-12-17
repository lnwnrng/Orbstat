import unittest
from types import SimpleNamespace
from unittest.mock import patch

from server import GIB, Monitor, nv, processes


class MonitorTests(unittest.TestCase):
    def test_shared_history(self):
        monitor = Monitor()
        self.assertEqual(monitor.snapshot(0, 0)["error"], "starting")
        with patch("server.time.time_ns", side_effect=[1_000_000_000, 2_000_000_000, 3_000_000_000]):
            monitor.publish([dict(uuid="a", target=0)])
            first = monitor.snapshot(0, 0)
            monitor.publish([dict(uuid="a", target=78)])
            delta = monitor.snapshot(first["time"], first["generation"])
            self.assertEqual(delta["history"], [{"time": 2000, "loads": [78]}])
            self.assertEqual(len(monitor.snapshot(0, 0)["history"]), 2)
            monitor.publish([dict(uuid="b", target=None)])
            reset = monitor.snapshot(delta["time"], delta["generation"])
            self.assertNotEqual(reset["generation"], first["generation"])
            self.assertEqual(reset["history"], [{"time": 3000, "loads": [None]}])

    def test_empty_and_expiration(self):
        monitor = Monitor()
        monitor.publish([])
        self.assertEqual(monitor.snapshot(0, 0)["error"], "empty")
        with patch("server.time.time_ns", side_effect=[1_000_000_000, 3602_000_000_000]):
            monitor.publish([dict(uuid="gpu", target=3)])
            monitor.publish([dict(uuid="gpu", target=9)])
        self.assertEqual(len(monitor.history), 1)
        monitor.updated -= 6
        self.assertEqual(monitor.snapshot(0, 0)["error"], "timeout")

    def test_deduplicate_processes(self):
        shared = SimpleNamespace(pid=12, usedGpuMemory=GIB)
        graphics = SimpleNamespace(pid=13, usedGpuMemory=None)
        with patch.object(nv, "nvmlDeviceGetComputeRunningProcesses", return_value=[shared]), \
             patch.object(nv, "nvmlDeviceGetGraphicsRunningProcesses", return_value=[shared, graphics]), \
             patch("server.identity", return_value=("user", "python")):
            rows, incomplete = processes(None, {})
        self.assertFalse(incomplete)
        self.assertEqual(rows, [[12, "user", "python", 1], [13, "user", "python", None]])


if __name__ == "__main__":
    unittest.main()
