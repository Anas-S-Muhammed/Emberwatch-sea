from emberwatch import snapshot


def test_prebuilt_snapshot_matches_the_saved_csv():
    assert snapshot.observations() == snapshot.from_csv()
