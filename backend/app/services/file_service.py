import io
import os
import uuid
from pathlib import Path
from fastapi import HTTPException, UploadFile, status
from PIL import Image, UnidentifiedImageError

from app.config import get_settings

ID_ALLOWED_TYPES = {
    ".pdf": "application/pdf",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
}

AVATAR_ALLOWED_TYPES = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
}


def _detect_magic_mime(data: bytes) -> str | None:
    if data.startswith(b"%PDF-"):
        return "application/pdf"
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


def _sanitize_image_bytes(raw: bytes, target_mime: str) -> bytes:
    """Validate image integrity and re-encode to strip EXIF/embedded payloads."""
    try:
        with Image.open(io.BytesIO(raw)) as img:
            img.verify()
        with Image.open(io.BytesIO(raw)) as img:
            buf = io.BytesIO()
            fmt = {"image/jpeg": "JPEG", "image/png": "PNG", "image/webp": "WEBP"}[target_mime]
            if fmt == "JPEG" and img.mode in ("RGBA", "P"):
                img = img.convert("RGB")
            img.save(buf, format=fmt)
            return buf.getvalue()
    except (UnidentifiedImageError, Exception) as exc:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Uploaded file is not a valid supported image.",
        ) from exc


async def _read_bounded(upload: UploadFile, max_bytes: int) -> bytes:
    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = await upload.read(65536)
        if not chunk:
            break
        total += len(chunk)
        if total > max_bytes:
            raise HTTPException(
                status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                detail=f"File exceeds maximum allowed size of {max_bytes // (1024 * 1024)} MB.",
            )
        chunks.append(chunk)
    if total == 0:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty.")
    return b"".join(chunks)


async def save_private_upload(
    upload: UploadFile,
    *,
    category: str,
    allow_pdf: bool,
    max_mb: int,
) -> dict:
    settings = get_settings()
    allowed_map = ID_ALLOWED_TYPES if allow_pdf else AVATAR_ALLOWED_TYPES

    original_name = os.path.basename(upload.filename or "file")
    ext = Path(original_name).suffix.lower()
    if ext not in allowed_map:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=f"Unsupported file extension '{ext}'. Allowed: {', '.join(sorted(allowed_map.keys()))}.",
        )

    raw_bytes = await _read_bounded(upload, max_mb * 1024 * 1024)
    detected_mime = _detect_magic_mime(raw_bytes)
    expected_mime = allowed_map[ext]

    if detected_mime is None or detected_mime != expected_mime:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="File content does not match its declared extension.",
        )

    if detected_mime != "application/pdf":
        final_bytes = _sanitize_image_bytes(raw_bytes, detected_mime)
    else:
        final_bytes = raw_bytes

    category_dir = (settings.upload_root_path / category).resolve()
    category_dir.mkdir(parents=True, exist_ok=True)

    stored_name = f"{uuid.uuid4().hex}{ext}"
    dest = (category_dir / stored_name).resolve()
    if not dest.is_relative_to(category_dir):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid upload path.")

    dest.write_bytes(final_bytes)
    return {
        "category": category,
        "stored_name": stored_name,
        "original_name": original_name[:120],
        "mime_type": detected_mime,
        "size_bytes": len(final_bytes),
    }


def resolve_private_file_path(file_meta: dict) -> Path:
    settings = get_settings()
    category = str(file_meta.get("category", ""))
    stored_name = str(file_meta.get("stored_name", ""))
    if category not in ("id_documents", "avatars") or "/" in stored_name or "\\" in stored_name or ".." in stored_name:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File not found.")
    base_dir = (settings.upload_root_path / category).resolve()
    target = (base_dir / stored_name).resolve()
    if not target.is_relative_to(base_dir) or not target.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File not found.")
    return target
