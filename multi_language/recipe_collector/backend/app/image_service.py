import logging
import time

import cloudinary.uploader
from sqlmodel import Session, select

from app.models import ImageDeletion

logger = logging.getLogger(__name__)


def process_image_deletions(session: Session):
    """Retry durable cleanup jobs; failed cloud calls never lose the deletion record."""
    jobs = session.exec(select(ImageDeletion).order_by(ImageDeletion.last_attempt).limit(25)).all()
    for job in jobs:
        try:
            result = cloudinary.uploader.destroy(job.public_id, resource_type="image", timeout=15)
            if result.get("result") not in {"ok", "not found"}:
                raise RuntimeError("Cloudinary did not confirm deletion")
        except Exception:
            logger.exception("Image cleanup failed for job %s; will retry", job.id)
            job.last_attempt = time.time()
            session.add(job)
        else:
            session.delete(job)
        session.commit()
