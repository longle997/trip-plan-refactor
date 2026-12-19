"""Loopback-only SMTP sink for disposable Auth emails; never contacts recipients."""
from pathlib import Path
from sys import argv
from threading import Event
from uuid import uuid4

from aiosmtpd.controller import Controller


class Mailbox:
    async def handle_DATA(self, server, session, envelope):
        if not all(address.lower().endswith("@example.test") for address in envelope.rcpt_tos):
            return "550 only synthetic example.test mail is accepted"
        key = uuid4().hex
        pending = mailbox / f"{key}.tmp"
        pending.write_bytes(envelope.original_content)
        pending.rename(mailbox / f"{key}.eml")
        return "250 stored locally"


if __name__ == "__main__":
    mailbox = Path(argv[1])
    mailbox.mkdir(parents=True, exist_ok=True)
    server = Controller(Mailbox(), hostname="127.0.0.1", port=int(argv[2]))
    server.start()
    try:
        Event().wait()
    finally:
        server.stop()
