import io
import os
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path

from bson import Binary, ObjectId
from fastapi import HTTPException, UploadFile, status
from motor.motor_asyncio import AsyncIOMotorDatabase, AsyncIOMotorGridFSBucket
from PIL import Image, UnidentifiedImageError
from pymongo.database import Database as PyMongoDatabase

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

GRIDFS_CHUNK_SIZE = 261120  # 255 KiB default GridFS chunk size


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _is_motor_database(db: AsyncIOMotorDatabase) -> bool:
    return isinstance(getattr(db, "delegate", None), PyMongoDatabase)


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


def sanitize_download_filename(name: str, fallback: str = "document") -> str:
    base = os.path.basename(name or fallback)
    cleaned = re.sub(r"[^A-Za-z0-9._-]+", "_", base).strip("._")
    return (cleaned or fallback)[:120]


async def _gridfs_upload_bytes(
    db: AsyncIOMotorDatabase,
    *,
    filename: str,
    data: bytes,
    metadata: dict,
) -> ObjectId:
    if _is_motor_database(db):
        bucket = AsyncIOMotorGridFSBucket(db)
        return await bucket.upload_from_stream(filename, io.BytesIO(data), metadata=metadata)

    # Compatible GridFS fs.files / fs.chunks storage for in-memory mongomock-motor tests
    file_id = ObjectId()
    await db["fs.files"].insert_one(
        {
            "_id": file_id,
            "filename": filename,
            "length": len(data),
            "chunkSize": GRIDFS_CHUNK_SIZE,
            "uploadDate": _utcnow(),
            "metadata": metadata,
        }
    )
    chunk_docs = []
    for n, offset in enumerate(range(0, max(1, len(data)), GRIDFS_CHUNK_SIZE)):
        chunk_docs.append(
            {
                "files_id": file_id,
                "n": n,
                "data": Binary(data[offset : offset + GRIDFS_CHUNK_SIZE]),
            }
        )
    if chunk_docs:
        await db["fs.chunks"].insert_many(chunk_docs)
    return file_id


async def _gridfs_download_bytes(db: AsyncIOMotorDatabase, file_id: ObjectId) -> bytes | None:
    if _is_motor_database(db):
        bucket = AsyncIOMotorGridFSBucket(db)
        buf = io.BytesIO()
        try:
            await bucket.download_to_stream(file_id, buf)
            return buf.getvalue()
        except Exception:
            return None

    file_doc = await db["fs.files"].find_one({"_id": file_id})
    if not file_doc:
        return None
    chunks = await db["fs.chunks"].find({"files_id": file_id}).sort("n", 1).to_list(length=5000)
    return b"".join(bytes(c["data"]) for c in chunks)


async def _gridfs_delete(db: AsyncIOMotorDatabase, file_id: ObjectId) -> None:
    if _is_motor_database(db):
        bucket = AsyncIOMotorGridFSBucket(db)
        try:
            await bucket.delete(file_id)
        except Exception:
            pass
        return

    await db["fs.files"].delete_one({"_id": file_id})
    await db["fs.chunks"].delete_many({"files_id": file_id})


async def save_private_upload(
    db: AsyncIOMotorDatabase,
    upload: UploadFile,
    *,
    category: str,
    allow_pdf: bool,
    max_mb: int,
    owner_id: str | None = None,
) -> dict:
    """Validate uploaded image/PDF via magic bytes + Pillow re-encoding and store durably in MongoDB GridFS."""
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

    stored_name = f"{uuid.uuid4().hex}{ext}"
    file_oid = await _gridfs_upload_bytes(
        db,
        filename=f"{category}/{stored_name}",
        data=final_bytes,
        metadata={
            "category": category,
            "mime_type": detected_mime,
            "original_name": original_name[:120],
            "owner_id": owner_id,
        },
    )

    return {
        "storage": "gridfs",
        "file_id": str(file_oid),
        "category": category,
        "stored_name": stored_name,
        "original_name": original_name[:120],
        "mime_type": detected_mime,
        "size_bytes": len(final_bytes),
    }


def _resolve_legacy_local_path(file_meta: dict) -> Path | None:
    settings = get_settings()
    category = str(file_meta.get("category", ""))
    stored_name = str(file_meta.get("stored_name", ""))
    if category not in ("id_documents", "avatars") or "/" in stored_name or "\\" in stored_name or ".." in stored_name:
        return None
    base_dir = (settings.upload_root_path / category).resolve()
    target = (base_dir / stored_name).resolve()
    if target.is_relative_to(base_dir) and target.is_file():
        return target
    return None


async def read_private_upload_bytes(db: AsyncIOMotorDatabase, file_meta: dict) -> bytes:
    if not file_meta:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File not found.")

    raw_file_id = file_meta.get("file_id")
    if raw_file_id:
        try:
            file_oid = ObjectId(str(raw_file_id))
        except Exception as exc:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File not found.") from exc
        data = await _gridfs_download_bytes(db, file_oid)
        if data is not None:
            return data

    # Legacy local-disk fallback (if upgrading existing records created before GridFS migration)
    legacy_path = _resolve_legacy_local_path(file_meta)
    if legacy_path is not None:
        return legacy_path.read_bytes()

    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File not found.")


async def delete_private_upload(db: AsyncIOMotorDatabase, file_meta: dict | None) -> None:
    if not file_meta:
        return
    raw_file_id = file_meta.get("file_id")
    if raw_file_id:
        try:
            await _gridfs_delete(db, ObjectId(str(raw_file_id)))
        except Exception:
            pass
    legacy_path = _resolve_legacy_local_path(file_meta)
    if legacy_path is not None:
        try:
            legacy_path.unlink(missing_ok=True)
        except Exception:
            pass
