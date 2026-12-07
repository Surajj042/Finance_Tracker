"""Router: AI receipt/bill scanner (Feature 1) — multipart upload → draft."""

from fastapi import APIRouter, Depends, File, UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai import ocr
from app.ai.rate_limit import enforce_ai_rate_limit
from app.core.errors import ValidationError
from app.core.security import AuthUser
from app.deps import get_current_user, get_read_db
from app.schemas.ai import ScanReceiptResponse

router = APIRouter(prefix="/ai", dependencies=[Depends(get_current_user)])


@router.post(
    "/scan-receipt",
    response_model=ScanReceiptResponse,
    dependencies=[Depends(enforce_ai_rate_limit)],
)
async def scan_receipt(
    file: UploadFile = File(...),
    session: AsyncSession = Depends(get_read_db),
    user: AuthUser = Depends(get_current_user),
):
    content_type = (file.content_type or "").lower().split(";")[0]
    if content_type == "image/jpg":
        content_type = "image/jpeg"
    elif content_type in ("", "application/octet-stream"):
        ext = (file.filename or "").lower().split(".")[-1]
        ext_map = {
            "jpg": "image/jpeg",
            "jpeg": "image/jpeg",
            "png": "image/png",
            "webp": "image/webp",
            "pdf": "application/pdf",
        }
        if ext in ext_map:
            content_type = ext_map[ext]

    if content_type not in ocr.ALLOWED_MIME_TYPES:
        raise ValidationError(
            "Unsupported file type — upload a JPEG, PNG, WEBP image or a PDF bill"
        )
    # Reject oversized uploads before spooling them into memory (the post-read
    # check remains as the authoritative guard for size-less transport cases).
    if file.size is not None and file.size > ocr.MAX_UPLOAD_BYTES:
        raise ValidationError("File too large — 10 MB maximum")
    data = await file.read()
    if len(data) == 0:
        raise ValidationError("Empty file")
    if len(data) > ocr.MAX_UPLOAD_BYTES:
        raise ValidationError("File too large — 10 MB maximum")
    return await ocr.scan_receipt(session, user.id, content_type, data)
