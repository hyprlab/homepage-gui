"""Old backups go by themselves, whether or not anyone opens the app."""

import logging
import threading
import time

EVERY = 3600.0
log = logging.getLogger(__name__)


def purge(stores):
    for get_store in stores:
        try:
            get_store().prune()
        except Exception:  # noqa: BLE001 - one bad round must not end the rest
            log.exception("Couldn't purge old backups")


def keep_purging(*stores):
    """Now and every hour, for what each function says is the store in use."""

    def rounds():
        while True:
            purge(stores)
            time.sleep(EVERY)

    threading.Thread(target=rounds, name="backup-purge", daemon=True).start()
