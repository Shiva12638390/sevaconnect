import io
import zipfile
from openpyxl import load_workbook
import pypdfium2 as pdfium
import pytest

from tests.conftest import auth_headers, login_as


@pytest.mark.asyncio
async def test_volunteer_and_admin_pdfs_and_hindi_render(client, test_db):
    admin = await login_as(client, "admin@sevaconnect.org")
    rohan = await login_as(client, "rohan.gupta@example.org")
    priya = await login_as(client, "priya.sharma@example.org")
    tanya = await login_as(client, "tanya.verma@example.org")

    # Pending volunteer denied ID card PDF
    assert (
        await client.get("/api/reports/volunteers/me/id-card.pdf", headers=auth_headers(tanya["access_token"]))
    ).status_code == 403

    # Volunteer PDFs: ID card, Hours summary, Shift schedule
    for path in (
        "/api/reports/volunteers/me/id-card.pdf",
        "/api/reports/volunteers/me/hours.pdf",
        "/api/reports/volunteers/me/schedule.pdf",
    ):
        r = await client.get(path, headers=auth_headers(priya["access_token"]))
        assert r.status_code == 200, path
        assert r.headers["content-type"] == "application/pdf"
        assert r.content.startswith(b"%PDF-")

    # Certificate denied without approved attendance, allowed for Rohan on completed drill
    events = (await client.get("/api/events", headers=auth_headers(admin["access_token"]))).json()["items"]
    completed_ev = next(e for e in events if e["status"] == "completed")
    assert (
        await client.get(
            f"/api/reports/volunteers/me/certificate/{completed_ev['id']}.pdf",
            headers=auth_headers(priya["access_token"]),
        )
    ).status_code == 403

    # Give Rohan a pure Devanagari Hindi display name briefly to verify bilingual certificate rendering
    upd_rohan = await client.put(
        "/api/volunteers/me",
        json={"full_name": "रोहन गुप्ता"},
        headers=auth_headers(rohan["access_token"]),
    )
    assert upd_rohan.status_code == 200, upd_rohan.text
    cert_res = await client.get(
        f"/api/reports/volunteers/me/certificate/{completed_ev['id']}.pdf",
        headers=auth_headers(rohan["access_token"]),
    )
    assert cert_res.status_code == 200
    assert cert_res.content.startswith(b"%PDF-")
    # Verify generated PDF opens and renders cleanly via PDFium
    pdf_doc = pdfium.PdfDocument(cert_res.content)
    assert len(pdf_doc) >= 1
    bitmap = pdf_doc[0].render(scale=1)
    assert bitmap.width > 400

    # Admin PDFs
    for admin_path in (
        "/api/reports/admin/volunteers.pdf",
        f"/api/reports/admin/volunteers/{rohan['user']['id']}.pdf",
        f"/api/reports/events/{completed_ev['id']}/attendance-sheet.pdf",
        "/api/reports/admin/hours.pdf",
        "/api/reports/admin/impact.pdf?period=monthly",
        "/api/reports/admin/impact.pdf?period=annual",
    ):
        res = await client.get(admin_path, headers=auth_headers(admin["access_token"]))
        assert res.status_code == 200, admin_path
        assert res.content.startswith(b"%PDF-")

    # Bulk ID cards PDF
    bulk_ids = await client.post(
        "/api/reports/admin/bulk-id-cards.pdf",
        json={"user_ids": [priya["user"]["id"], rohan["user"]["id"]]},
        headers=auth_headers(admin["access_token"]),
    )
    assert bulk_ids.status_code == 200
    assert bulk_ids.content.startswith(b"%PDF-")

    # Bulk Certificates ZIP
    bulk_zip = await client.get(
        f"/api/reports/admin/bulk-certificates.zip?event_id={completed_ev['id']}",
        headers=auth_headers(admin["access_token"]),
    )
    assert bulk_zip.status_code == 200
    with zipfile.ZipFile(io.BytesIO(bulk_zip.content), "r") as zf:
        names = zf.namelist()
        assert len(names) >= 1
        assert zf.read(names[0]).startswith(b"%PDF-")


@pytest.mark.asyncio
async def test_exports_csv_xlsx_and_coordinator_report_scoping(client):
    admin = await login_as(client, "admin@sevaconnect.org")
    coord_west = await login_as(client, "coord.west@sevaconnect.org")

    events = (await client.get("/api/events", headers=auth_headers(admin["access_token"]))).json()["items"]
    delhi_ev = next(e for e in events if e["city"] == "New Delhi")
    mumbai_ev = next(e for e in events if e["city"] == "Mumbai")

    # Coordinator denied global volunteers PDF, impact PDF, unassigned attendance sheet, and global CSV exports
    assert (await client.get("/api/reports/admin/volunteers.pdf", headers=auth_headers(coord_west["access_token"]))).status_code == 403
    assert (await client.get("/api/reports/admin/impact.pdf", headers=auth_headers(coord_west["access_token"]))).status_code == 403
    assert (await client.get(f"/api/reports/events/{delhi_ev['id']}/attendance-sheet.pdf", headers=auth_headers(coord_west["access_token"]))).status_code == 403
    assert (await client.get("/api/reports/exports/volunteers.csv", headers=auth_headers(coord_west["access_token"]))).status_code == 403

    # Coordinator allowed on assigned Mumbai event attendance sheet & event attendance CSV
    assert (await client.get(f"/api/reports/events/{mumbai_ev['id']}/attendance-sheet.pdf", headers=auth_headers(coord_west["access_token"]))).status_code == 200
    assert (await client.get(f"/api/reports/exports/attendance.csv?event_id={mumbai_ev['id']}", headers=auth_headers(coord_west["access_token"]))).status_code == 200

    # Admin CSV & Excel exports parse cleanly
    csv_res = await client.get("/api/reports/exports/volunteers.csv", headers=auth_headers(admin["access_token"]))
    assert csv_res.status_code == 200
    assert "Priya Sharma" in csv_res.content.decode("utf-8-sig")

    xlsx_res = await client.get("/api/reports/exports/events.xlsx", headers=auth_headers(admin["access_token"]))
    assert xlsx_res.status_code == 200
    wb = load_workbook(io.BytesIO(xlsx_res.content))
    ws = wb.active
    assert ws.max_row >= 9  # header + 8 events
