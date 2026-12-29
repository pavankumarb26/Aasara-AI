import unittest
from types import SimpleNamespace
from unittest.mock import Mock, patch

from services.omnidimension_service import OmniDimensionError, dispatch_checkin


class OmniDimensionServiceTests(unittest.TestCase):
    def setUp(self):
        self.dependent = SimpleNamespace(
            id=19,
            parent_phone="9876543210",
            full_name="Registered Person",
            guardian_name="Registered Guardian",
            relationship="daughter",
            language="Telugu",
        )

    @patch("services.omnidimension_service.requests.post")
    @patch.dict("os.environ", {"OMNIDIM_ENABLED": "false", "OMNIDIM_MOCK_MODE": "true"}, clear=True)
    def test_disabled_mode_returns_mock_without_network(self, post):
        result = dispatch_checkin(self.dependent, 44, ["Custom question"])
        self.assertTrue(result["mock"])
        self.assertEqual(result["status"], "mocked")
        post.assert_not_called()

    @patch.dict("os.environ", {
        "OMNIDIM_ENABLED": "true",
        "OMNIDIM_API_KEY": "unit-test-key",
        "OMNIDIM_AGENT_ID": "298618",
        "OMNIDIM_BASE_URL": "https://omnidim.io/api/v1",
        "OMNIDIM_WEBHOOK_URL": "https://care.example.test/api/healthcare/webhooks/call-result",
        "OMNIDIM_WEBHOOK_TOKEN": "test-webhook-token-not-for-production",
    }, clear=True)
    @patch("services.omnidimension_service.requests.post")
    def test_live_payload_shape_with_mocked_http_client(self, post):
        post.return_value = Mock(status_code=200, json=lambda: {"success": True, "status": "dispatched", "requestId": 913})
        result = dispatch_checkin(self.dependent, 44, ["Question one", "Question two"])
        self.assertFalse(result["mock"])
        self.assertEqual(result["provider_request_id"], "913")
        args, kwargs = post.call_args
        self.assertEqual(args[0], "https://omnidim.io/api/v1/calls/dispatch")
        payload = kwargs["json"]
        self.assertEqual(payload["agent_id"], 298618)
        self.assertEqual(payload["to_number"], "+919876543210")
        self.assertEqual(payload["call_context"]["user_name"], "Registered Person")
        self.assertEqual(payload["call_context"]["child_name"], "Registered Guardian")
        self.assertEqual(payload["call_context"]["relationship"], "daughter")
        self.assertEqual(payload["call_context"]["preferred_language"], "Telugu")
        self.assertEqual(payload["call_context"]["custom_questions"], "- Question one\n- Question two")
        self.assertEqual(payload["metadata"], {"care_call_id": 44, "dependent_id": 19})
        self.assertTrue(payload["__post_call_actions"]["webhook"]["url"].startswith("https://"))

    @patch.dict("os.environ", {
        "OMNIDIM_ENABLED": "true", "OMNIDIM_API_KEY": "key", "OMNIDIM_AGENT_ID": "298618",
        "OMNIDIM_WEBHOOK_URL": "http://insecure.example.test/callback", "OMNIDIM_WEBHOOK_TOKEN": "long-token",
    }, clear=True)
    def test_live_dispatch_rejects_non_https_webhook(self):
        with self.assertRaises(OmniDimensionError):
            dispatch_checkin(self.dependent, 44, [])


if __name__ == "__main__":
    unittest.main()
