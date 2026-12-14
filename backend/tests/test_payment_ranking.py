from backend.services.analytics_agent import ask
from backend.storage.datasets import publish


def test_choices_run_on_named_dataset_and_preserve_ties(tmp_path):
    publish(tmp_path, "customers", ["customer_id"], ["text"], [["1"]])
    publish(tmp_path, "payments", ["customer_id","amount","status"], ["text","integer","text"],
            [["A",4,"success"],["A",6,"success"],["B",10,"success"],["C",100,"failed"]])
    clarification = ask(tmp_path, "customers", "Which customer highly paid ?", False)
    total, single = clarification["choices"]
    assert total["dataset"] == single["dataset"] == "payments"
    def run(choice):
        return ask(tmp_path, choice["dataset"], choice["question"], False)["result"]["rows"]
    assert run(total) == [("A",10),("B",10)]
    assert run(single) == [("B",10)]


def test_rental_only_payments_require_link(tmp_path):
    publish(tmp_path, "payments", ["rental_id","amount"], ["text","integer"], [["R",10]])
    publish(tmp_path, "rentals", ["rental_id","customer_id"], ["text","text"], [["R","C"]])
    response = ask(tmp_path, "rentals", "which customer paid the most?", False)
    assert response["choices"] == []
    assert all(term in response["question"] for term in ("payments", "rentals", "rental_id", "customer_id"))


def test_payment_history_and_combined_data(tmp_path):
    publish(tmp_path, "rentals", ["rental_id","customer_id"], ["text","text"], [["R","C"]])
    publish(tmp_path, "payments", ["payment_date","status","rental_id","amount"],
            ["date","text","text","integer"], [["2026-09-01","failed","R",9],["2026-09-02","success","R",9],
                                               ["2026-08-01","failed","S",5]])
    q = ("Among months with at least 2 payment attempts, which had the highest failure rate? "
         "Show the month, failed attempts, total attempts, and failure percentage.")
    assert ask(tmp_path,"rentals",q,False)["choices"][0]["dataset"] == "payments"
    assert ask(tmp_path,"payments",q,False)["result"]["rows"] == [("2026-09",1,2,50)]
    customer = ("Which customer paid the highest total amount across all their rentals? Include only "
                "successful payments and show how many successful payments contributed to the total.")
    never = "How many rentals never received a successful payment?"
    assert ask(tmp_path,"rentals",customer,False)["import_dataset"]
    assert "left join" in ask(tmp_path,"rentals",never,False)["question"]
    publish(tmp_path, "combined", ["customer_id","rental_id","amount","payment_status","start_date"],
            ["text","text","integer","text","date"],
            [["C","R",10,"success",None],["C","R",8,"success",None],["B","S",40,"failed",None],
             ["A","T",None,None,None]])
    assert ask(tmp_path,"combined",customer,False)["result"]["rows"] == [("C",18,2)]
    assert ask(tmp_path,"combined",never,False)["result"]["rows"] == [(2,)]
