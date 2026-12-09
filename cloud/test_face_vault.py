import base64
import importlib.util
import os
import tempfile
import unittest
from types import SimpleNamespace
from pathlib import Path

os.environ["JARVIS_STATE"] = str(Path(tempfile.gettempdir()) / "jarvis-face-ci-state.json")
os.environ["JARVIS_VAULT_KEY"] = base64.b64encode(b"v" * 32).decode()
os.environ["JARVIS_GIST_ID"] = "ci-test-gist"
spec = importlib.util.spec_from_file_location("jarvis_cloud_app", Path(__file__).with_name("app.py"))
cloud = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cloud)

class RequestStub:
    headers = {"x-forwarded-for": "203.0.113.42"}
    client = SimpleNamespace(host="203.0.113.42")

class VaultUnlockTests(unittest.TestCase):
    def setUp(self):
        cloud._challenges.clear()
        cloud._hits.clear()
        cloud._events.clear()
        self.template = [0.0] * 128
        cloud.load_vault = lambda: {"faces": [self.template], "brainKey": "test-key", "gistId": "test-gist"}
        self.request = RequestStub()

    def challenge(self):
        return cloud.vault_challenge(self.request)["challengeId"]

    def samples(self):
        a = [0.0] * 128
        b = [0.001] * 128
        return [a, b]

    def test_two_distinct_matching_samples_unlock(self):
        request = cloud.Unlock(challengeId=self.challenge(), embeddings=self.samples(), live=.9, real=.9)
        result = cloud.vault_unlock(request, self.request)
        self.assertEqual(result["brainKey"], "test-key")

    def test_challenge_is_single_use(self):
        challenge = self.challenge()
        request = cloud.Unlock(challengeId=challenge, embeddings=self.samples(), live=.9, real=.9)
        cloud.vault_unlock(request, self.request)
        with self.assertRaises(cloud.HTTPException) as err:
            cloud.vault_unlock(request, self.request)
        self.assertEqual(err.exception.status_code, 403)

    def test_identical_frames_are_rejected(self):
        challenge = self.challenge()
        sample = [0.0] * 128
        request = cloud.Unlock(challengeId=challenge, embeddings=[sample, sample.copy()], live=.9, real=.9)
        with self.assertRaises(cloud.HTTPException) as err:
            cloud.vault_unlock(request, self.request)
        self.assertEqual(err.exception.status_code, 403)

    def test_low_liveness_is_rejected(self):
        request = cloud.Unlock(challengeId=self.challenge(), embeddings=self.samples(), live=.54, real=.9)
        with self.assertRaises(cloud.HTTPException) as err:
            cloud.vault_unlock(request, self.request)
        self.assertEqual(err.exception.status_code, 403)


    def test_non_finite_liveness_is_rejected(self):
        request = cloud.Unlock(challengeId=self.challenge(), embeddings=self.samples(), live=float("nan"), real=.9)
        with self.assertRaises(cloud.HTTPException) as err:
            cloud.vault_unlock(request, self.request)
        self.assertEqual(err.exception.status_code, 403)

    def test_expired_challenge_is_rejected(self):
        challenge = self.challenge()
        cloud._challenges["203.0.113.42"][challenge] = 0
        request = cloud.Unlock(challengeId=challenge, embeddings=self.samples(), live=.9, real=.9)
        with self.assertRaises(cloud.HTTPException) as err:
            cloud.vault_unlock(request, self.request)
        self.assertEqual(err.exception.status_code, 403)

if __name__ == "__main__":
    unittest.main()
