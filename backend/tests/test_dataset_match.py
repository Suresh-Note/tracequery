from unittest.mock import patch

from backend.services.analytics_agent import ask
from backend.storage.datasets import publish


def test_wrong_dataset_offers_local_count_and_import(tmp_path):
    publish(tmp_path, "customers", ["customer_id"], ["text"], [["A"]])
    question = "Show rental counts by product category,"
    with patch("backend.llm.groq_client.plan") as provider:
        missing = ask(tmp_path, "customers", question, False)
        assert missing["import_dataset"] and not missing["choices"]
        publish(tmp_path, "rentals", ["product_category"], ["text"], [["Desk"], ["Lamp"], ["Desk"]])
        for consent in (True, False):
            mismatch = ask(tmp_path, "customers", question, consent)
            choice, = mismatch["choices"]
            assert choice["dataset"] == "rentals" and choice["question"] == question
            assert choice["local"] and choice["switch"]
        result = ask(tmp_path, "rentals", choice["question"], False)
        assert result["result"]["rows"] == [("Desk", 2), ("Lamp", 1)]
        assert result["presentation"]["chart"]["data"][0]["type"] == "bar"
        choice, = ask(tmp_path, "customers", "Show product_category for March", False)["choices"]
        assert choice["local"] is False
        provider.assert_not_called()
