"""What this app made on disk while it was called Homepage GUI.

An install from then goes on using it where it is. Moving it would gain nothing,
and going back to the version before would find no account and no backups.
"""

import os


def kept(path: str, before: str) -> str:
    """`path`, unless only the one with its name from before is there."""
    old = os.path.join(os.path.dirname(path), before)
    return old if os.path.exists(old) and not os.path.exists(path) else path
