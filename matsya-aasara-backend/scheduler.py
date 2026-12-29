"""Standalone scheduler process. Do not import this module from Flask app startup."""

import logging

from dotenv import load_dotenv

load_dotenv()

from apscheduler.schedulers.blocking import BlockingScheduler

from services.care_scheduler import CARE_TZ, run_due_checkins


def main():
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s %(message)s",
    )
    logger = logging.getLogger("care_scheduler")
    scheduler = BlockingScheduler(timezone=CARE_TZ)
    scheduler.add_job(
        run_due_checkins,
        trigger="interval",
        seconds=60,
        id="elderly-care-checkins",
        max_instances=1,
        coalesce=True,
        misfire_grace_time=30,
        replace_existing=True,
    )
    try:
        logger.info("Running initial due-check-in scan")
        run_due_checkins()
    except Exception:
        logger.exception("Initial due-check-in scan failed; interval scans will continue")
    logger.info("Starting care scheduler in Asia/Kolkata; checks repeat every 60 seconds")
    try:
        scheduler.start()
    except (KeyboardInterrupt, SystemExit):
        logger.info("Stopping care scheduler")
        scheduler.shutdown(wait=True)


if __name__ == "__main__":
    main()
