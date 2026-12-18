"""Run a trusted storage cleanup worker as a separate long-lived process."""
import os
import time
from contextlib import closing
import httpx
from .storage import StorageService
from .store import open_connection


def run_once():
    required = ['DATABASE_URL', 'SUPABASE_URL', 'SUPABASE_SECRET_KEY', 'SUPABASE_STORAGE_BUCKET', 'API_PUBLIC_URL', 'UPLOAD_TICKET_SECRET']
    if any(not os.getenv(key) for key in required):
        raise SystemExit('Storage worker configuration is incomplete')
    with httpx.Client() as client:
        service = StorageService(lambda: open_connection(os.environ['DATABASE_URL']), client,
            supabase_url=os.environ['SUPABASE_URL'], service_key=os.environ['SUPABASE_SECRET_KEY'],
            bucket=os.environ['SUPABASE_STORAGE_BUCKET'], api_url=os.environ['API_PUBLIC_URL'],
            ticket_secret=os.environ['UPLOAD_TICKET_SECRET'].encode('utf-8'))
        for _ in range(25):
            if not service.queue_abandoned_asset(): break
        for _ in range(25):
            if not service.cleanup_next():
                with closing(service._connect()) as conn, conn.cursor() as cur:
                    cur.execute('SELECT EXISTS (SELECT 1 FROM trip_plan.storage_cleanup_queue)')
                    if cur.fetchone()[0]:
                        raise RuntimeError('Storage cleanup did not complete')
                break


def main():
    while True:
        try:
            run_once()
        except Exception:
            # Never print credentials, object keys, or upstream responses.
            print('Storage cleanup failed; will retry', flush=True)
        time.sleep(30)


if __name__ == '__main__':
    main()
